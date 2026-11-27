/**
 * F4 and F15: whole-version restores and a payload-free board write.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import * as collab from './collab.js';
import { loadSnapshot } from './content/roomSnapshot.js';
import { listPageVersions } from './content/history.js';
import { readPageContentRow } from './content/pageContent.js';
import { restoreVersion } from './content/restoreVersion.js';
import { renderSceneSvg, textEl } from './confluenceWhiteboard.js';

let teardownSchema: () => Promise<void>;

beforeAll(async () => {
  teardownSchema = await setUpTestSchema();
});

afterAll(async () => {
  await teardownSchema();
});

async function space(name: string): Promise<string> {
  const info = await storage.createSpace(`Fix2 ${name} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, null);

  return info.slug;
}

describe('F4: a payload-free board write resets the snapshot', () => {
  it('a blank force write leaves no live element in the committed snapshot', async () => {
    const slug = await space('board-blank-force');

    try {
      const page = await storage.createPage({ space: slug, parentPath: '', title: 'Force', kind: 'board' });
      const el = textEl(() => 1, 'el-1', 'hello', 0, 0, 80, 20, 16, '#1e1e1e');
      await storage.writeBoardSvg(page.id, renderSceneSvg({ type: 'excalidraw', version: 2, source: 'test', elements: [el], appState: {}, files: {} }), true);
      await storage.writeBoardSvg(page.id, '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>\n', true);
      const reopened = new Y.Doc();
      await collab.bindState(page.id, reopened);
      expect(collab.boardSceneFromYDoc(reopened).elements.filter((e) => !e.isDeleted)).toHaveLength(0);
      const committed = new Y.Doc();
      Y.applyUpdate(committed, (await loadSnapshot(page.id))!);
      expect(collab.boardSceneFromYDoc(committed).elements.filter((e) => !e.isDeleted)).toHaveLength(0);
    } finally {
      await deleteTestSpace(slug);
    }
  });
});

describe('F15: whole-version restores', () => {
  it('a base restore of the current version still makes a rev and a version', async () => {
    const slug = await space('base-same-version');

    try {
      const page = await storage.createPage({ space: slug, parentPath: '', title: 'Base', kind: 'base' });
      const current = (await storage.readBaseRaw(page.id)).text;
      const latest = (await listPageVersions(page.id))[0]!;
      const before = (await readPageContentRow(page.id))!;
      await restoreVersion(page.id, latest.rev);
      const after = (await readPageContentRow(page.id))!;
      expect(after.rev).toBe(before.rev + 1);
      expect(after.body).toBe(current);
      expect((await listPageVersions(page.id))[0]!.rev).toBe(after.rev);
    } finally {
      await deleteTestSpace(slug);
    }
  });

  it('a table restore brings back the historical own properties, icon and order', async () => {
    const slug = await space('table-whole-version');

    try {
      const page = await storage.createPage({ space: slug, parentPath: '', title: 'T', kind: 'table' });

      const addTag = (raw: string, tag: string): string => {
        if (/\ntags:\n(?:  - .*\n)+/.test(raw)) return raw.replace(/\ntags:\n(?:  - .*\n)+/, `\ntags:\n  - ${tag}\n`);
        const end = raw.indexOf('\n---\n');

        return `${raw.slice(0, end)}\ntags:\n  - ${tag}\n${raw.slice(end)}`;
      };

      await storage.writeTableDoc(page.id, {
        meta: { id: page.id, version: 1, rowIds: 'column' },
        head: '# T\n\n', tail: '',
        columns: [{ id: 'a', name: 'A', type: 'text' }],
        views: [{ id: 'all', name: 'All', columns: { hidden: [], order: [], width: {} }, sort: [], filter: { op: 'and', rules: [] }, frozen: 0, rowHeight: 'short' }],
        rows: [{ id: 'r1', values: { a: 'a1' } }],
      });
      await storage.rewriteTableFormFrontmatter(page.id, (raw) => addTag(raw, 'old'));
      await storage.setTableOrder(await storage.requireEntry(page.id), 5);
      await storage.setTableIcon(await storage.requireEntry(page.id), 'oldicon');
      const oldRev = (await listPageVersions(page.id))[0]!.rev;
      const oldBody = (await readPageContentRow(page.id))!.body;

      await storage.rewriteTableFormFrontmatter(page.id, (raw) => addTag(raw, 'new'));
      await storage.setTableOrder(await storage.requireEntry(page.id), 9);
      await storage.setTableIcon(await storage.requireEntry(page.id), 'newicon');

      await restoreVersion(page.id, oldRev);
      const row = (await readPageContentRow(page.id))!;
      expect(row.body).toBe(oldBody);
      const entry = await storage.requireEntry(page.id);
      expect(entry.explicitOrder).toBe(5);
      expect(entry.icon).toBe('oldicon');
    } finally {
      await deleteTestSpace(slug);
    }
  });

  it('a base restore keeps the icon and order that no version body holds (N5)', async () => {
    const slug = await space('base-metadata-version');

    try {
      const page = await storage.createPage({ space: slug, parentPath: '', title: 'Base', kind: 'base' });
      await storage.setBinaryPageIcon(await storage.requireEntry(page.id), 'star');
      await storage.setBinaryPageOrder(await storage.requireEntry(page.id), 5);
      const latest = (await listPageVersions(page.id))[0]!;

      await restoreVersion(page.id, latest.rev);
      const entry = await storage.requireEntry(page.id);
      expect(entry.icon).toBe('star');
      expect(entry.explicitOrder).toBe(5);
    } finally {
      await deleteTestSpace(slug);
    }
  });

  it('a table restore keeps the historical rowIds mode in the snapshot and through a flush (F15)', async () => {
    const slug = await space('table-rowids-version');

    try {
      const page = await storage.createPage({ space: slug, parentPath: '', title: 'T', kind: 'table' });
      const views = [{ id: 'all', name: 'All', columns: { hidden: [], order: [], width: {} }, sort: [], filter: { op: 'and' as const, rules: [] }, frozen: 0, rowHeight: 'short' as const }];
      await storage.writeTableDoc(page.id, {
        meta: { id: page.id, version: 1, rowIds: 'none' },
        head: '# T\n\n', tail: '',
        columns: [{ id: 'a', name: 'A', type: 'text' }],
        views,
        rows: [{ id: 'r1', values: { a: 'a1' } }],
      });
      const noneRev = (await listPageVersions(page.id))[0]!.rev;
      await storage.writeTableDoc(page.id, {
        meta: { id: page.id, version: 1, rowIds: 'column' },
        head: '# T\n\n', tail: '',
        columns: [{ id: 'a', name: 'A', type: 'text' }],
        views,
        rows: [{ id: 'r1', values: { a: 'a1' } }],
      });

      const room = new Y.Doc();
      await collab.bindState(page.id, room);
      const { docs } = (await import('node:module')).createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
      docs.set(page.id, room);

      try {
        await restoreVersion(page.id, noneRev);
        expect(collab.tableDocFromYDoc(room).meta.rowIds).toBe('none');
        const snapshot = new Y.Doc();
        Y.applyUpdate(snapshot, (await loadSnapshot(page.id))!);
        expect(collab.tableDocFromYDoc(snapshot).meta.rowIds).toBe('none');

        // A later ordinary flush serializes the restored mode, not the newer one.
        await collab.persistDoc(page.id, room);
        expect((await storage.readFreshTableDoc(page.id)).meta.rowIds).toBe('none');
        expect((await readPageContentRow(page.id))!.body).toContain('rowIds: none');
      } finally {
        docs.delete(page.id);
      }
    } finally {
      await deleteTestSpace(slug);
    }
  });

  it('a board restore brings back the historical title and icon', async () => {
    const slug = await space('board-metadata-version');

    try {
      const page = await storage.createPage({ space: slug, parentPath: '', title: 'Board', kind: 'board' });
      await storage.setBoardTitle(page.id, 'Old title');
      await storage.setBoardIcon(await storage.requireEntry(page.id), 'oldicon');
      const oldRev = (await listPageVersions(page.id))[0]!.rev;
      await storage.setBoardTitle(page.id, 'New title');
      await storage.setBoardIcon(await storage.requireEntry(page.id), 'newicon');

      await restoreVersion(page.id, oldRev);
      const entry = await storage.requireEntry(page.id);
      expect(entry.title).toBe('Old title');
      expect(entry.icon).toBe('oldicon');
    } finally {
      await deleteTestSpace(slug);
    }
  });
});

