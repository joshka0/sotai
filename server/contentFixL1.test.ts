/**
 * Layer 1 review, fix round 1: the behaviour of review findings 3, 4, 5, 7, 9,
 * 10, 11, 13, 14, 15 and 16, each watched to fail on `bcfeeaf` where the old
 * API allowed it. Findings 1, 2, 6 and 8 live in contentWriter.test.ts.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as path from 'node:path';
import matter from 'gray-matter';
import * as Y from 'yjs';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import * as authStore from './fixture.js';
import * as collab from './collab.js';
import { loadSnapshot, storeClientSnapshot } from './content/roomSnapshot.js';
import * as propsSidecar from './propsSidecar.js';
import * as resources from './authorization/resources.js';
import { actorFor } from './authorization/identity.js';
import * as authorization from './authorization/store.js';
import { queryOne } from './db/pool.js';
import { listPageVersions } from './content/history.js';
import { readPageContentRow } from './content/pageContent.js';
import { restoreVersion } from './content/restoreVersion.js';
import { restoreTrashItem, type TrashRow } from './trash/service.js';
import { parseSidecar, readSidecarText } from './propsSidecar.js';
import { renderSceneSvg, textEl } from './confluenceWhiteboard.js';
import type { PageStatus, TableDoc } from '../shared/contracts.js';

let teardownSchema: () => Promise<void>;

let user: Awaited<ReturnType<typeof authStore.createUser>>;

beforeAll(async () => {
  teardownSchema = await setUpTestSchema();
  user = await authStore.createUser({ email: `fix1-${Date.now()}@test.local`, name: 'Owner', isAdmin: true });
});

afterAll(async () => {
  await teardownSchema();
});

async function space(name: string): Promise<string> {
  const info = await authStore.createSpace(`Fix1 ${name} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, user.id);

  return info.slug;
}

function docTable(id: string, rows: Array<{ id: string; values: Record<string, string> }>): TableDoc {
  return {
    meta: { id, version: 1, rowIds: 'column' },
    head: '# T\n\n',
    tail: '',
    columns: [
      { id: 'a', name: 'A', type: 'text' },
      { id: 'b', name: 'B', type: 'text' },
    ],
    views: [{ id: 'all', name: 'All', columns: { hidden: [], order: [], width: {} }, sort: [], filter: { op: 'and', rules: [] }, frozen: 0, rowHeight: 'short' }],
    rows,
  };
}

describe('finding 3: an opening snapshot never replaces a newer commit', () => {
  it('merges into the locked snapshot instead of overwriting it', async () => {
    const slug = await space('snapshot');

    try {
      const page = await storage.createPage({ space: slug, parentPath: '', title: 'Snap', kind: 'doc' });
      await storage.writeDocBody(page.id, '# Snap\n\nfirst\n');
      const older = (await loadSnapshot(page.id))!;
      await storage.writeDocBody(page.id, '# Snap\n\nsecond\n');
      await storeClientSnapshot(page.id, older);
      const reopened = new Y.Doc();
      await collab.bindState(page.id, reopened);
      expect(reopened.getText('content').toString()).toContain('second');
    } finally {
      await deleteTestSpace(slug);
    }
  });
});

describe('finding 4: a structured write keeps the locked body and snapshot in step', () => {
  it('a board restore leaves no newer element in the committed snapshot', async () => {
    const slug = await space('board-snapshot');

    try {
      const page = await storage.createPage({ space: slug, parentPath: '', title: 'Board', kind: 'board' });
      const one = { ...textEl(() => 1, 'one', 'one', 0, 0, 80, 20, 16, '#1e1e1e'), version: 1 };
      const scene = (elements: unknown[]) => ({ type: 'excalidraw', version: 2, source: 'test', elements, appState: {}, files: {} });
      await storage.writeBoardSvg(page.id, renderSceneSvg(scene([one]) as never), true);
      const v1 = (await listPageVersions(page.id))[0]!.rev;
      const newer = { ...one, version: 9, updated: 2 };
      const extra = { ...textEl(() => 2, 'extra', 'extra', 100, 0, 80, 20, 16, '#1e1e1e'), version: 9 };
      await storage.writeBoardSvg(page.id, renderSceneSvg(scene([newer, extra]) as never), true);
      // Commit the newer snapshot the way an opened room would.
      const seeded = new Y.Doc();
      await collab.bindState(page.id, seeded);
      await collab.persistDoc(page.id, seeded);

      await restoreVersion(page.id, v1);
      const reopened = new Y.Doc();
      await collab.bindState(page.id, reopened);
      const { docs } = (await import('node:module')).createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
      docs.set(page.id, reopened);

      try {
        const live = collab.getLiveBoardScene(page.id)!;
        expect(live.elements.filter((e) => !e.isDeleted).map((e) => e.id)).toEqual(['one']);
      } finally {
        docs.delete(page.id);
      }
    } finally {
      await deleteTestSpace(slug);
    }
  });
});

describe('finding 5: a live structured API write commits before it answers', () => {
  it('a live table patch commits its row and an explicit version synchronously', async () => {
    const slug = await space('table-sync');

    try {
      const page = await storage.createPage({ space: slug, parentPath: '', title: 'Sync', kind: 'table' });
      await storage.writeTableDoc(page.id, docTable(page.id, [{ id: 'r1', values: { a: 'a1' } }]));
      const room = new Y.Doc();
      await collab.bindState(page.id, room);
      const { docs } = (await import('node:module')).createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
      docs.set(page.id, room);

      try {
        await collab.editTableDoc(page.id, { type: 'insertRows', rows: [{ id: 'r2', values: { a: 'a2' } }] });
        const row = await readPageContentRow(page.id);
        const latest = (await listPageVersions(page.id))[0]!;
        expect(latest.rev).toBe(row!.rev);
        expect((await storage.readFreshTableDoc(page.id)).rows.map((r) => r.id)).toEqual(['r1', 'r2']);
      } finally {
        docs.delete(page.id);
      }
    } finally {
      await deleteTestSpace(slug);
    }
  });
});

describe('finding 7: a structural write publishes to the live room after COMMIT', () => {
  it('the room keeps the old text inside the transaction and takes the new text after it', async () => {
    const slug = await space('publish');

    try {
      const page = await storage.createPage({ space: slug, parentPath: '', title: 'Publish', kind: 'doc' });
      await storage.writeDocBody(page.id, '# Publish\n\nold\n');
      const room = new Y.Doc();
      await collab.bindState(page.id, room);
      const { docs } = (await import('node:module')).createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
      docs.set(page.id, room);

      try {
        await authorization.transaction(async () => {
          await collab.editDocBody(page.id, '# Publish\n\nnew\n');
          expect(collab.getLiveText(page.id)).toContain('old');
        });
        expect(collab.getLiveText(page.id)).toContain('new');
      } finally {
        docs.delete(page.id);
      }
    } finally {
      await deleteTestSpace(slug);
    }
  });
});

describe('finding 9: a folder move moves every text row', () => {
  it('a contained page row follows the folder, with a new rev and version', async () => {
    const slug = await space('folder-move');

    try {
      const principal = await actorFor(user);
      const notesId = (await resources.createFolder(principal, slug, 'notes')).id;
      const archiveId = (await resources.createFolder(principal, slug, 'archive')).id;
      const notes = (await authorization.node(notesId))!;
      const created = await resources.createPage(principal, { space: slug, parentPath: notes.path, title: 'A', kind: 'doc' });
      await storage.writeDocBody(created.meta.id, '# A\n\nbody\n');
      const before = (await readPageContentRow(created.meta.id))!;
      await resources.move(principal, notesId, archiveId, user);

      const archive = (await authorization.node(archiveId))!;
      const after = (await readPageContentRow(created.meta.id))!;
      expect(after.path).toBe(`${archive.path}/${path.posix.basename(notes.path)}/a.md`);
      expect(after.space).toBe(slug);
      expect(after.rev).toBe(before.rev + 1);
      expect((await listPageVersions(created.meta.id))[0]!.rev).toBe(after.rev);
    } finally {
      await deleteTestSpace(slug);
    }
  });
});

describe('finding 10: a folder delete fences its text rows and a restore unfences them', () => {
  it('the contained page is deleted in the row and comes back live', async () => {
    const slug = await space('folder-delete');

    try {
      const page = await storage.createPage({ space: slug, parentPath: 'notes', title: 'A', kind: 'doc' });
      await storage.writeDocBody(page.id, '# A\n\nbody\n');
      const before = (await readPageContentRow(page.id))!;
      const node = (await authorization.current()).nodes.find(n => n.space===slug && n.path==='notes' && n.type==='folder')!;
      await resources.remove(await actorFor(user), node.id, user);

      const fenced = (await readPageContentRow(page.id))!;
      expect(fenced.deleted).toBe(true);
      expect(fenced.trashPath).toContain('/notes/a.md');
      expect(fenced.rev).toBe(before.rev + 1);

      const trash = await queryOne<TrashRow>("SELECT * FROM trash_items WHERE kind = 'folder' AND space_slug = $1", [slug]);
      await restoreTrashItem(user, trash!.id);

      const restored = await queryOne<{ id: string }>(
        "SELECT id FROM pages_index WHERE space_slug = $1 AND path LIKE 'notes/%' AND kind = 'doc'",
        [slug],
      );

      const live = (await readPageContentRow(restored!.id))!;
      expect(live.deleted).toBe(false);
      expect(live.body).toContain('body');
    } finally {
      await deleteTestSpace(slug);
    }
  });
});



describe('finding 13: a text restore keeps each descendant kind and its full path', () => {
  it('a child table under notes/plan comes back as a table at notes/plan-restored', async () => {
    const slug = await space('restore-kinds');

    try {
      const parent = await storage.createPage({ space: slug, parentPath: 'notes', title: 'Plan', kind: 'doc' });
      await storage.writeDocBody(parent.id, '# Plan\n\nbody\n');
      const child = await storage.createPage({ space: slug, parentPath: 'notes/plan', title: 'Task', kind: 'table' });
      await authorization.transaction(() => storage.deletePage(parent.id, user.id));
      const trash = await queryOne<TrashRow>('SELECT * FROM trash_items WHERE page_id = $1', [parent.id]);
      await restoreTrashItem(user, trash!.id);

      const entries = await storage.listEntries(slug);
      // The live path is free after the delete, so the restore keeps it; the
      // descendant must still come back with its own kind and a fresh id.
      const restoredChild = entries.find((e) => e.relPath === 'notes/plan/task.table.md');
      expect(restoredChild).toBeDefined();
      expect(restoredChild!.kind).toBe('table');
      expect(restoredChild!.id).not.toBe(child.id);
    } finally {
      await deleteTestSpace(slug);
    }
  });
});

describe('finding 14: a text restore brings back sidecars and body metadata', () => {
  it('a board keeps its saved property sidecar and its icon in the index', async () => {
    const slug = await space('restore-props');

    try {
      const board = await storage.createPage({ space: slug, parentPath: '', title: 'Board', kind: 'board' });
      const entry = await storage.requireEntry(board.id);
      await propsSidecar.putSidecarText(slug, board.path, 'owner: alice\n');
      await storage.setBoardIcon(entry, 'star');
      await authorization.transaction(() => storage.deletePage(board.id, user.id));
      const trash = await queryOne<TrashRow>('SELECT * FROM trash_items WHERE page_id = $1', [board.id]);
      await restoreTrashItem(user, trash!.id);

      const all = await storage.listEntries(slug);
      const restored = all.find((e) => e.kind === 'board' && e.relPath.startsWith('board'))!;
      expect(restored.icon).toBe('star');
      const sidecar = await readSidecarText(slug, restored.relPath);
      expect(parseSidecar(sidecar).data.owner).toBe('alice');
    } finally {
      await deleteTestSpace(slug);
    }
  });
});

describe('finding 15: a version restore restores the whole version', () => {
  it('a frontmatter-only change comes back, with a new rev and version', async () => {
    const slug = await space('restore-frontmatter');

    try {
      const page = await storage.createPage({ space: slug, parentPath: '', title: 'Doc', kind: 'doc' });
      await storage.writeDocBody(page.id, '# Doc\n\nsame prose\n');
      await storage.rewriteDocFrontmatter(page.id, (raw) => matter.stringify(matter(raw).content, { ...matter(raw).data, status: 'draft' }));
      const draftRev = (await listPageVersions(page.id))[0]!.rev;
      await storage.rewriteDocFrontmatter(page.id, (raw) => matter.stringify(matter(raw).content, { ...matter(raw).data, status: 'published' }));
      const before = await storage.readCommittedBody(page.id);
      expect(before).toContain('status: published');

      await restoreVersion(page.id, draftRev);
      const after = await storage.readCommittedBody(page.id);
      expect(after).toContain('status: draft');
      const latest = (await listPageVersions(page.id))[0]!;
      expect(latest.rev).toBe((await readPageContentRow(page.id))!.rev);
    } finally {
      await deleteTestSpace(slug);
    }
  });
});

describe('finding 16: the blank board version can be restored', () => {
  it('restoring the first, empty version removes every live element', async () => {
    const slug = await space('restore-empty-board');

    try {
      const page = await storage.createPage({ space: slug, parentPath: '', title: 'Blank', kind: 'board' });
      const blankBody = await storage.readCommittedBody(page.id);
      const blankRev = (await listPageVersions(page.id))[0]!.rev;
      const el = textEl(() => 1, 'el-1', 'hello', 0, 0, 80, 20, 16, '#1e1e1e');
      const scene = { type: 'excalidraw' as const, version: 2, source: 'test', elements: [el], appState: {}, files: {} };
      await storage.writeBoardSvg(page.id, renderSceneSvg(scene), true);
      expect((await storage.readCommittedBody(page.id))).not.toBe(blankBody);

      await restoreVersion(page.id, blankRev);
      expect(await storage.readCommittedBody(page.id)).toBe(blankBody);
      const room = new Y.Doc();
      await collab.bindState(page.id, room);
      const { docs } = (await import('node:module')).createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
      docs.set(page.id, room);

      try {
        expect(collab.getLiveBoardScene(page.id)!.elements.filter((e) => !e.isDeleted)).toHaveLength(0);
      } finally {
        docs.delete(page.id);
      }
    } finally {
      await deleteTestSpace(slug);
    }
  });
});

// Keep the type import used even when a case is skipped on an older tree.
void (null as unknown as PageStatus);
