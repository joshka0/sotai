/**
 * Review finding 20: a table version restored into an OPEN room. The row, its
 * explicit version, the live room and a later flush all hold the restored
 * version, and the test supplies no missing commit.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as fs from 'node:fs/promises';
import * as Y from 'yjs';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import * as collab from './collab.js';
import { restoreVersion } from './content/restoreVersion.js';
import { listPageVersions, readPageVersion } from './content/history.js';
import { readPageContentRow } from './content/pageContent.js';
import type { TableColumn, TableDoc, TableRow } from '../shared/contracts.js';

let teardownSchema: () => Promise<void>;

beforeAll(async () => {
  teardownSchema = await setUpTestSchema();
});

afterAll(async () => {
  await teardownSchema();
});

const COLUMNS: TableColumn[] = [
  { id: 'week', name: 'Week', type: 'select', options: [{ value: 'W8', color: 'blue' }, { value: 'W9', color: 'green' }] },
  { id: 'owner', name: 'Owner', type: 'text' },
  { id: 'goal', name: 'Goal', type: 'longtext' },
  { id: 'done', name: 'Done', type: 'checkbox' },
  { id: 'status', name: 'Status', type: 'status', options: [{ value: 'TODO', color: 'gray' }, { value: 'DONE', color: 'green' }] },
];

function row(id: string, week: string, owner: string, goal: string, done: boolean, status: string): TableRow {
  return { id, values: { week, owner, goal, done, status } };
}

function fixtureDoc(id = '01jcxyz8q0w3m4e5r6'): TableDoc {
  return {
    meta: { id, version: 1, rowIds: 'column' },
    head: '# Weekly Plan\n\nIntro prose.\n\n',
    tail: '\nTrailing prose.\n',
    columns: COLUMNS.map((c) => ({ ...c })),
    views: [
      {
        id: 'all',
        name: 'All records',
        columns: { hidden: [], order: [], width: {} },
        sort: [],
        filter: { op: 'and', rules: [] },
        frozen: 0,
        rowHeight: 'short',
      },
    ],
    rows: [
      row('r0000001', 'W8', 'sk', 'Ship the thing', false, 'TODO'),
      row('r0000002', 'W8', 'va', 'Review the other thing', false, 'TODO'),
      row('r0000003', 'W9', 'sk', 'Plan next week', true, 'DONE'),
    ],
  };
}

function rowById(doc: TableDoc, id: string): TableRow {
  const r = doc.rows.find((x) => x.id === id);

  if (!r) throw new Error(`no row ${id}`);

  return r;
}


async function makeRestoreTable(label: string): Promise<{ space: string; id: string; ydoc: Y.Doc; rev: number }> {
  const space = await storage.createSpace(`${label} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, null);
  const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Weekly Plan', kind: 'table', columns: COLUMNS });
  await storage.writeTableDoc(page.id, fixtureDoc(page.id));
  const rev = (await listPageVersions(page.id))[0]!.rev;
  const ydoc = new Y.Doc();
  await collab.bindState(page.id, ydoc);
  const { docs } = (await import('node:module')).createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
  docs.set(page.id, ydoc);

  return { space: space.slug, id: page.id, ydoc, rev };
}

function cleanup(id: string, space: string): Promise<void> {
  return (async () => {
    const { docs } = (await import('node:module')).createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
    docs.delete(id);
    await deleteTestSpace(space);
  })();
}

describe('table restore into an open room', () => {
  it('cell', async () => {
    const { space, id, ydoc, rev } = await makeRestoreTable('Table Restore Cell');

    try {
      await collab.editTableDoc(id, { type: 'updateRows', rowIds: ['r0000002'], values: { owner: 'later' } });
      await collab.persistDoc(id, ydoc);
      await restoreVersion(id, rev);
      const committed = (await readPageContentRow(id))!;
      expect((await listPageVersions(id))[0]!.rev).toBe(committed.rev);
      expect(await readPageVersion(id, committed.rev)).toBe(committed.body);
      const room = collab.getLiveTable(id)!;
      expect(rowById(room, 'r0000002').values.owner).toBe('va');
      expect(rowById(room, 'r0000001').values.owner).toBe('sk');
      expect(rowById(room, 'r0000003').values.owner).toBe('sk');
      expect(rowById(room, 'r0000001').values.goal).toBe('Ship the thing');
      const rowDoc = await storage.readFreshTableDoc(id);
      expect(rowById(rowDoc, 'r0000002').values.owner).toBe('va');
      expect(rowById(rowDoc, 'r0000003').values.owner).toBe('sk');
      await collab.persistDoc(id, ydoc);
      expect(rowById(await storage.readFreshTableDoc(id), 'r0000002').values.owner).toBe('va');
    } finally {
      await cleanup(id, space);
    }
  });

  it('row order', async () => {
    const { space, id, ydoc, rev } = await makeRestoreTable('Table Restore Order');

    try {
      await collab.editTableDoc(id, { kind: 'rows:move', id: 'r0000003', to: 0 });
      await collab.persistDoc(id, ydoc);
      const roots = collab.tableRoots(ydoc);
      const kept = roots.rows.toArray().filter(r => r.get('id') !== 'r0000003');
      const changes: string[] = [];
      roots.rows.observeDeep(events => {
        for (const e of events) if (e instanceof Y.YMapEvent) changes.push(...e.keysChanged);
      });
      await restoreVersion(id, rev);
      const committed = (await readPageContentRow(id))!;
      expect((await listPageVersions(id))[0]!.rev).toBe(committed.rev);
      const room = collab.getLiveTable(id)!;
      expect(room.rows.map((r) => r.id)).toEqual(['r0000001', 'r0000002', 'r0000003']);
      expect(changes).toEqual([]);
      expect(roots.rows.get(0)).toBe(kept[0]);
      expect(roots.rows.get(1)).toBe(kept[1]);
      expect(room.rows.map(r => r.values)).toEqual(fixtureDoc(id).rows.map(r => r.values));
      expect(rowById(room, 'r0000002').values.owner).toBe('va');
      expect((await storage.readFreshTableDoc(id)).rows.map((r) => r.id)).toEqual(['r0000001', 'r0000002', 'r0000003']);
    } finally {
      await cleanup(id, space);
    }
  });

  it('a column', async () => {
    const { space, id, ydoc, rev } = await makeRestoreTable('Table Restore Column');

    try {
      await collab.editTableDoc(id, { type: 'updateColumn', columnId: 'owner', column: { name: 'Responsible' } });
      const columns = collab.tableRoots(ydoc).columns;
      const owner = columns.get(1).clone();
      ydoc.transact(() => { columns.delete(1, 1); columns.insert(0, [owner]); });
      await collab.persistDoc(id, ydoc);
      await restoreVersion(id, rev);
      const committed = (await readPageContentRow(id))!;
      expect((await listPageVersions(id))[0]!.rev).toBe(committed.rev);
      const room = collab.getLiveTable(id)!;
      expect(room.columns.find((c) => c.id === 'owner')!.name).toBe('Owner');
      expect(room.columns.map(c => c.id)).toEqual(['week', 'owner', 'goal', 'done', 'status']);
      expect(rowById(room, 'r0000001').values.owner).toBe('sk');
      expect((await storage.readFreshTableDoc(id)).columns.find((c) => c.id === 'owner')!.name).toBe('Owner');
    } finally {
      await cleanup(id, space);
    }
  });

  it('a deleted row', async () => {
    const { space, id, ydoc, rev } = await makeRestoreTable('Table Restore Delete');

    try {
      await collab.editTableDoc(id, { type: 'deleteRows', rowIds: ['r0000002'] });
      await collab.persistDoc(id, ydoc);
      await restoreVersion(id, rev);
      const committed = (await readPageContentRow(id))!;
      expect((await listPageVersions(id))[0]!.rev).toBe(committed.rev);
      const room = collab.getLiveTable(id)!;
      expect(room.rows.map((r) => r.id)).toEqual(['r0000001', 'r0000002', 'r0000003']);
      expect(rowById(room, 'r0000002').values.owner).toBe('va');
      expect((await storage.readFreshTableDoc(id)).rows.map((r) => r.id)).toEqual(['r0000001', 'r0000002', 'r0000003']);
    } finally {
      await cleanup(id, space);
    }
  });

  it('an inserted row', async () => {
    const { space, id, ydoc, rev } = await makeRestoreTable('Table Restore Insert');

    try {
      await collab.editTableDoc(id, { type: 'insertRows', rows: [row('r0000004', 'W9', 'zz', 'added later', false, 'TODO')] });
      await collab.persistDoc(id, ydoc);
      await restoreVersion(id, rev);
      const committed = (await readPageContentRow(id))!;
      expect((await listPageVersions(id))[0]!.rev).toBe(committed.rev);
      expect(collab.getLiveTable(id)!.rows.map((r) => r.id)).toEqual(['r0000001', 'r0000002', 'r0000003']);
      expect((await storage.readFreshTableDoc(id)).rows.map((r) => r.id)).toEqual(['r0000001', 'r0000002', 'r0000003']);
      await collab.persistDoc(id, ydoc);
      expect((await storage.readFreshTableDoc(id)).rows.map((r) => r.id)).toEqual(['r0000001', 'r0000002', 'r0000003']);
    } finally {
      await cleanup(id, space);
    }
  });

  it('an added view', async () => {
    const { space, id, ydoc, rev } = await makeRestoreTable('Table Restore View');

    try {
      const view = {
        id: 'mine', name: 'Mine', columns: { hidden: [], order: [], width: {} }, sort: [],
        filter: { op: 'and' as const, rules: [] }, frozen: 0, rowHeight: 'short' as const,
      };

      await collab.editTableDoc(id, { type: 'addView', view });
      await collab.persistDoc(id, ydoc);
      await restoreVersion(id, rev);
      const committed = (await readPageContentRow(id))!;
      expect((await listPageVersions(id))[0]!.rev).toBe(committed.rev);
      const room = collab.getLiveTable(id)!;
      expect(room.views.map((v) => v.id)).toEqual(['all']);
      expect(room.columns.map((c) => c.id)).toEqual(['week', 'owner', 'goal', 'done', 'status']);
      expect((await storage.readFreshTableDoc(id)).views.map((v) => v.id)).toEqual(['all']);
      await collab.persistDoc(id, ydoc);
      expect(collab.getLiveTable(id)!.views.map((v) => v.id)).toEqual(['all']);
    } finally {
      await cleanup(id, space);
    }
  });
});
