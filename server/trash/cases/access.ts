import { readPageContentRow } from '../../content/pageContent.js';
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
import { query } from "../../db/pool.js";
import { emptyTrash, getTrashSettings, listTrash, purgeTrashItem, restoreTrashItem, setTrashRetention } from "../service.js";
import { RUN, admin, makeSpace, rowForPage } from './fixture.js';






export function registerAccess():void {


  // -----------------------------------------------------------------------
  // permissions
  // -----------------------------------------------------------------------

  it('permissions: a space admin sees only their space; a foreign item is invisible and cannot be restored/purged; a plain user sees nothing', async () => {
    const spaceAdminA = await authStore.createUser({ email: `${RUN}-adm-a@t.local`, name: 'Admin A', isAdmin: false });
    const outsider = await authStore.createUser({ email: `${RUN}-outsider@t.local`, name: 'Outsider', isAdmin: false });
    const spA = await makeSpace('perm-a');
    const spB = await makeSpace('perm-b');
    await authStore.setMembership(spA.slug, spaceAdminA.id, 'admin');

    const pageA = await storage.createPage({ space: spA.slug, parentPath: '', title: 'Mine', kind: 'doc' });
    const pageB = await storage.createPage({ space: spB.slug, parentPath: '', title: 'Foreign', kind: 'doc' });
    await storage.deletePage(pageA.id, spaceAdminA.id);
    await storage.deletePage(pageB.id, admin.id);

    const forA = await listTrash(spaceAdminA);
    expect(forA.items.some((i) => i.pageId === pageA.id)).toBe(true);
    expect(forA.items.some((i) => i.pageId === pageB.id)).toBe(false);

    const rowB = await rowForPage(pageB.id);
    await expect(restoreTrashItem(spaceAdminA, rowB!.id)).rejects.toThrow(/not found/);
    await expect(purgeTrashItem(spaceAdminA, rowB!.id)).rejects.toThrow(/not found/);
    await expect(purgeTrashItem(outsider, rowB!.id)).rejects.toThrow(/not found/);
    expect((await listTrash(outsider)).items).toEqual([]);

    // the instance admin sees both — the deliberate administration-not-content exception
    const forInstance = await listTrash(admin);
    expect(forInstance.items.some((i) => i.pageId === pageA.id)).toBe(true);
    expect(forInstance.items.some((i) => i.pageId === pageB.id)).toBe(true);
  });


  // -----------------------------------------------------------------------
  // filters
  // -----------------------------------------------------------------------

  it('filters: space, kind and date range narrow the list', async () => {
    const sp = await makeSpace('filters');
    const doc = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Doc F', kind: 'doc' });
    const board = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Board F', kind: 'board' });
    await storage.deletePage(doc.id, admin.id);
    await storage.deletePage(board.id, admin.id);

    const onlyBoards = await listTrash(admin, { space: sp.slug, kind: 'board' });
    expect(onlyBoards.items.map((i) => i.pageId)).toEqual([board.id]);

    const today = new Date().toISOString().slice(0, 10);
    const todays = await listTrash(admin, { space: sp.slug, from: today, to: today });
    expect(todays.items).toHaveLength(2);
    const none = await listTrash(admin, { space: sp.slug, to: '2000-01-01' });
    expect(none.items).toEqual([]);
  });


  it('pagination: limit/offset slice the filtered set and total/spaces cover the whole (unpaged) result', async () => {
    const sp = await makeSpace('paging');
    const pages = [];

    for (let i = 0; i < 5; i++) pages.push(await storage.createPage({ space: sp.slug, parentPath: '', title: `P${i}`, kind: 'doc' }));

    for (const p of pages) await storage.deletePage(p.id, admin.id);

    const page1 = await listTrash(admin, { space: sp.slug, limit: 2, offset: 0 });
    expect(page1.items).toHaveLength(2);
    expect(page1.total).toBe(5);
    expect(page1.spaces).toContain(sp.slug);

    const page2 = await listTrash(admin, { space: sp.slug, limit: 2, offset: 2 });
    expect(page2.items).toHaveLength(2);
    expect(page2.total).toBe(5);
    expect(page1.items.map((i) => i.id)).not.toEqual(page2.items.map((i) => i.id));

    // invalid/out-of-range values fall back to the defaults (limit 100, offset 0)
    const defaulted = await listTrash(admin, { space: sp.slug, limit: -1, offset: -5 });
    expect(defaulted.items).toHaveLength(5);
    expect(defaulted.total).toBe(5);
  });


  // -----------------------------------------------------------------------
  // permanent delete + empty the trash
  // -----------------------------------------------------------------------

  it('permanent delete removes the files and the row for good', async () => {
    const sp = await makeSpace('purge');
    const page = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Doomed', kind: 'doc' });
    await storage.deletePage(page.id, admin.id);
    const row = await rowForPage(page.id);
    expect(await readPageContentRow(page.id)).toBeDefined();
    await purgeTrashItem(admin, row!.id);
    expect(await readPageContentRow(page.id)).toBeUndefined();
    expect(await rowForPage(page.id)).toBeUndefined();
  });


  it('empty the trash: empties everything visible in the given space', async () => {
    const sp = await makeSpace('empty');
    const p1 = await storage.createPage({ space: sp.slug, parentPath: '', title: 'One', kind: 'doc' });
    const p2 = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Two', kind: 'doc' });
    await storage.deletePage(p1.id, admin.id);
    await storage.deletePage(p2.id, admin.id);

    const res = await emptyTrash(admin, sp.slug);
    expect(res.removed).toBe(2);
    expect((await listTrash(admin, { space: sp.slug })).items).toEqual([]);
  });


  // -----------------------------------------------------------------------
  // retention (kept last: it flips the schema-wide setting)
  // -----------------------------------------------------------------------

  it('retention: null by default (no auto-purge); instance-admin only; once set, opening the list lazily purges expired items', async () => {
    const nonAdmin = await authStore.createUser({ email: `${RUN}-ret-na@t.local`, name: 'NA', isAdmin: false });
    await expect(setTrashRetention(nonAdmin, 7)).rejects.toThrow(/instance admin/);
    expect(await getTrashSettings()).toEqual({ retentionDays: null });

    const sp = await makeSpace('retention');
    const fresh = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Fresh', kind: 'doc' });
    const old = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Old', kind: 'doc' });
    await storage.deletePage(fresh.id, admin.id);
    await storage.deletePage(old.id, admin.id);
    const oldRow = await rowForPage(old.id);
    await query(`UPDATE trash_items SET deleted_at = now() - interval '30 days' WHERE id = $1`, [oldRow!.id]);

    // no retention set -> nothing purged
    expect((await listTrash(admin, { space: sp.slug })).items).toHaveLength(2);

    expect(await setTrashRetention(admin, 7)).toEqual({ retentionDays: 7 });
    const after = await listTrash(admin, { space: sp.slug });
    expect(after.items.map((i) => i.pageId)).toEqual([fresh.id]);
    expect(await rowForPage(old.id)).toBeUndefined();
    expect(await readPageContentRow(old.id)).toBeUndefined();

    await setTrashRetention(admin, null);
  });
}
