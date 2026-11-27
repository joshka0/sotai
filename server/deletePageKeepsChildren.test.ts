import { textPage, folder } from './content/fixture.js';
/**
 * Bugfix (mirrors moveRenameKeepsChildren.test.ts / commit 33cb9c3, which
 * fixed the same class of bug in movePage/renamePageSlug): `deletePage`
 * started with `entry.isIndex ? path.dirname(entry.absPath) : entry.absPath`
 * — for a shape-(2) page (a leaf `X.md` plus a same-named sibling children
 * directory `X/`, see storage.ts getSubtree's own doc comment) that moves
 * ONLY the leaf file to data/.trash and leaves `X/` sitting in the space.
 * Every child is orphaned: the parent page is gone, the children's files
 * remain, and the trash record's `childrenCount` was hardcoded to 0 — a lie
 * about what the user is about to lose.
 *
 * Real fs + real PG, same style as moveRenameKeepsChildren.test.ts and
 * server/trash/service.test.ts.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import { readPageContentRow } from './content/pageContent.js';
import { listPageVersions } from './content/history.js';
import * as authStore from './fixture.js';
import { query, queryOne } from './db/pool.js';
import type { User } from '../shared/contracts.js';
import { restoreTrashItem } from './trash/service.js';
import * as authorization from './authorization/store.js';
import type { TrashRow } from './trash/service.js';

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();

  return { ...actual, rename: vi.fn(actual.rename) };
});

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);

    return true;
  } catch {
    return false;
  }
}

async function rowForPage(pageId: string): Promise<TrashRow | undefined> {
  return queryOne<TrashRow>('SELECT * FROM trash_items WHERE page_id = $1', [pageId]);
}

describe('deletePage keeps a shape-(2) page\'s children attached (trash + restore)', () => {
  let teardownSchema: () => Promise<void>;
  let admin: User;
  const createdSlugs = new Set<string>();

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    admin = await authStore.createUser({ email: `dpkc-${Date.now()}@t.local`, name: 'Admin', isAdmin: true });
  });
  afterAll(async () => {
    for (const slug of createdSlugs) await deleteTestSpace(slug).catch(() => {});
    await teardownSchema();
  });

  async function makeSpace(name: string) {
    const info = await storage.createSpace(`DPKC ${name} ${Date.now()}`, admin.id);
    createdSlugs.add(info.slug);

    return info;
  }

  it('deleting a shape-(2) page also removes its children from the space, with a real childrenCount', async () => {
    const sp = await makeSpace('remove');
    const spaceSlug = sp.slug;

    try {
      const parent = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Plan', kind: 'doc' });
      expect(parent.path).toBe('plan.md');

      // Shape (2): `plan.md` + `plan/` with a child and a nested grandchild.
      await folder(spaceSlug,path.posix.join('plan', 'sub'));
      await textPage(spaceSlug,path.posix.join('plan', 'child.md'),'# Child\n');
      await textPage(spaceSlug,path.posix.join('plan', 'sub', 'grandchild.md'),'# Grandchild\n');
      await storage.admitIndexedPages(sp.slug);

      const before = await storage.listEntries(sp.slug);
      const childBefore = before.find((e) => e.relPath === 'plan/child.md')!;
      const grandchildBefore = before.find((e) => e.relPath === 'plan/sub/grandchild.md')!;
      expect(childBefore).toBeDefined();
      expect(grandchildBefore).toBeDefined();

      await storage.deletePage(parent.id, admin.id);

      expect(await storage.getEntry(childBefore.id)).toBeUndefined();
      expect(await storage.getEntry(grandchildBefore.id)).toBeUndefined();

      const row = await rowForPage(parent.id);
      expect(row).toBeDefined();
      expect(row!.kind).toBe('doc');
      expect(row!.orig_path).toBe('plan.md');
      // Real descendant count, not the old hardcoded 0.
      expect(row!.children_count).toBe(2);
    } finally {
      await deleteTestSpace(sp.slug);
      createdSlugs.delete(sp.slug);
    }
  });

  it('restoring that deletion brings the page AND its children back at their original paths, with fresh ids', async () => {
    const sp = await makeSpace('restore');
    const spaceSlug = sp.slug;

    try {
      const parent = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Plan', kind: 'doc' });
      await folder(spaceSlug,path.posix.join('plan', 'sub'));
      await textPage(spaceSlug,path.posix.join('plan', 'child.md'),'# Child\n');
      await textPage(spaceSlug,path.posix.join('plan', 'sub', 'grandchild.md'),'# Grandchild\n');
      await storage.admitIndexedPages(sp.slug);

      const before = await storage.listEntries(sp.slug);
      const childBefore = before.find((e) => e.relPath === 'plan/child.md')!;
      const grandchildBefore = before.find((e) => e.relPath === 'plan/sub/grandchild.md')!;

      await storage.deletePage(parent.id, admin.id);
      const row = await rowForPage(parent.id);
      expect(row).toBeDefined();

      const res = await restoreTrashItem(admin, row!.id);
      expect(res).toMatchObject({ restoredPath: 'plan.md', renamed: false });
      expect(res.pageId).not.toBe(parent.id);

      const after = await storage.listEntries(sp.slug);
      expect(after.find((e) => e.relPath === 'plan.md')?.id).toBeDefined();
      expect(after.some((e) => e.id === parent.id)).toBe(false);
      const childAfter = after.find((e) => e.relPath === 'plan/child.md');
      expect(childAfter?.id).toBeDefined();
      expect(after.some((e) => e.id === childBefore.id)).toBe(false);
      const grandchildAfter = after.find((e) => e.relPath === 'plan/sub/grandchild.md');
      expect(grandchildAfter?.id).toBeDefined();
      expect(after.some((e) => e.id === grandchildBefore.id)).toBe(false);

      // The restored descendants are live rows with their own version (finding 22).
      for (const id of [res.pageId, childAfter!.id, grandchildAfter!.id]) {
        const row = (await readPageContentRow(id))!;
        expect(row.deleted).toBe(false);
        expect((await listPageVersions(id))[0]!.rev).toBe(row.rev);
      }

      // The trash row is gone once restored.
      expect(await rowForPage(parent.id)).toBeUndefined();
    } finally {
      await deleteTestSpace(sp.slug);
      createdSlugs.delete(sp.slug);
    }
  });

  it('a shape-(2) delete flags the parent and its children together, in one transaction', async () => {
    const sp = await makeSpace('rollback');
    const spaceSlug = sp.slug;

    try {
      const parent = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Plan', kind: 'doc' });
      await folder(spaceSlug,path.posix.join('plan'));
      await textPage(spaceSlug,path.posix.join('plan', 'child.md'),'# Child\n');
      await storage.admitIndexedPages(sp.slug);
      const childBefore = (await storage.listEntries(sp.slug)).find((e) => e.relPath === 'plan/child.md')!;

      await storage.deletePage(parent.id, admin.id);

      // No half state: the parent, the child and the trash record agree.
      expect(await storage.getEntry(parent.id)).toBeUndefined();
      expect(await storage.getEntry(childBefore.id)).toBeUndefined();
      expect((await rowForPage(parent.id))!.children_count).toBe(1);
    } finally {
      await deleteTestSpace(sp.slug);
      createdSlugs.delete(sp.slug);
    }
  });

  it('a failure after the delete starts rolls the parent and child rows back together', async () => {
    const sp = await makeSpace('rollback-throw');
    const spaceSlug = sp.slug;

    try {
      const parent = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Plan', kind: 'doc' });
      await folder(spaceSlug,path.posix.join('plan'));
      await textPage(spaceSlug,path.posix.join('plan', 'child.md'),'# Child\n');
      await storage.admitIndexedPages(sp.slug);
      const entries = await storage.listEntries(sp.slug);
      const child = entries.find((e) => e.relPath === 'plan/child.md')!;
      const parentRowBefore = (await readPageContentRow(parent.id))!;
      const childRowBefore = (await readPageContentRow(child.id))!;
      const parentVersionsBefore = await listPageVersions(parent.id);
      const childVersionsBefore = await listPageVersions(child.id);

      await expect(
        authorization.transaction(async () => {
          await storage.deletePage(parent.id, admin.id);
          throw new Error('injected failure after the delete');
        }),
      ).rejects.toThrow('injected failure after the delete');

      // Nothing half done: both pages still live, with the same revs and versions.
      expect(await storage.getEntry(parent.id)).toBeDefined();
      expect(await storage.getEntry(child.id)).toBeDefined();
      expect(await rowForPage(parent.id)).toBeUndefined();
      expect((await readPageContentRow(parent.id))!.deleted).toBe(false);
      expect((await readPageContentRow(child.id))!.deleted).toBe(false);
      expect((await readPageContentRow(parent.id))!.rev).toBe(parentRowBefore.rev);
      expect((await readPageContentRow(child.id))!.rev).toBe(childRowBefore.rev);
      expect(await listPageVersions(parent.id)).toEqual(parentVersionsBefore);
      expect(await listPageVersions(child.id)).toEqual(childVersionsBefore);
    } finally {
      await deleteTestSpace(sp.slug);
      createdSlugs.delete(sp.slug);
    }
  });

  it('an index page delete and restore leaves sibling pages live', async () => {
    const sp = await makeSpace('index-regress');
    const spaceSlug = sp.slug;

    try {
      await folder(spaceSlug,path.posix.join('notes'));
      await textPage(spaceSlug,path.posix.join('notes', 'index.md'),'# Notes\n');
      await storage.admitIndexedPages(sp.slug);
      const child1 = await storage.createPage({ space: sp.slug, parentPath: 'notes', title: 'Child One', kind: 'doc' });
      const child2 = await storage.createPage({ space: sp.slug, parentPath: 'notes', title: 'Child Two', kind: 'doc' });
      const indexEntry = (await storage.listEntries(sp.slug)).find((e) => e.relPath === 'notes/index.md')!;

      await storage.deletePage(indexEntry.id, admin.id);
      const row = await rowForPage(indexEntry.id);
      expect(row!.kind).toBe('doc');
      expect(row!.orig_path).toBe('notes/index.md');
      expect(row!.children_count).toBe(0);
      expect(await storage.getEntry(child1.id)).toBeDefined();

      const res = await restoreTrashItem(admin, row!.id);
      expect(res).toMatchObject({ restoredPath: 'notes/index.md', renamed: false });
      expect(res.pageId).not.toBe(indexEntry.id);

      const after = await storage.listEntries(sp.slug);
      expect(after.find((e) => e.relPath === 'notes/index.md')?.id).toBe(res.pageId);
      expect(after.find((e) => e.relPath === child1.path)?.id).toBe(child1.id);
      expect(after.find((e) => e.relPath === child2.path)?.id).toBe(child2.id);
    } finally {
      await deleteTestSpace(sp.slug);
      createdSlugs.delete(sp.slug);
    }
  });

  it('regression: an ordinary leaf page with no sibling children directory still deletes/restores as a single file (childrenCount 0)', async () => {
    const sp = await makeSpace('plain-leaf');
    const spaceSlug = sp.slug;

    try {
      const page = await storage.createPage({ space: sp.slug, parentPath: '', title: 'Lonely', kind: 'doc' });
      await storage.deletePage(page.id, admin.id);
      const row = await rowForPage(page.id);
      expect(row!.children_count).toBe(0);
      expect(row!.orig_path).toBe('lonely.md');

      const res = await restoreTrashItem(admin, row!.id);
      expect(res).toMatchObject({ restoredPath: 'lonely.md', renamed: false });
      expect(res.pageId).not.toBe(page.id);
      expect(await storage.getEntry(page.id)).toBeUndefined();
    } finally {
      await deleteTestSpace(sp.slug);
      createdSlugs.delete(sp.slug);
    }
  });
});
