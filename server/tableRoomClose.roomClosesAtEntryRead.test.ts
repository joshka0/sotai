/**
 * `editTableDoc` reads the room, awaits `storage.getEntry`, and then
 * writes to the room it read before the await (write-after-close).
 * Design: a success answer means the row is committed and is in the room that
 * is served now; the row is neither lost nor duplicated.
 *
 * Interleave: in that await the last client leaves, the room is released and
 * destroyed, and another client opens a new room for the same table.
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

const { holdsWithin, rowsOf, startTableEnv } = await import('./tableRoomCloseSupport.js');

type Env = Awaited<ReturnType<typeof startTableEnv>>;

type Client = Awaited<ReturnType<Env['connect']>>;

describe('table write: the room is replaced while editTableDoc awaits getEntry', () => {
  let env: Env;
  beforeAll(async () => { env = await startTableEnv(); });
  afterAll(async () => { await env.close(); });

  /** Arms the hook: the first client leaves, the room closes, a second client opens a new room. */
  async function replacedRoom(label: string) {
    const table = await env.table(label);
    const first = await env.connect(table);
    const before = collab.roomDoc(table.id);
    const state = { table, second: undefined as Client | undefined, replaced: false };
    hook.run = async () => {
      await env.leaveAndClose(table, first);
      state.second = await env.connect(table);
      state.replaced = collab.roomDoc(table.id) !== before;
    };

    return state;
  }

  async function expectRowOnce(state: Awaited<ReturnType<typeof replacedRoom>>, owner: string) {
    expect(hook.run, 'the hook ran inside editTableDoc').toBeNull();
    expect(state.replaced, 'a new room serves the table').toBe(true);
    const count = (rows: Array<{ values: Record<string, unknown> }>) => rows.filter((row) => row.values.owner === owner).length;
    await holdsWithin(async () => count((await env.committed(state.table)).rows) === 1, 3_000);
    expect.soft(count((await env.committed(state.table)).rows), 'committed rows with the new value').toBe(1);
    await holdsWithin(() => count(rowsOf(state.second!.doc)) === 1, 3_000);
    expect.soft(count(rowsOf(state.second!.doc)), 'rows with the new value at the client of the new room').toBe(1);
  }

  it('REST insert with a session (staged write): 201, the row is committed and in the new room', async () => {
    const state = await replacedRoom('Replaced room with session');
    const answer = await env.app.inject({ method: 'POST', url: `/api/tables/${state.table.id}/rows`, headers: state.table.headers, payload: { rows: [{ owner: 'c20c-staged' }] } });
    expect.soft(answer.statusCode, `the answer: ${answer.body}`).toBe(201);
    await expectRowOnce(state, 'c20c-staged');
  });

  it('insert without a request credential (a server-side caller): a success answer means the row is kept', async () => {
    const state = await replacedRoom('Replaced room without credential');
    const patch = { type: 'insertRows' as const, rows: [{ id: 'rc20cdirect', values: { owner: 'c20c-direct' } }] };
    const outcome = await collab.editTableDoc(state.table.id, patch).then((doc) => doc, (err: unknown) => err as Error);
    // An error answer would be a clean refusal; this case is about what a success answer promises.
    expect('rows' in outcome, `editTableDoc answered: ${outcome instanceof Error ? outcome.message : 'a table'}`).toBe(true);
    await expectRowOnce(state, 'c20c-direct');
  });
});
