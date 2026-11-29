/**
 * EF01, "Actor failure list" -> "Mailbox overflow" (docs/state-machines/EF01-failures.md).
 *
 * Written from that list. The real actor (`startFlushActor`) runs over a fake disk whose clear the test holds
 * open, so the mailbox fills while the fiber is busy. The default mailbox size (256) is used.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { Clock } from '../collabAck.pure';
import { initialFlushState, type FlushMessage, type FlushState } from './flushActor.pure';
import { startFlushActor, type FlushActor } from './flushActor';

/** The failure list fixes the size: "The mailbox holds 256 messages." The test does not read it from the code. */
const MAILBOX_CAPACITY = 256;

const CLIENT = 11;

const snapshot = { vector: [{ client: CLIENT, clock: 5 }] as Clock[], deletions: [], at: 0 };

/** A disk that records its calls, and whose clear waits until the test releases it. */
function world() {
  const calls: string[] = [];
  let release = () => {};

  const gate = new Promise<void>((resolve) => { release = resolve; });
  const states: FlushState[] = [];

  const storage = {
    clearCopy: async () => { calls.push('clear'); await gate; calls.push('clear:done'); },
    writeCopy: async () => { calls.push('write'); },
    markClean: async () => { calls.push('clean'); },
    probe: () => { calls.push('probe'); },
  };

  const actor = startFlushActor(initialFlushState(snapshot), storage, (state) => { states.push(state); });
  running.push(actor);

  return { actor, calls, states, release, count: (name: string) => calls.filter((call) => call === name).length };
}

const running: FlushActor[] = [];

afterEach(async () => { await Promise.all(running.splice(0).map((actor) => actor.stop())); });

const connect: FlushMessage = { type: 'status', connected: true, generation: 1, snapshot };

const serverHas = (clock: number): FlushMessage => ({ type: 'frame-vector', generation: 1, vector: [{ client: CLIENT, clock }] });

const edit = (clock: number): FlushMessage => ({ type: 'local', vector: [{ client: CLIENT, clock }], deletions: [], at: clock });

/** The server covers the copy and the settle delay is over: the actor starts its clear, which the test holds. */
async function startHeldClear(w: ReturnType<typeof world>) {
  w.actor.send(connect);
  w.actor.send(serverHas(5));
  w.actor.send({ type: 'settled' });
  await expect.poll(() => w.count('clear'), { timeout: 2000, interval: 5 }).toBe(1);
}

const endsWithin = <T>(promise: Promise<T>, ms = 2000) =>
  Promise.race([promise, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('actor did not end')), ms))]);

describe('EF01 actor: mailbox overflow', () => {
  it('EF01 Mailbox overflow: a dropped close never overtakes a queued edit, which is stored before the fiber ends', async () => {
    const w = world();
    await startHeldClear(w);
    // The mailbox holds one edit and 255 frames the server sent: it is full (256). Then `close` does not fit.
    w.actor.send(edit(6));

    for (let frame = 0; frame < MAILBOX_CAPACITY - 1; frame += 1) w.actor.send(serverHas(5));
    expect(() => w.actor.send({ type: 'close' })).not.toThrow();
    w.release();

    const final = await endsWithin(w.actor.finished);

    expect(w.count('write')).toBeGreaterThanOrEqual(1);
    expect(w.calls.indexOf('write')).toBeGreaterThan(w.calls.indexOf('clear:done'));
    expect(w.count('clean')).toBe(0);
    expect(final).toMatchObject({ closed: true, copy: 'present', dirty: true, owed: false });
  });

  it('EF01 Mailbox overflow: after the fiber ended, send does not throw and nothing runs', async () => {
    const w = world();
    await startHeldClear(w);
    w.release();
    w.actor.send({ type: 'close' });
    await endsWithin(w.actor.finished);
    const before = w.calls.length;

    expect(() => {
      w.actor.send(edit(9));
      w.actor.send({ type: 'settled' });
      w.actor.send({ type: 'close' });
    }).not.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(w.calls).toHaveLength(before);
  });

  it('EF01 Mailbox overflow: a dropped message makes the actor give up clearing and store the document, even when the server later covers every edit it knows', async () => {
    const w = world();
    await startHeldClear(w);
    // 300 edits while the clear runs: 256 fit, the rest are dropped.
    expect(() => { for (let clock = 6; clock < 306; clock += 1) w.actor.send(edit(clock)); }).not.toThrow();
    w.release();
    // The actor applied every edit that the mailbox accepted (clocks up to 261). Now the server covers all of them.
    const accepted = 5 + MAILBOX_CAPACITY;
    await expect.poll(() => w.states.at(-1)?.ack.mine.find((clock) => clock.client === CLIENT)?.clock, { timeout: 4000, interval: 5 }).toBe(accepted);
    w.actor.send(serverHas(accepted));
    w.actor.send({ type: 'close' });

    const final = await endsWithin(w.actor.finished);

    expect(w.count('clear')).toBe(1);
    expect(w.count('write')).toBeGreaterThanOrEqual(1);
    expect(w.count('clean')).toBe(0);
    expect(final).toMatchObject({ copy: 'present', dirty: true, gaveUp: true });
  });

  it('EF01 Mailbox overflow: a close that is dropped together with an edit changes nothing already done', async () => {
    const w = world();
    await startHeldClear(w);

    for (let clock = 6; clock < 6 + MAILBOX_CAPACITY; clock += 1) w.actor.send(edit(clock)); // fills the mailbox
    w.actor.send(edit(6 + MAILBOX_CAPACITY)); // dropped: the overflow step is owed
    w.actor.send({ type: 'close' }); // dropped too
    w.release();

    const final = await endsWithin(w.actor.finished);

    expect(w.count('clear')).toBe(1);
    expect(w.calls.filter((call) => call === 'write').length).toBeGreaterThanOrEqual(1);
    expect(w.count('clean')).toBe(0);
    expect(final).toMatchObject({ closed: true, gaveUp: true, copy: 'present', dirty: true });
  });

  it('EF01 Mailbox overflow: edits sent during a long storage effect, up to the mailbox limit, are all applied afterwards in order', async () => {
    const w = world();
    await startHeldClear(w);
    const last = 5 + MAILBOX_CAPACITY; // a full mailbox: the limit itself

    for (let clock = 6; clock <= last; clock += 1) w.actor.send(edit(clock));
    w.release();
    w.actor.send({ type: 'close' });

    const final = await endsWithin(w.actor.finished);

    // No edit was dropped: the actor knows the last clock, and it did not give up.
    expect(final.ack.mine).toEqual([{ client: CLIENT, clock: last }]);
    expect(final.gaveUp).toBe(false);
    const known = w.states.map((state) => state.ack.mine.find((clock) => clock.client === CLIENT)?.clock ?? 0);
    expect(known).toEqual([...known].sort((a, b) => a - b));
    expect(w.calls.indexOf('write')).toBeGreaterThan(w.calls.indexOf('clear:done'));
  });
});
