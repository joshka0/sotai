/**
 * Is seatbelt clause (d) of `tableWriteRefusal` reachable, and is
 * it active on a room that a real client was served?
 * Design (`tablePersist.ts` (d)): a room that serves a client was
 * seeded before admission, so `isDocSeeded` holds and a row delete by that
 * client commits ("a legitimate delete never reaches this branch").
 *
 * Interleave: the upgrade handler awaits `liveRank` a second time between
 * `ensureDocSeeded` and `setupWSConnection`. The only other client leaves in
 * that await, so the room closes and `seededDocs` is cleared. y-websocket's own
 * `getYDoc` then makes a new room that never passes `ensureDocSeeded`.
 * This is a page reload by the only viewer, with the old socket closing while
 * the new upgrade is in flight.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Each case waits for debounced saves and socket reconnects.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const hook = vi.hoisted(() => ({ calls: 0, atCall: 0, run: null as null | (() => Promise<void>) }));

vi.mock('./collabRank.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./collabRank.js')>();

  return {
    ...actual,
    liveRank: async (...args: Parameters<typeof actual.liveRank>) => {
      hook.calls += 1;

      if (hook.run && hook.calls === hook.atCall) { const run = hook.run; hook.run = null; await run(); }

      return actual.liveRank(...args);
    },
  };
});

const collab = await import('./collab.js');

const { holdsWithin, rowsOf, startTableEnv } = await import('./tableRoomCloseSupport.js');

describe('table room: seatbelt (d) on a room that serves a client', () => {
  let env: Awaited<ReturnType<typeof startTableEnv>>;
  beforeAll(async () => { env = await startTableEnv(); });
  afterAll(async () => { await env.close(); });

  it('control: a row delete in a room opened by one client commits', async () => {
    const table = await env.table('Single client');
    const client = await env.connect(table);
    expect(collab.isDocSeeded(table.id)).toBe(true);
    client.doc.transact(() => collab.tableRoots(client.doc).rows.delete(0, 1), 'local');
    expect(await holdsWithin(async () => (await env.committed(table)).rows.length === 2, 5_000), 'the delete commits').toBe(true);
  });

  it('a client admitted while the last other client leaves gets a confirmed room, and its row delete commits', async () => {
    const table = await env.table('Reload');
    const first = await env.connect(table);
    expect(collab.isDocSeeded(table.id)).toBe(true);

    // The second client's upgrade: `liveRank` call 1 is before `ensureDocSeeded`, call 2 is after it.
    hook.atCall = hook.calls + 2;
    hook.run = () => env.leaveAndClose(table, first);
    const second = await env.connect(table);
    expect(hook.run, 'the first client left between ensureDocSeeded and setupWSConnection').toBeNull();
    expect(collab.isLiveTable(table.id), 'the second client is served a seeded table room').toBe(true);
    expect(rowsOf(second.doc)).toHaveLength(3);

    expect.soft(collab.isDocSeeded(table.id), 'the served room is confirmed seeded (clause (d) is off)').toBe(true);

    second.doc.transact(() => collab.tableRoots(second.doc).rows.delete(0, 1), 'local');
    await holdsWithin(async () => (await env.committed(table)).rows.length === 2, 5_000);
    expect.soft((await env.committed(table)).rows.map((row) => row.id), 'the delete commits').toEqual(['r0000002', 'r0000003']);

    // The edit survives the room: the next opener sees the table without the deleted row.
    await env.leaveAndClose(table, second);
    const third = await env.connect(table);
    expect.soft(rowsOf(third.doc).map((row) => row.id), 'the next opener sees the delete').toEqual(['r0000002', 'r0000003']);
  });
});
