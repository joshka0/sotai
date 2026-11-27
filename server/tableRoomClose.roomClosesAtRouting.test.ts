/**
 * A table write whose room closes between routing and write.
 * Design: the write lands (through storage) or the caller gets a clean,
 * retryable answer that is not a 500; the row is neither lost nor duplicated.
 *
 * `applyPatch` calls `isLiveTable` and `editTableDoc` in one synchronous step,
 * so the room cannot close between those two reads (`core.ts:51-52`). The
 * first await after routing is `storage.getEntry` inside `editTableDoc`: the
 * last client leaves there, and the room is released before the write goes on.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Each case waits for debounced saves and socket reconnects.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const hook = vi.hoisted(() => ({ run: null as null | (() => Promise<void>) }));

vi.mock('./storage.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./storage.js')>();

  return {
    ...actual,
    // Only the call that `editTableDoc` awaits between its room lookup and its write runs the hook.
    getEntry: async (id: string) => {
      const entry = await actual.getEntry(id);

      if (hook.run && new Error().stack?.includes('editTableDoc')) { const run = hook.run; hook.run = null; await run(); }

      return entry;
    },
  };
});

const collab = await import('./collab.js');

const { HttpError } = await import('./errors.js');

const { startTableEnv } = await import('./tableRoomCloseSupport.js');

describe('table write: the room closes between routing and write', () => {
  let env: Awaited<ReturnType<typeof startTableEnv>>;
  beforeAll(async () => { env = await startTableEnv(); });
  afterAll(async () => { await env.close(); });

  const marked = async (table: Parameters<typeof env.committed>[0], owner: string) => (await env.committed(table)).rows.filter((row) => row.values.owner === owner).length;

  it('REST insert with a session (staged write): no 500, the row is committed once', async () => {
    const table = await env.table('Routing with session');
    const client = await env.connect(table);
    const insert = () => env.app.inject({ method: 'POST', url: `/api/tables/${table.id}/rows`, headers: table.headers, payload: { rows: [{ owner: 'x4-staged' }] } });

    hook.run = () => env.leaveAndClose(table, client);
    const first = await insert();
    expect(hook.run, 'the room closed inside editTableDoc').toBeNull();
    expect(collab.isDocLive(table.id)).toBe(false);

    expect.soft(first.statusCode, `the answer: ${first.body}`).toBeLessThan(500);

    if (first.statusCode >= 300) expect.soft((await insert()).statusCode, 'the retry lands').toBe(201);
    expect.soft(await marked(table, 'x4-staged'), 'committed rows with the new value').toBe(1);
  });

  it('insert without a request credential (a server-side caller): a clean answer, the row is committed once', async () => {
    const table = await env.table('Routing without credential');
    const client = await env.connect(table);
    const patch = { type: 'insertRows' as const, rows: [{ id: 'rx4direct', values: { owner: 'x4-direct' } }] };

    hook.run = () => env.leaveAndClose(table, client);
    const outcome = await collab.editTableDoc(table.id, patch).then(() => 'resolved', (err: unknown) => err);
    expect(hook.run, 'the room closed inside editTableDoc').toBeNull();

    if (outcome === 'resolved') {
      expect.soft(await marked(table, 'x4-direct'), 'a success answer means the row is committed').toBe(1);
    } else {
      const status = outcome instanceof HttpError ? outcome.status : 500;
      expect.soft(status, `the error maps to a 500: ${String(outcome)}`).toBeLessThan(500);
      expect.soft(await marked(table, 'x4-direct'), 'an error answer means the row is not committed').toBe(0);
    }
  });
});
