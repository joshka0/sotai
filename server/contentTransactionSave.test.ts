/**
 * The transaction-owned save (N6) and the missing-index-row case (F5).
 *
 * N6: a direct save inside an authorization transaction must consume the
 * debounce it owns, so a rolled-back transaction leaves no timer that writes
 * through its released client. F5: an explicit save must reject when the real
 * delete already removed the index row.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import { query } from './db/pool.js';
import * as authorization from './authorization/store.js';
import * as tables from './tables/service.js';
import * as collab from './collab.js';
import { systemColumns } from '../shared/forms/index.js';
import { loadSnapshot } from './content/roomSnapshot.js';
import { yEngineFor } from './content/yjsEngine.js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

let teardownSchema: () => Promise<void>;

beforeAll(async () => {
  teardownSchema = await setUpTestSchema();
});

afterAll(async () => {
  await teardownSchema();
});

async function liveTable(space: string, columns: Array<{ id: string; name: string; type: 'text' }>, rows: Array<{ id: string; values: Record<string, string> }> = []): Promise<{ id: string; room: Y.Doc }> {
  const page = await storage.createPage({ space, parentPath: '', title: 'T', kind: 'table' });
  await storage.writeTableDoc(page.id, {
    meta: { id: page.id, version: 1, rowIds: 'column' },
    head: '# T\n\n', tail: '',
    columns,
    views: [{ id: 'all', name: 'All', columns: { hidden: [], order: [], width: {} }, sort: [], filter: { op: 'and', rules: [] }, frozen: 0, rowHeight: 'short' }],
    rows,
  });
  const room = new Y.Doc();
  await collab.bindState(page.id, room);
  const { docs } = require('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
  docs.set(page.id, room);

  return { id: page.id, room };
}

async function waitFor(assertion: () => Promise<void>, ms = 5_000): Promise<void> {
  const end = Date.now() + ms;

  for (;;) {
    try {
      await assertion();

      return;
    } catch (err) {
      if (Date.now() > end) throw err;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
}

describe('N6: a rolled-back transaction leaves no save timer behind', () => {
  it('a failed form submission cannot persist its first column after rollback', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const space = await storage.createSpace(`Tx Save N6 ${Date.now()}`, null);

    try {
      const columns = Array.from({ length: 79 }, (_, i) => ({ id: `c${i}`, name: `C${i}`, type: 'text' as const }));
      const { id } = await liveTable(space.slug, columns);
      const before = (await query<{ rev: string }>('SELECT rev FROM page_content WHERE page_id = $1', [id]))[0]!;
      const versions = (await query<{ count: string }>('SELECT COUNT(*)::text AS count FROM page_versions WHERE page_id = $1', [id]))[0]!;
      const { docs } = require('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };

      try {
        // The first system column reaches 80 (allowed) and the second would be
        // 81, which the table service rejects before any SQL error.
        await expect(
          authorization.transaction(async () => {
            await tables.addColumn(id, systemColumns()[0]!);
            await tables.addColumn(id, systemColumns()[1]!);
          }),
        ).rejects.toThrow(/limit/i);

        // Let the room's 800 ms debounce pass: a timer left armed by the
        // transaction would write through its released client here.
        await new Promise((resolve) => setTimeout(resolve, 1_200));
        const committed = await storage.readFreshTableDoc(id);
        expect(committed.columns).toHaveLength(79);
        expect(committed.columns.map((c) => c.id)).not.toContain(systemColumns()[0]!.id);
        expect((await query<{ rev: string }>('SELECT rev FROM page_content WHERE page_id = $1', [id]))[0]!.rev).toBe(before.rev);
        expect((await query<{ count: string }>('SELECT COUNT(*)::text AS count FROM page_versions WHERE page_id = $1', [id]))[0]!.count).toBe(versions.count);
      } finally {
        docs.delete(id);
      }
    } finally {
      vi.restoreAllMocks();
      await deleteTestSpace(space.slug);
    }
  }, 20_000);

  it('a pending user cell edit survives the rollback, and the failed column does not', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const space = await storage.createSpace(`Tx Save N6 Edit ${Date.now()}`, null);

    try {
      const columns = Array.from({ length: 79 }, (_, i) => ({ id: `c${i}`, name: `C${i}`, type: 'text' as const }));
      const { id, room } = await liveTable(space.slug, columns, [{ id: 'r1', values: { c0: 'old' } }]);
      const { docs } = require('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };

      try {
        // A user edit is pending in the room (its own 800 ms debounce).
        const row = collab.tableRoots(room).rows.toArray().find((m) => m.get('id') === 'r1')!;
        row.set('c0', 'typed');

        await expect(
          authorization.transaction(async () => {
            await tables.addColumn(id, systemColumns()[0]!);
            await tables.addColumn(id, systemColumns()[1]!);
          }),
        ).rejects.toThrow(/limit/i);

        // After the rollback the independent edit still reaches the row, and
        // the rolled-back system column never does.
        await waitFor(async () => {
          const committed = await storage.readFreshTableDoc(id);
          expect(committed.rows[0]!.values.c0).toBe('typed');
          expect(committed.columns).toHaveLength(79);
          expect(committed.columns.map((c) => c.id)).not.toContain(systemColumns()[0]!.id);
        });
      } finally {
        docs.delete(id);
      }
    } finally {
      vi.restoreAllMocks();
      await deleteTestSpace(space.slug);
    }
  }, 20_000);

});

describe('F5: an explicit save rejects when the index row is gone', () => {
  it('a real delete removes the index row, so the queued explicit save rejects', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const space = await storage.createSpace(`Tx Save F5 ${Date.now()}`, null);

    try {
      const { id } = await liveTable(space.slug, [{ id: 'a', name: 'A', type: 'text' }]);
      const { docs } = require('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };

      try {
        await storage.deletePage(id);
        await expect(collab.flushDocExplicit(id)).rejects.toThrow(/commit|failed/i);
      } finally {
        docs.delete(id);
      }
    } finally {
      vi.restoreAllMocks();
      await deleteTestSpace(space.slug);
    }
  }, 20_000);
});

describe('N10: a successful form transaction reuses a pending live column', () => {
  it('does not fork the submitter column into duplicate ids', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const space = await storage.createSpace(`Tx Save N10 ${Date.now()}`, null);

    try {
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'N10', kind: 'table' });
      await storage.writeTableDoc(page.id, {
        meta: { id: page.id, version: 1, rowIds: 'column' },
        head: '# N10\n\n', tail: '',
        columns: [{ id: 'name', name: 'Name', type: 'text' }],
        views: [{ id: 'all', name: 'All', columns: { hidden: [], order: [], width: {} }, sort: [], filter: { op: 'and', rules: [] }, frozen: 0, rowHeight: 'short' }],
        rows: [],
      });
      const form = await storage.createFormFromTable(page.id);
      const formEntry = await storage.requireEntry(form.id);

      const room = new Y.Doc();
      yEngineFor(room).applyUpdate(room, (await loadSnapshot(page.id))!);
      const { docs } = require('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
      docs.set(page.id, room);

      try {
        // The client's pending schema edit: a column whose id the form's
        // system column will also use. It has not been flushed.
        const pending = new Y.Map();
        pending.set('id', 'submitter');
        pending.set('name', 'Submitter');
        pending.set('type', 'text');
        collab.tableRoots(room).columns.push([pending]);

        const { submitForm } = await import('./forms/service.js');
        await authorization.transaction(() => submitForm(formEntry, 'Ada', { name: 'Ada' }));

        const live = collab.tableDocFromYDoc(room);
        expect(live.columns.filter((c) => c.id === 'submitter')).toHaveLength(1);

        // The room's next save is not refused, and the committed row carries
        // the one submitter column and the submitted row.
        expect(await collab.persistDoc(page.id, room)).toBe(true);
        const committed = await storage.readFreshTableDoc(page.id);
        expect(committed.columns.filter((c) => c.id === 'submitter')).toHaveLength(1);
        expect(committed.columns.map((c) => c.id)).toContain('submitted_at');
        expect(committed.rows).toHaveLength(1);
      } finally {
        docs.delete(page.id);
      }
    } finally {
      vi.restoreAllMocks();
      await deleteTestSpace(space.slug);
    }
  }, 20_000);
});
