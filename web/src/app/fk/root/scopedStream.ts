import { Effect, Stream } from 'effect';
import type { SessionResources } from '../session/resources';

/** A stream that runs while the session of `generation` is the open one, and ends when its lease aborts. */
export const scopedStream = <A, E, R>(resources: SessionResources, generation: number, stream: Stream.Stream<A, E, R>) =>
  Stream.unwrap(
    Effect.acquireRelease(
      Effect.sync(() => resources.subscriptions.open(generation)),
      (lease) => Effect.sync(() => lease?.release()),
    ).pipe(
      Effect.map((lease) => {
        if (!lease) return Stream.empty;

        const stopped = Effect.callback<void>((resume) => {
          if (lease.signal.aborted) {
            resume(Effect.void);

            return;
          }

          const onAbort = () => resume(Effect.void);
          lease.signal.addEventListener('abort', onAbort, { once: true });

          return Effect.sync(() => lease.signal.removeEventListener('abort', onAbort));
        });

        return stream.pipe(Stream.interruptWhen(stopped));
      }),
    ),
  );
