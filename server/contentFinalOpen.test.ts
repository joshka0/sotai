import { afterAll, beforeAll, expect, it } from 'vitest';
import * as Y from 'yjs';
import { createRequire } from 'node:module';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import * as rawStorage from './storage.js';
import * as collab from './collab.js';
import * as authorization from './authorization/store.js';
import { writePageContent } from './content/pageContent.js';
import { loadSnapshot } from './content/roomSnapshot.js';
import { query } from './db/pool.js';
import { pollUntil } from './testWait.js';

let cleanup: () => Promise<void>;

beforeAll(async () => { cleanup = await setUpTestSchema(); });

afterAll(async () => { await cleanup(); });

it('FR4: first table open adopts a snapshot committed while its initialization waits', async () => {
  const space = await storage.createSpace(`Final first table ${Date.now()}`, null);
  const p = await storage.createPage({ space: space.slug, parentPath: '', title: 'Table', kind: 'table' });
  const initial = await storage.readFreshTableDoc(p.id);
  expect(await loadSnapshot(p.id)).toBeUndefined();
  const { docs } = createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
  const room = new Y.Doc(); docs.set(p.id, room);
  let binding: Promise<void> | undefined;

  try {
    await authorization.transaction(async () => {
      await authorization.transactionDb().query('SELECT 1 FROM page_content WHERE page_id = $1 FOR UPDATE', [p.id]);
      binding = authorization.withoutTransactionClient(() => collab.bindState(p.id, room));
      await pollUntil(async () => (await authorization.withoutTransactionClient(() => query<{ n: string }>(
        "SELECT count(*)::text AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query LIKE '%page_content%'",
      )))[0].n !== '0');
      // R6: inside the authorization transaction the write joins it through its client.
      const next = { ...initial, head: '# Committed while opening\n\n' };
      await writePageContent(authorization.transactionDb(), p.id, async (row) => ({
        body: rawStorage.composeTableFile(next, await rawStorage.requireEntry(p.id), row.body),
        ydoc: collab.tableSnapshotFor(row.ydoc, next),
        version: true,
      }));
    });
    await binding;
    const snapshot = new Y.Doc();

    try {
      Y.applyUpdate(snapshot, (await loadSnapshot(p.id))!);
      expect(collab.tableDocFromYDoc(snapshot)).toEqual(await storage.readFreshTableDoc(p.id));
      expect(collab.tableDocFromYDoc(room)).toEqual(await storage.readFreshTableDoc(p.id));
    } finally { snapshot.destroy(); }
  } finally {
    await binding;
    docs.delete(p.id); room.destroy(); await deleteTestSpace(space.slug);
  }
});
