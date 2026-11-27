/**
 * Round FORMS — server/forms/service.ts + the paired-creation/write path in
 * server/storage.ts. Real fs + real PG (server/db/testSchema.ts), same
 * conventions as server/tables/service.test.ts and server/officePages.test.ts.
 */
import { expect, it } from "vitest";
import { deleteTestSpace } from "../../db/testSchema.js";
import * as storage from "../../fixture.js";
import { resolvePairedTableId } from "../service.js";



export function cases1_2():void {


  // Owner repro (22.09.2026, prod screenshot): "Edit form" permanently
  // refused to save with a "waiting for the table" banner that waiting never
  // fixed. Root cause: `form.table` (a space-root-relative path, snapshotted
  // once at pairing) is never rewritten by movePage/renamePageSlug — so a
  // slug rename on the TABLE side of a "+ → Form" pair (table nested UNDER
  // the form) leaves the form pointing at a path nothing lives at any more.
  // resolvePairedTableId must still resolve the pair by its TREE position
  // (the table is still the form's own child) rather than staying stuck on
  // the stale path, and heal the stored path so the next lookup is cheap.
  it('resolvePairedTableId still finds the paired table after its slug changes, and heals the stale path', async () => {
    const space = await storage.createSpace(`Forms Stale Path ${Date.now()}`, null);

    try {
      const meta = await storage.createPage({ space: space.slug, parentPath: '', title: 'Questions for training', kind: 'form' });
      const formBefore = await storage.readFreshFormDoc(meta.id);
      const staleTablePath = formBefore.table;
      const tableId = await storage.getEntryIdByExactPath(space.slug, staleTablePath);
      expect(tableId).toBeDefined();

      // Rename the TABLE's slug — same operation a drag-and-drop or an
      // explicit slug edit performs; nothing about the form is touched.
      const renamed = await storage.renamePageSlug(tableId!, 'answers');
      expect(renamed.meta.path).not.toBe(staleTablePath);
      // The stale path really is gone — the naive exact-path lookup this
      // bug relied on would 404 here.
      expect(await storage.getEntryIdByExactPath(space.slug, staleTablePath)).toBeUndefined();

      const formEntry = await storage.requireEntry(meta.id);
      const resolvedId = await resolvePairedTableId(formEntry, staleTablePath);
      expect(resolvedId).toBe(tableId);

      // Self-healed: the next resolution no longer needs the tree fallback.
      const formAfter = await storage.readFreshFormDoc(meta.id);
      expect(formAfter.table).toBe(renamed.meta.path);
    } finally {
      await deleteTestSpace(space.slug);
    }
  });


  // The other half of the same bugfix: when the pair is genuinely broken —
  // not just stale, actually gone — the user must be told WHY instead of
  // being sent back to "try again in a moment" forever (this exact message
  // is what web/src/app/errorText.ts's `formTableNotFound` rule matches).
  it('resolvePairedTableId reports which path it looked for when the table is truly gone', async () => {
    const space = await storage.createSpace(`Forms Table Gone ${Date.now()}`, null);

    try {
      const meta = await storage.createPage({ space: space.slug, parentPath: '', title: 'Survey', kind: 'form' });
      const form = await storage.readFreshFormDoc(meta.id);
      const tableId = await storage.getEntryIdByExactPath(space.slug, form.table);
      // Delete the table through the product (ADR 0007: deleting its file no
      // longer deletes the page — the file is a mirror).
      await storage.deletePage(tableId!, null);

      const formEntry = await storage.requireEntry(meta.id);
      await expect(resolvePairedTableId(formEntry, form.table)).rejects.toThrow(
        `the table paired with this form was not found (looked for "${form.table}")`,
      );
    } finally {
      await deleteTestSpace(space.slug);
    }
  });
}
