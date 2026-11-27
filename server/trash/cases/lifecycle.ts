import { textPage } from '../../content/fixture.js';
import * as authorization from "../../authorization/store.js";
import { readPageContentRow } from '../../content/pageContent.js';
import { listPageVersions } from '../../content/history.js';
/**
 * Trash round — server/trash/service.ts (+ the deletePage hook in
 * server/storage.ts), tested directly against a real PG test schema and the
 * real filesystem, same pattern as server/access/routes.test.ts (no HTTP
 * harness in this codebase — the exported functions carry the authorization
 * themselves).
 *
 * These tests exercise the REAL data/.trash directory (deletePage's own
 * target), so every space they create carries a unique run prefix and the
 * afterAll sweep removes exactly those stamp directories whose contents
 * belong to this run's spaces — pre-existing trash content on the machine
 * is never touched (repo rule: agents must not disturb the owner's data).
 */
import { expect, it } from "vitest";
import * as path from "node:path";
import * as storage from "../../fixture.js";
import * as authStore from "../../fixture.js";
import { queryOne } from "../../db/pool.js";
import { listTrash, restoreTrashItem, type TrashRow } from "../service.js";
import { RUN, admin, createdSlugs, makeSpace, rowForPage } from './fixture.js';









export function registerLifecycle():void {


  // -----------------------------------------------------------------------
  // deletePage hook + doc restore
  // -----------------------------------------------------------------------

  it('deleting a doc records a trash row (kind/path/title/deleted_by) and moves the file into data/.trash', async () => {
    const sp = await makeSpace('doc-basic');
    const page = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Alpha', kind: 'doc' });
    await storage.deletePage(page.id, admin.id);

    const row = await rowForPage(page.id);
    expect(row).toBeDefined();
    expect(row!.kind).toBe('doc');
    expect(row!.space_slug).toBe(sp.slug);
    expect(row!.orig_path).toBe(page.path);
    expect(row!.title).toBe('Alpha');
    expect(row!.deleted_by).toBe(admin.id);
    expect(row!.children_count).toBe(0);
    expect(row!.payload?.readers).toContain(admin.id);

    // the content row keeps the body with the trash flag and the trash path
    const trashed = await readPageContentRow(page.id);
    expect(trashed?.deleted).toBe(true);
    expect(trashed?.trashPath).toBe(row!.trash_path);
    expect(await storage.getEntry(page.id)).toBeUndefined();

    // and the list surfaces it with the resolved deleter name
    const list = await listTrash(admin, { space: sp.slug });
    const item = list.items.find((i) => i.pageId === page.id);
    expect(item).toBeDefined();
    expect(item!.deletedBy).toEqual({ id: admin.id, name: admin.name });
  });


  it('restores a doc to its original path with a fresh page id, removes the row, and lands a dedicated "docs: restore" commit', async () => {
    const sp = await makeSpace('doc-restore');
    const page = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Beta', kind: 'doc' });
    await storage.deletePage(page.id, admin.id);
    const row = await rowForPage(page.id);
    const res = await restoreTrashItem(admin, row!.id);
    expect(res).toMatchObject({ restoredPath: page.path, space: sp.slug, renamed: false });
    expect(res.pageId).not.toBe(page.id);
    expect(await storage.getEntry(page.id)).toBeUndefined();

    const entry = await storage.getEntry(res.pageId);
    expect(entry?.relPath).toBe(page.path);
    expect(entry?.title).toBe('Beta');
    expect(await rowForPage(page.id)).toBeUndefined();
    expect(await storage.readCommittedBody(res.pageId)).toContain('# Beta');

    // The restore keeps the body and snapshot on the new content row and adds a version.
    const versions = await listPageVersions(res.pageId);
    expect(versions.length).toBeGreaterThan(0);
  });


  // -----------------------------------------------------------------------
  // board + table
  // -----------------------------------------------------------------------

  it('board: delete records kind board; restore keeps the svg body and gives the page a fresh id', async () => {
    const sp = await makeSpace('board');
    const board = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Whiteboard', kind: 'board' });
    await storage.deletePage(board.id, admin.id);

    const row = await rowForPage(board.id);
    expect(row!.kind).toBe('board');

    const res = await restoreTrashItem(admin, row!.id);
    expect(res.renamed).toBe(false);
    const entry = await storage.getEntry(res.pageId);
    expect(entry?.kind).toBe('board');
    expect(entry?.relPath).toBe(board.path);
    const svg = await storage.readBoardSvg(res.pageId);
    expect(svg).toContain(`sotai-id: ${board.id}`);
    expect(res.pageId).not.toBe(board.id);
  });


  it('table: a .table.md restores with its schema intact (id in frontmatter, default view preserved)', async () => {
    const sp = await makeSpace('table');

    const table = await storage.createPage({
      space: sp.slug,
      parentPath: '',
      title: 'Tracker',
      kind: 'table',
      columns: [{ id: 'name', name: 'Name', type: 'text' }],
    });

    await storage.deletePage(table.id, admin.id);

    const row = await rowForPage(table.id);
    expect(row!.kind).toBe('table');

    const res = await restoreTrashItem(admin, row!.id);
    expect(res.restoredPath).toBe(table.path);

    const entry = await storage.getEntry(res.pageId);
    expect(entry?.kind).toBe('table');
    const doc = await storage.readFreshTableDoc(res.pageId);
    expect(doc.meta.id).toBe(table.id); // the body is moved unchanged
    expect(res.pageId).not.toBe(table.id);
    expect(doc.columns.map((c) => c.id)).toEqual(['name']);
    expect(doc.views[0]?.name).toBe('All records');
  });


  // -----------------------------------------------------------------------
  // directory with children
  // -----------------------------------------------------------------------

  it('folder: deleting its node trashes the whole directory and restore creates fresh nodes', async () => {
    const sp = await makeSpace('folder');
    await textPage(sp.slug,'notes/index.md','# Notes\n');
    const child1 = await storage.createPage({ space: sp.slug, parentPath: 'notes', title: 'Child One', kind: 'doc' });
    const child2 = await storage.createPage({ space: sp.slug, parentPath: 'notes', title: 'Child Two', kind: 'doc' });
    const indexEntry = (await storage.listEntries(sp.slug)).find((e) => e.relPath === 'notes/index.md')!;

    const folder = (await authorization.current()).nodes.find(n => !n.deleted && n.space === sp.slug && n.type === 'folder' && n.path === 'notes')!;
    await storage.deletePage(folder.id, admin.id);
    const row = await rowForPage(folder.id);
    expect(row!.kind).toBe('folder');
    expect(row!.orig_path).toBe('notes');
    expect(row!.title).toBe('notes');
    expect(row!.children_count).toBe(3);
    expect(await storage.getEntry(child1.id)).toBeUndefined();

    const res = await restoreTrashItem(admin, row!.id);
    expect(res).toMatchObject({ restoredPath: 'notes', renamed: false });
    expect(res.pageId).not.toBe(folder.id);
    expect((await authorization.node(res.pageId))?.type).toBe('folder');

    const after = await storage.listEntries(sp.slug);
    expect(after.find((e) => e.relPath === 'notes/index.md')?.id).toBeTruthy();
    expect(after.find((e) => e.relPath === 'notes/index.md')?.id).not.toBe(indexEntry.id);
    expect(after.find((e) => e.relPath === child1.path)?.id).toBeTruthy();
    expect(after.find((e) => e.relPath === child1.path)?.id).not.toBe(child1.id);
    expect(after.find((e) => e.relPath === child2.path)?.id).toBeTruthy();
    expect(after.find((e) => e.relPath === child2.path)?.id).not.toBe(child2.id);
  });


  // -----------------------------------------------------------------------
  // whole space (snapshot -> memberships return)
  // -----------------------------------------------------------------------

  it('space: deletion keeps historical readers; restore creates a private space with fresh nodes and current grants', async () => {
    const spaceAdmin = await authStore.createUser({ email: `${RUN}-sadm@t.local`, name: 'Space Admin', isAdmin: false });
    const editor = await authStore.createUser({ email: `${RUN}-sedit@t.local`, name: 'Space Editor', isAdmin: false });
    const sp = await makeSpace('gamma');
    await authStore.setMembership(sp.slug, spaceAdmin.id, 'admin');
    await authStore.setMembership(sp.slug, editor.id, 'editor');
    await storage.createPage({ space: sp.slug, parentPath: '', title: 'Deep Page', kind: 'doc' });
    const root = (await storage.listEntries(sp.slug)).find((e) => e.relPath === 'index.md')!;
    const originalName = (await storage.getSpaceInfo(sp.slug))!.name;

    await storage.deleteSpace(sp.slug, admin.id);
    expect(await storage.spaceExists(sp.slug)).toBe(false);

    const row = await queryOne<TrashRow>('SELECT * FROM trash_items WHERE kind = $1 AND space_slug = $2', ['space', sp.slug]);
    expect(row).toBeDefined();
    expect(row!.page_id).toBe(sp.slug);
    expect(row!.orig_path).toBe('');
    expect(row!.children_count).toBe(2); // the ordinary index page and the content page
    expect(row!.payload?.managers).toContain(spaceAdmin.id);
    expect(row!.payload?.readers).toEqual(expect.arrayContaining([spaceAdmin.id, editor.id]));

    // the deleted space stays visible to its (snapshot) admin, who can restore it themselves
    const visible = await listTrash(spaceAdmin);
    expect(visible.items.some((i) => i.id === row!.id)).toBe(true);

    await authStore.grantCreator(spaceAdmin.id);
    const res = await restoreTrashItem(spaceAdmin, row!.id);
    createdSlugs.add(res.space);
    expect(res).toEqual({ restoredPath: '', pageId: res.space, space: res.space, renamed: true });
    expect(res.space).not.toBe(sp.slug);

    expect(await storage.spaceExists(res.space)).toBe(true);
    expect((await storage.getSpaceInfo(res.space))?.name).toBe(originalName);
    expect(await authStore.getMembershipRole(res.space, spaceAdmin.id)).toBe('admin');
    const entries = await storage.listEntries(res.space);
    expect(entries.some((e) => e.relPath === 'index.md')).toBe(true);
    expect(entries.some((e) => e.title === 'Deep Page')).toBe(true);
    expect(await queryOne('SELECT id FROM trash_items WHERE id = $1', [row!.id])).toBeUndefined();
  });


  it('admin space deletion moves and restores a complete imported repo even without a root index page', async () => {
    const sp = await makeSpace('full-repo');
    await authStore.setMembership(sp.slug, admin.id, 'admin');
    const page = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Only Page', kind: 'doc' });
    await storage.deletePage((await storage.getEntryIdByExactPath(sp.slug,'index.md'))!,admin.id);

    await storage.deleteSpace(sp.slug, admin.id);
    expect(await storage.spaceExists(sp.slug)).toBe(false);
    expect(await storage.listEntries(sp.slug)).toEqual([]);
    const row = await queryOne<TrashRow>('SELECT * FROM trash_items WHERE kind = $1 AND space_slug = $2', ['space', sp.slug]);
    expect(row?.payload?.pages?.map(p=>p.id)).toEqual([page.id]);

    const restored = await restoreTrashItem(admin, row!.id);
    createdSlugs.add(restored.space);
    expect(await storage.spaceExists(restored.space)).toBe(true);
    expect(await storage.getEntry(page.id)).toBeUndefined();
    expect((await storage.listEntries(restored.space)).some(e => e.title === 'Only Page')).toBe(true);
  });


  it('restoring a page whose space is still deleted is refused with a truthful conflict; restoring the space creates a new destination', async () => {
    const sp = await makeSpace('delta');
    const page = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Orphan', kind: 'doc' });
    await storage.deletePage(page.id, admin.id);
    const root = (await storage.listEntries(sp.slug)).find((e) => e.relPath === 'index.md')!;
    await storage.deleteSpace(sp.slug, admin.id);

    const pageRow = await rowForPage(page.id);
    await expect(restoreTrashItem(admin, pageRow!.id)).rejects.toThrow(/no longer exists/);

    const spaceRow = await queryOne<TrashRow>('SELECT * FROM trash_items WHERE kind = $1 AND space_slug = $2', ['space', sp.slug]);
    const restored = await restoreTrashItem(admin, spaceRow!.id);
    createdSlugs.add(restored.space);
    expect(restored.space).not.toBe(sp.slug);
    await expect(restoreTrashItem(admin, pageRow!.id)).rejects.toThrow(/no longer exists/);
  });


  // -----------------------------------------------------------------------
  // path conflict -> -restored suffix, truthful response
  // -----------------------------------------------------------------------

  it('path conflict: never overwrites — restores alongside as -restored / -restored-2 and reports the ACTUAL path', async () => {
    const sp = await makeSpace('conflict');
    const original = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Alpha', kind: 'doc' });
    await storage.deletePage(original.id, admin.id);

    // a NEW page now occupies the original path, and another one squats on '-restored'
    const usurper = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Alpha', kind: 'doc' });
    expect(usurper.path).toBe(original.path);
    const squatter = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Alpha restored', kind: 'doc' });
    expect(squatter.path).toBe('alpha-restored.md');

    const row = await rowForPage(original.id);
    const res = await restoreTrashItem(admin, row!.id);
    expect(res.renamed).toBe(true);
    expect(res.restoredPath).toBe('alpha-restored-2.md');

    // all three coexist; nobody was overwritten
    const entries = await storage.listEntries(sp.slug);
    expect(entries.find((e) => e.id === res.pageId)?.relPath).toBe('alpha-restored-2.md');
    expect(entries.find((e) => e.id === usurper.id)?.relPath).toBe(original.path);
    expect(entries.find((e) => e.id === squatter.id)?.relPath).toBe('alpha-restored.md');
  });
}
