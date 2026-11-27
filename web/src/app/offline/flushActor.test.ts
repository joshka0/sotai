/**
 * EF01 actor failure list (docs/state-machines/EF01-failures.md, "Actor failure
 * list"). Each test names its list line. The actor is driven through its real
 * entry point (startFlushActor) with a fake disk whose operations the test can
 * hold open, so every ordering below is an ordering the real shell produced.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { Clock } from '../collabAck.pure';
import { initialFlushState, type FlushMessage } from './flushActor.pure';
import { startFlushActor, type FlushActor } from './flushActor';

const CLIENT = 7;

const typedOffline: Clock[] = [{ client: CLIENT, clock: 5 }];

const snapshot = { vector: typedOffline, deletions: [], at: 0 };

type Op = 'clear' | 'write' | 'clean';

type Deferred = { promise: Promise<void>; release(): void; fail(error: Error): void };

function deferred(): Deferred {
  let release = () => {};

  let fail = (_error: Error) => {};

  const promise = new Promise<void>((resolve, reject) => {
    release = resolve;
    fail = reject;
  });

  return { promise, release, fail };
}

/** A disk whose operations record their start and end, and can be held open or made to fail. */
function disk() {
  const calls: string[] = [];
  const gates = new Map<Op, Deferred>();
  const failures = new Map<Op, Error>();
  const throwsNow = new Set<Op>();
  let probes = 0;

  const run = async (op: Op) => {
    calls.push(op);

    if (throwsNow.has(op)) throw failures.get(op)!;
    const gate = gates.get(op);

    if (gate) await gate.promise;

    if (failures.has(op)) throw failures.get(op)!;
    calls.push(`${op}:done`);
  };

  return {
    calls,
    storage: {
      clearCopy: () => run('clear'),
      writeCopy: () => run('write'),
      markClean: () => run('clean'),
      probe: () => {
        probes += 1;
      },
    },
    hold(op: Op) {
      const gate = deferred();
      gates.set(op, gate);

      return gate;
    },
    failWith(op: Op, error: Error) {
      failures.set(op, error);
    },
    throwSynchronously(op: Op, error: Error) {
      failures.set(op, error);
      throwsNow.add(op);
    },
    count: (name: string) => calls.filter((call) => call === name).length,
    probes: () => probes,
  };
}

/** Every actor a test starts; a test that proves the actor never ends must not leave its fiber running. */
const started: FlushActor[] = [];

afterEach(async () => {
  await Promise.all(started.splice(0).map((actor) => actor.stop()));
});

function open(onState: (state: unknown) => void = () => {}) {
  const fake = disk();
  const actor = startFlushActor(initialFlushState(snapshot), fake.storage, onState as never);
  started.push(actor);

  return { ...fake, actor };
}

const connect = (generation: number): FlushMessage => ({ type: 'status', connected: true, generation, snapshot });

const disconnect = (generation: number): FlushMessage => ({ type: 'status', connected: false, generation, snapshot });

const serverHas = (generation: number, clock: number): FlushMessage => ({ type: 'frame-vector', generation, vector: [{ client: CLIENT, clock }] });

const edit = (clock: number): FlushMessage => ({ type: 'local', vector: [{ client: CLIENT, clock }], deletions: [], at: clock * 1000 });

/** Connected, the server covers the copy, and the settle delay is over: the actor starts its clear. */
function sendUntilClear(actor: FlushActor, generation = 1) {
  actor.send(connect(generation));
  actor.send(serverHas(generation, 5));
  actor.send({ type: 'settled' });
}

async function reached(check: () => boolean) {
  await expect.poll(check, { timeout: 2000, interval: 5 }).toBe(true);
}

/** Rejects with a readable message instead of hanging the test when the actor never ends. */
const endsWithin = <T>(promise: Promise<T>, ms = 1500) =>
  Promise.race([promise, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('actor did not end after close')), ms))]);

/** Give the fiber time to run anything it was going to run. */
const quiet = () => new Promise((resolve) => setTimeout(resolve, 60));

describe('EF01 actor: ordering', () => {
  it('EF01 Ordering: a local edit that arrives while clear-copy runs is written before mark-clean', async () => {
    const world = open();
    const clear = world.hold('clear');
    sendUntilClear(world.actor);
    await reached(() => world.count('clear') === 1);

    world.actor.send(edit(9));
    clear.release();
    world.actor.send({ type: 'close' });
    await world.actor.finished;

    const afterClear = world.calls.slice(world.calls.indexOf('clear:done') + 1);
    expect(afterClear[0], `disk order after the clear was: ${world.calls.join(', ')}`).toBe('write');
    expect(world.count('write')).toBe(1);
    expect(world.actor.state()).toMatchObject({ copy: 'present', dirty: true });
  });

  it('EF01 Ordering: an edit that arrives while mark-clean runs is written afterwards and a later confirmation cleans again', async () => {
    const world = open();
    const clean = world.hold('clean');
    sendUntilClear(world.actor);
    await reached(() => world.count('clean') === 1);

    world.actor.send(edit(9));
    clean.release();
    await reached(() => world.count('write:done') === 1);
    expect(world.actor.state()).toMatchObject({ copy: 'present', dirty: true });

    world.actor.send(serverHas(1, 9));
    world.actor.send({ type: 'close' });
    const final = await world.actor.finished;
    expect(world.count('clear')).toBe(2);
    expect(final).toMatchObject({ copy: 'absent', dirty: false });
    expect(world.calls.indexOf('write:done')).toBeLessThan(world.calls.lastIndexOf('clear'));
  });

  it('EF01 Ordering: an edit after settled and before confirmation delays the clear until the server covers it', async () => {
    const world = open();
    world.actor.send(connect(1));
    world.actor.send({ type: 'settled' });
    world.actor.send(edit(9));
    world.actor.send(serverHas(1, 5));
    await quiet();
    expect(world.count('clear')).toBe(0);

    world.actor.send(serverHas(1, 9));
    await reached(() => world.count('clear') === 1);
    world.actor.send({ type: 'close' });
    await world.actor.finished;
  });

  it('EF01 Ordering: a frame of another generation or read while disconnected never counts as evidence', async () => {
    const world = open();
    world.actor.send(connect(1));
    world.actor.send({ type: 'settled' });
    world.actor.send(connect(2));
    world.actor.send(serverHas(1, 5));
    await quiet();
    expect(world.count('clear'), 'a frame from the old socket').toBe(0);

    world.actor.send(disconnect(3));
    world.actor.send(serverHas(3, 5));
    await quiet();
    expect(world.count('clear'), 'a frame read while disconnected').toBe(0);

    world.actor.send(connect(4));
    world.actor.send(serverHas(4, 5));
    await reached(() => world.count('clear') === 1);
    world.actor.send({ type: 'close' });
    await world.actor.finished;
  });

  it('EF01 Other: a disconnect resets acknowledgement, so evidence from before it does not survive', async () => {
    const world = open();
    world.actor.send(connect(1));
    world.actor.send(serverHas(1, 5));
    world.actor.send(disconnect(2));
    world.actor.send(connect(3));
    world.actor.send({ type: 'settled' });
    await quiet();
    expect(world.count('clear')).toBe(0);

    world.actor.send(serverHas(3, 5));
    await reached(() => world.count('clear') === 1);
    world.actor.send({ type: 'close' });
    await world.actor.finished;
  });

  it('EF01 Ordering: settled while the connection is down does not clear; a later connect with a covering frame does', async () => {
    const world = open();
    world.actor.send({ type: 'settled' });
    world.actor.send(serverHas(0, 5));
    await quiet();
    expect(world.count('clear')).toBe(0);

    world.actor.send(connect(1));
    world.actor.send(serverHas(1, 5));
    await reached(() => world.count('clear') === 1);
    world.actor.send({ type: 'close' });
    await world.actor.finished;
  });

  it('EF01 Ordering: abort before the clear starts means no clear; give-up means no clear', async () => {
    const aborted = open();
    aborted.actor.send({ type: 'abort' });
    sendUntilClear(aborted.actor);
    await quiet();
    expect(aborted.count('clear')).toBe(0);
    aborted.actor.send({ type: 'close' });
    await aborted.actor.finished;

    const timedOut = open();
    timedOut.actor.send(connect(1));
    timedOut.actor.send({ type: 'settled' });
    timedOut.actor.send({ type: 'give-up' });
    timedOut.actor.send(serverHas(1, 5));
    await quiet();
    expect(timedOut.count('clear')).toBe(0);
    timedOut.actor.send({ type: 'close' });
    await timedOut.actor.finished;
  });

  it('EF01 Ordering: abort while the clear runs lets it end and never starts a second one', async () => {
    const world = open();
    const clear = world.hold('clear');
    sendUntilClear(world.actor);
    await reached(() => world.count('clear') === 1);

    world.actor.send({ type: 'abort' });
    world.actor.send(edit(9));
    world.actor.send(serverHas(1, 9));
    clear.release();
    world.actor.send({ type: 'close' });
    await world.actor.finished;
    expect(world.count('clear')).toBe(1);
    expect(world.count('clear:done')).toBe(1);
  });

  it('EF01 Ordering: storage effects never overlap', async () => {
    let running = 0;
    let overlapped = false;

    const wrap = (op: () => Promise<void>) => async () => {
      running += 1;
      overlapped ||= running > 1;

      try {
        await op();
      } finally {
        running -= 1;
      }
    };

    const slow = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

    const actor = startFlushActor(
      initialFlushState(snapshot),
      {
        clearCopy: wrap(() => slow(15)),
        writeCopy: wrap(() => slow(15)),
        markClean: wrap(() => slow(15)),
        probe: () => {},
      },
      () => {},
    );

    sendUntilClear(actor);

    for (let clock = 6; clock < 12; clock += 1) actor.send(edit(clock));
    actor.send(serverHas(1, 11));
    actor.send({ type: 'close' });
    await actor.finished;
    expect(overlapped).toBe(false);
  });
});

describe('EF01 actor: mailbox overflow', () => {
  it('EF01 Mailbox overflow: a full mailbox never throws, stops further clears and stores the document again', async () => {
    const world = open();
    const clear = world.hold('clear');
    sendUntilClear(world.actor);
    await reached(() => world.count('clear') === 1);

    // 300 edits while the clear runs. The mailbox holds 256.
    expect(() => {
      for (let clock = 6; clock <= 305; clock += 1) world.actor.send(edit(clock));
    }).not.toThrow();
    clear.release();
    // The server now covers every edit the mailbox knows of. Without the overflow rule this confirms and clears again.
    world.actor.send(serverHas(1, 305));
    world.actor.send({ type: 'close' });
    const final = await world.actor.finished;

    expect(world.count('clear')).toBe(1);
    expect(world.count('write:done')).toBeGreaterThanOrEqual(1);
    expect(final).toMatchObject({ copy: 'present', dirty: true, gaveUp: true });
  });

  it('EF01 Mailbox overflow: a dropped close is applied after the next message and the actor still ends', async () => {
    const world = open();
    const clear = world.hold('clear');
    sendUntilClear(world.actor);
    await reached(() => world.count('clear') === 1);

    for (let clock = 6; clock <= 261; clock += 1) world.actor.send(edit(clock));
    expect(() => world.actor.send({ type: 'close' })).not.toThrow();
    clear.release();
    await expect(
      Promise.race([world.actor.finished, new Promise((_, reject) => setTimeout(() => reject(new Error('actor never ended')), 2000))]),
    ).resolves.toMatchObject({ closed: true });
  });

  it('EF01 Mailbox overflow: edits sent during a long storage effect are all applied in order afterwards', async () => {
    const world = open();
    const clear = world.hold('clear');
    sendUntilClear(world.actor);
    await reached(() => world.count('clear') === 1);

    for (let clock = 6; clock <= 105; clock += 1) world.actor.send(edit(clock));
    clear.release();
    world.actor.send(serverHas(1, 105));
    world.actor.send({ type: 'close' });
    const final = await world.actor.finished;
    // The ack knows every edit up to clock 105: the second clear happens only once the server covers all of them.
    expect(final.ack.mine).toEqual([{ client: CLIENT, clock: 105 }]);
    expect(final).toMatchObject({ copy: 'absent', dirty: false });
    expect(world.calls.indexOf('write:done')).toBeLessThan(world.calls.lastIndexOf('clear'));
  });

  it('EF01 Mailbox overflow: after the fiber ends, send does not throw and nothing runs', async () => {
    const world = open();
    world.actor.send({ type: 'close' });
    await world.actor.finished;
    const before = world.calls.length;
    expect(() => {
      world.actor.send(edit(9));
      world.actor.send({ type: 'settled' });
      world.actor.send({ type: 'close' });
    }).not.toThrow();
    await quiet();
    expect(world.calls.length).toBe(before);
  });
});

describe('EF01 actor: fiber death and interruption', () => {
  it('EF01 Fiber death: stop while the fiber waits ends it, finished rejects and no storage effect starts afterwards', async () => {
    const world = open();
    await world.actor.stop();
    await expect(world.actor.finished).rejects.toBeDefined();
    sendUntilClear(world.actor);
    await quiet();
    expect(world.calls).toEqual([]);
  });

  it('EF01 Fiber death: a throwing onState ends the fiber, finished rejects and the copy stays as it was', async () => {
    const world = open(() => {
      throw new Error('listener bug');
    });

    world.actor.send(connect(1));
    await expect(world.actor.finished).rejects.toThrow();
    world.actor.send({ type: 'settled' });
    await quiet();
    expect(world.calls).toEqual([]);
    expect(world.actor.state().copy).toBe('present');
  });

  it('EF01 Fiber death: a storage function that throws synchronously is a failure message, not a defect', async () => {
    const world = open();
    world.throwSynchronously('clear', new Error('disk gone'));
    sendUntilClear(world.actor);
    world.actor.send({ type: 'close' });
    await expect(world.actor.finished).rejects.toThrow('disk gone');
    expect(world.actor.state()).toMatchObject({ failed: true, gaveUp: true, copy: 'present' });
  });

  it('EF01 Interruption during clear: stop lets the clear complete, runs no mark-clean and leaves the page unsynced', async () => {
    const world = open();
    const clear = world.hold('clear');
    sendUntilClear(world.actor);
    await reached(() => world.count('clear') === 1);

    const stopped = world.actor.stop();
    await quiet();
    expect(world.count('clear:done'), 'the clear must not be cut in half').toBe(0);
    clear.release();
    await stopped;
    expect(world.count('clear:done')).toBe(1);
    expect(world.count('clean')).toBe(0);
    expect(world.actor.state()).toMatchObject({ copy: 'absent', dirty: true });
    await expect(world.actor.finished).rejects.toBeDefined();
  });
});

describe('EF01 actor: effect failure', () => {
  it('EF01 Effect failure: clear-copy rejects, so the copy is not marked clean, no later clear starts and finished rejects with the error', async () => {
    const world = open();
    world.failWith('clear', new Error('IndexedDB blocked'));
    sendUntilClear(world.actor);
    await reached(() => world.actor.state().failed);
    world.actor.send(serverHas(1, 5));
    world.actor.send({ type: 'close' });
    await expect(world.actor.finished).rejects.toThrow('IndexedDB blocked');
    expect(world.count('clear')).toBe(1);
    expect(world.count('clean')).toBe(0);
    expect(world.actor.state()).toMatchObject({ gaveUp: true, failed: true, dirty: true });
  });

  it('EF01 Effect failure: write-copy rejects, an edit that arrives afterwards is not stored and the caller sees the rejection', async () => {
    const world = open();
    world.failWith('write', new Error('quota exceeded'));
    world.actor.send(connect(1));
    world.actor.send(edit(9));
    await reached(() => world.actor.state().failed);
    world.actor.send(edit(10));
    world.actor.send({ type: 'close' });
    await expect(endsWithin(world.actor.finished), 'close after a late edit must still end the actor').rejects.toThrow('quota exceeded');
    expect(world.count('write')).toBe(1);
  });

  it('EF01 Effect failure: mark-clean rejects, so the copy is absent, the record remains and the caller sees the rejection', async () => {
    const world = open();
    world.failWith('clean', new Error('dirty list locked'));
    sendUntilClear(world.actor);
    await reached(() => world.actor.state().failed);
    world.actor.send({ type: 'close' });
    await expect(world.actor.finished).rejects.toThrow('dirty list locked');
    expect(world.actor.state()).toMatchObject({ copy: 'absent', dirty: true });
    expect(world.count('clean')).toBe(1);
  });
});

describe('EF01 actor: close', () => {
  it('EF01 Other: close applies the messages already queued, and a second close changes nothing', async () => {
    const world = open();
    const clear = world.hold('clear');
    sendUntilClear(world.actor);
    await reached(() => world.count('clear') === 1);

    world.actor.send(edit(9));
    world.actor.send({ type: 'close' });
    world.actor.send({ type: 'close' });
    clear.release();
    const final = await world.actor.finished;
    expect(world.count('write:done'), 'the queued edit must be stored before the actor ends').toBe(1);
    expect(final).toMatchObject({ closed: true, copy: 'present', dirty: true, owed: false });
    expect(world.count('clear')).toBe(1);
  });
});
