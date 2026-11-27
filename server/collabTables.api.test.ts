import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as Y from "yjs";
import { setUpTestSchema, deleteTestSpace } from "./db/testSchema.js";
import * as storage from "./fixture.js";
import { waitForCommittedContent } from "./testWait.js";
import * as collab from "./collab.js";
import { COLUMNS, row, fixtureDoc, rowById } from './collabTables.fixture.js';

describe('table collab API (editTableDoc, getLiveTable, applyH1Rename)', () => {
  let teardownSchema: () => Promise<void>;
  let liveDocs: Map<string, Y.Doc>;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    const { createRequire } = await import('node:module');
    const nodeRequire = createRequire(import.meta.url);
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    liveDocs = (nodeRequire('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> }).docs;
  });
  afterAll(async () => {
    await teardownSchema();
  });

  async function makeLiveTable(label: string): Promise<{ space: string; id: string; ydoc: Y.Doc; contentId: string }> {
    const space = await storage.createSpace(`${label} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, null);
    const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Weekly Plan', kind: 'table', columns: COLUMNS });
    await storage.writeTableDoc(page.id, fixtureDoc(page.id));
    const ydoc = new Y.Doc();
    await collab.bindState(page.id, ydoc);
    liveDocs.set(page.id, ydoc);
    const entry = await storage.requireEntry(page.id);

    return { space: space.slug, id: page.id, ydoc, contentId: entry.id };
  }

  it('editTableDoc applies the REST (`type`) patch vocabulary', async () => {
    const { space, id } = await makeLiveTable('Api Rest Patch');

    try {
      const after = await collab.editTableDoc(id, [
        { type: 'insertRows', rows: [row('r0000004', 'W9', 'zz', 'New via REST', false, 'TODO')] },
        { type: 'updateRows', rowIds: ['r0000001', 'r0000002'], values: { status: 'DONE' } },
        { type: 'deleteRows', rowIds: ['r0000003'] },
      ]);

      expect(after.rows.map((r) => r.id)).toEqual(['r0000001', 'r0000002', 'r0000004']);
      expect(rowById(after, 'r0000001').values.status).toBe('DONE');
      expect(rowById(after, 'r0000002').values.status).toBe('DONE');
      expect(rowById(after, 'r0000004').values.owner).toBe('zz');
    } finally {
      liveDocs.delete(id);
      await deleteTestSpace(space);
    }
  });

  it('editTableDoc applies the grid (`kind`) patch vocabulary, including positional insert and move', async () => {
    const { space, id } = await makeLiveTable('Api Grid Patch');

    try {
      const after = await collab.editTableDoc(id, [
        { kind: 'rows:create', at: 0, rows: [row('r0000000', 'W7', 'first', 'Inserted at the top', false, 'TODO')] },
        { kind: 'rows:update', rows: [{ id: 'r0000002', values: { owner: 'patched' } }] },
        { kind: 'rows:move', id: 'r0000003', to: 0 },
      ]);

      expect(after.rows.map((r) => r.id)).toEqual(['r0000003', 'r0000000', 'r0000001', 'r0000002']);
      expect(rowById(after, 'r0000002').values.owner).toBe('patched');
      expect(rowById(after, 'r0000003').values.status).toBe('DONE'); // the moved row kept its values
    } finally {
      liveDocs.delete(id);
      await deleteTestSpace(space);
    }
  });

  it('editTableDoc: a whole-collection replace still keeps surviving ids\' CRDT identity', async () => {
    const { space, id, ydoc } = await makeLiveTable('Api Replace');

    try {
      const survivor = collab.tableRoots(ydoc).rows.get(0);
      await collab.editTableDoc(id, {
        type: 'replaceRows',
        rows: [row('r0000001', 'W8', 'sk', 'Ship the thing', false, 'TODO'), row('r000000x', 'W9', 'new', 'Fresh', false, 'TODO')],
      });
      const roots = collab.tableRoots(ydoc);
      expect(roots.rows.toArray().map((m) => m.get('id'))).toEqual(['r0000001', 'r000000x']);
      expect(roots.rows.get(0)).toBe(survivor); // untouched, not deleted-and-recreated
    } finally {
      liveDocs.delete(id);
      await deleteTestSpace(space);
    }
  });

  it('editTableDoc: a column type change folds schema + re-derived values into ONE transaction', async () => {
    const { space, id, ydoc } = await makeLiveTable('Api Column Type');

    try {
      let transactions = 0;
      ydoc.on('afterTransaction', () => transactions++);

      const after = await collab.editTableDoc(id, {
        type: 'updateColumn',
        columnId: 'owner',
        column: { type: 'select', options: [{ value: 'sk', color: 'blue' }, { value: 'va', color: 'green' }] },
        rowValues: { r0000001: 'sk', r0000002: 'va', r0000003: 'sk' },
      });

      expect(transactions).toBe(1);
      expect(after.columns.find((c) => c.id === 'owner')!.type).toBe('select');
      expect(rowById(after, 'r0000002').values.owner).toBe('va');
    } finally {
      liveDocs.delete(id);
      await deleteTestSpace(space);
    }
  });

  it('editTableDoc: an edit whose target was concurrently deleted dissolves instead of erroring', async () => {
    const { space, id } = await makeLiveTable('Api Dissolve');

    try {
      await collab.editTableDoc(id, { type: 'deleteRows', rowIds: ['r0000002'] });
      const after = await collab.editTableDoc(id, { type: 'updateRows', rowIds: ['r0000002'], values: { owner: 'ghost' } });
      expect(after.rows.map((r) => r.id)).toEqual(['r0000001', 'r0000003']);
      expect(JSON.stringify(after)).not.toContain('ghost');
    } finally {
      liveDocs.delete(id);
      await deleteTestSpace(space);
    }
  });

  it('editTableDoc: spec §5 — the last view cannot be deleted through the CRDT either', async () => {
    const { space, id } = await makeLiveTable('Api Last View');

    try {
      const after = await collab.editTableDoc(id, { type: 'deleteView', viewId: 'all' });
      expect(after.views.map((v) => v.id)).toEqual(['all']);
    } finally {
      liveDocs.delete(id);
      await deleteTestSpace(space);
    }
  });

  it('editTableDoc throws when there is no live room, so a caller can never think a write landed', async () => {
    await expect(collab.editTableDoc('01no-such-page', { type: 'deleteRows', rowIds: [] })).rejects.toThrow(/no live collab room/);
  });

  it('isLiveTable / getLiveTable reflect the live structural doc', async () => {
    const { space, id, ydoc } = await makeLiveTable('Api Live Read');

    try {
      expect(collab.isLiveTable(id)).toBe(true);
      expect(collab.getLiveTable(id)).toEqual(fixtureDoc(id));
      ydoc.transact(() => collab.tableRoots(ydoc).rows.get(0).set('owner', 'live'));
      expect(rowById(collab.getLiveTable(id)!, 'r0000001').values.owner).toBe('live');
      expect(collab.isLiveTable('01no-such-page')).toBe(false);
      expect(collab.getLiveTable('01no-such-page')).toBeUndefined();
    } finally {
      liveDocs.delete(id);
      await deleteTestSpace(space);
    }
  });

  it('applyH1Rename rewrites the H1 inside `head`, leaving rows and the prose around it alone', async () => {
    const { space, id, ydoc, contentId } = await makeLiveTable('Api Rename');

    try {
      expect(await collab.applyH1Rename(id, 'Renamed Plan')).toBe(true);

      const head = collab.tableRoots(ydoc).head.toString();
      expect(head).toContain('# Renamed Plan');
      expect(head).toContain('Intro prose.'); // surrounding prose untouched
      expect(collab.getLiveTable(id)!.rows).toHaveLength(3);
      expect((await storage.requireEntry(id)).title).toBe('Renamed Plan'); // index patched immediately

      await collab.persistDoc(id, ydoc);
      await waitForCommittedContent(async () => (await storage.readCommittedBody(contentId)).includes('# Renamed Plan'));
    } finally {
      liveDocs.delete(id);
      await deleteTestSpace(space);
    }
  });
});
