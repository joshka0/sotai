/**
 * An error answer of a table write (`editTableDoc`, `replaceTableInRoom` in
 * `collab.ts`). Both commit on a copy of the room first.
 * Design: an error answer means the edit is not applied: not in the room, not
 * at its clients, and not committed later.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Each case waits for debounced saves and socket reconnects.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const hook = vi.hoisted(() => ({ failNext: false }));

vi.mock('./content/pageContent.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./content/pageContent.js')>();

  return {
    ...actual,
    // One content commit fails, as on a lost database connection.
    writePageContent: async (...args: Parameters<typeof actual.writePageContent>) => {
      if (hook.failNext) { hook.failNext = false; throw new Error('injected: the content commit failed once'); }

      return actual.writePageContent(...args);
    },
  };
});

const collab = await import('./collab.js');

const fixture = await import('./fixture.js');

const { setPersistRetryBaseMsForTests } = await import('./content/retryPolicy.js');

const { restoreTableFromMarkdown } = await import('./tables/service.js');

const { holdsWithin, rowsOf, startTableEnv } = await import('./tableRoomCloseSupport.js');

const ids = (rows: Array<{ id: string }>) => rows.map((row) => row.id);

const FIXTURE_IDS = ['r0000001', 'r0000002', 'r0000003'];

const duplicate = { id: 'r0000001', values: { owner: 'duplicate' } };

describe('table write: an error answer while the room keeps the patch', () => {
  let env: Awaited<ReturnType<typeof startTableEnv>>;
  beforeAll(async () => { env = await startTableEnv(); setPersistRetryBaseMsForTests(200); });
  afterAll(async () => { await env.close(); });

  it('control, staged write: a refused YAML append of the own export answers 400 and leaves the room as it was', async () => {
    const table = await env.table('Refused append');
    const client = await env.connect(table);
    const yaml = await env.app.inject({ method: 'GET', url: `/api/tables/${table.id}/export?format=yaml`, headers: table.headers });
    expect(yaml.statusCode).toBe(200);
    const answer = await env.app.inject({ method: 'POST', url: `/api/tables/${table.id}/import`, headers: table.headers, payload: { format: 'yaml', mode: 'append', data: yaml.body } });
    expect.soft(answer.statusCode, `the answer: ${answer.body}`).toBe(400);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect.soft(ids(rowsOf(client.doc)), 'rows at the client').toEqual(FIXTURE_IDS);
    expect.soft(ids((await env.committed(table)).rows), 'committed rows').toEqual(FIXTURE_IDS);
  });

  it('without a request credential: a refused insert of a duplicate row id is not left in the room', async () => {
    const table = await env.table('Refused duplicate');
    const client = await env.connect(table);
    const error = await collab.editTableDoc(table.id, { type: 'insertRows', rows: [duplicate] }).then(() => undefined, (err: Error) => err);
    expect(error, 'the caller gets an error').toBeInstanceOf(Error);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect.soft(ids(collab.getLiveTable(table.id)?.rows ?? []), 'rows in the room after the error').toEqual(FIXTURE_IDS);
    expect.soft(ids(rowsOf(client.doc)), 'rows at the client after the error').toEqual(FIXTURE_IDS);

    // The room still saves: a later edit by the client commits.
    client.doc.transact(() => collab.tableRoots(client.doc).rows.get(1).set('owner', 'later-edit'), 'local');
    const saved = await holdsWithin(async () => (await env.committed(table)).rows.some((row) => row.values.owner === 'later-edit'), 4_000);
    expect.soft(saved, 'a later edit by the client commits').toBe(true);
  });

  it('restore in a live room: a restore answered with an error is not committed later', async () => {
    const table = await env.table('Restore');
    const original = await fixture.readCommittedBody(table.contentId);
    const client = await env.connect(table);
    client.doc.transact(() => collab.tableRoots(client.doc).rows.get(0).set('owner', 'edited'), 'local');
    const owner = async () => (await env.committed(table)).rows[0].values.owner;
    expect(await holdsWithin(async () => (await owner()) === 'edited', 5_000), 'the edit is committed before the restore').toBe(true);

    hook.failNext = true;
    const error = await restoreTableFromMarkdown(table.id, original).then(() => undefined, (err: Error) => err);
    expect(hook.failNext, 'the injected failure hit the restore commit').toBe(false);
    expect(error, 'the caller gets an error').toBeInstanceOf(Error);

    expect.soft(rowsOf(client.doc)[0].values.owner, 'the value at the client right after the error').toBe('edited');
    // The save owner retries after 200 ms here (2 s in production).
    await holdsWithin(async () => (await owner()) !== 'edited', 3_000);
    expect.soft(await owner(), 'the committed value after the retry window').toBe('edited');
  });
});
