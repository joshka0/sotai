import { Effect, Fiber, Queue, Ref } from 'effect';
import { isFinished, stepFlush, type FlushEffect, type FlushMessage, type FlushState } from './flushActor.pure';

/**
 * The flush actor: one fiber that owns the state of one offline copy.
 *
 * Callbacks from the document, the socket, and the engine only `send`. The fiber
 * takes one message at a time, asks `stepFlush` what to do, and runs the effects
 * it names. A storage effect finishes, and its result is stepped, before the
 * next message is taken. All decisions are in flushActor.pure.ts.
 */

/** What the pure step may ask for. Each storage function rejects when the disk operation fails. */
export interface FlushStorage {
  clearCopy(): Promise<void>;
  writeCopy(): Promise<void>;
  markClean(): Promise<void>;
  probe(): void;
}

export interface FlushActor {
  /** Never blocks and never throws. A full mailbox is reported to the actor as `overflow`. */
  send(message: FlushMessage): void;
  state(): FlushState;
  /** Settles after `close` was applied and no storage effect runs. Rejects with the first storage error. */
  readonly finished: Promise<FlushState>;
  /** Ends the fiber now. A running storage effect still completes first. */
  stop(): Promise<void>;
}

/** An edit message is small. A headless flush that fills this has lost control of its input. */
export const MAILBOX_CAPACITY = 256;

/**
 * `onState` runs after every applied step, in order, with the new state. It must not throw.
 * `mailboxCapacity` is the production value except in the Quint replay, which needs a mailbox the model can fill.
 */
export function startFlushActor(
  initial: FlushState,
  storage: FlushStorage,
  onState: (state: FlushState) => void,
  mailboxCapacity: number = MAILBOX_CAPACITY,
): FlushActor {
  const mailbox = Effect.runSync(Queue.bounded<FlushMessage>(mailboxCapacity));
  const state = Ref.makeUnsafe(initial);
  // A message that did not fit cannot enter the mailbox. The loop applies it after the message it takes next.
  const dropped = { overflow: false, close: false };
  let firstFailure: { readonly cause: unknown } | undefined;

  /** Runs one storage effect to its end and returns the message that reports the result. */
  const perform = (effect: FlushEffect): Effect.Effect<FlushMessage | undefined> => {
    if (effect.type === 'probe') return Effect.sync(() => { storage.probe(); return undefined; });
    const names = {
      'clear-copy': { run: () => storage.clearCopy(), done: 'clear-done', failed: 'clear-failed' },
      'write-copy': { run: () => storage.writeCopy(), done: 'write-done', failed: 'write-failed' },
      'mark-clean': { run: () => storage.markClean(), done: 'clean-done', failed: 'clean-failed' },
    } as const;
    const op = names[effect.type];
    return Effect.tryPromise({ try: op.run, catch: cause => cause }).pipe(
      Effect.match({
        onSuccess: (): FlushMessage => ({ type: op.done }),
        onFailure: (cause): FlushMessage => {
          firstFailure ??= { cause };
          return { type: op.failed };
        },
      }),
    );
  };

  /** Applies one message and stores the new state. Returns the effects to run. */
  const apply = (message: FlushMessage) => Effect.gen(function*() {
    const [next, effects] = stepFlush(yield* Ref.get(state), message);
    yield* Ref.set(state, next);
    onState(next);
    return effects;
  });

  // A storage effect and the step of its result are one uninterruptible unit: a stop never leaves a finished
  // clear unreported. Effects that this step asks for run in the next unit, and a stop may drop them.
  const runUnit = (effect: FlushEffect) => Effect.uninterruptible(Effect.gen(function*() {
    const result = yield* perform(effect);
    return result ? yield* apply(result) : [];
  }));

  const handle = Effect.fnUntraced(function*(first: FlushMessage) {
    let message: FlushMessage | undefined = first;
    let pending: FlushEffect[] = [];
    let idled = false;
    while (message || pending.length > 0) {
      if (message) {
        idled = message.type === 'idle';
        pending = [...pending, ...(yield* apply(message))];
        message = undefined;
      }
      const effect = pending.shift();
      if (effect) {
        idled = false;
        pending = [...(yield* runUnit(effect)), ...pending];
      }
      // The mailbox is read before the record may be removed.
      if (!message && pending.length === 0 && !idled && (yield* Queue.size(mailbox)) === 0) message = { type: 'idle' };
    }
  });

  const loop = Effect.gen(function*() {
    while (!isFinished(yield* Ref.get(state))) {
      // A dropped `close` waits until the mailbox is empty: it must not overtake a queued edit, because the fiber ends
      // once it is closed and owes nothing. The mailbox cannot be empty and full, so the fiber never blocks in `take` with it pending.
      if (dropped.close && (yield* Queue.size(mailbox)) === 0) { dropped.close = false; yield* handle({ type: 'close' }); continue; }
      yield* handle(yield* Queue.take(mailbox));
      if (dropped.overflow) { dropped.overflow = false; yield* handle({ type: 'overflow' }); }
    }
    return yield* Ref.get(state);
  });

  const fiber = Effect.runFork(loop);
  const finished = Effect.runPromise(Fiber.join(fiber)).then(final => {
    if (firstFailure) throw firstFailure.cause;
    return final;
  });
  // The caller observes `finished`; this keeps a stopped actor from reporting an unhandled rejection.
  finished.catch(() => undefined);

  return {
    send(message) {
      if (Queue.offerUnsafe(mailbox, message)) return;
      if (message.type === 'close') dropped.close = true;
      else dropped.overflow = true;
    },
    state: () => Ref.getUnsafe(state),
    finished,
    stop: () => Effect.runPromise(Fiber.interrupt(fiber)),
  };
}
