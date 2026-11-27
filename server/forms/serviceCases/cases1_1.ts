/**
 * Round FORMS — server/forms/service.ts + the paired-creation/write path in
 * server/storage.ts. Real fs + real PG (server/db/testSchema.ts), same
 * conventions as server/tables/service.test.ts and server/officePages.test.ts.
 */
import { expect, it } from "vitest";
import { deleteTestSpace } from "../../db/testSchema.js";
import * as storage from "../../fixture.js";
import * as tables from "../../tables/service.js";
import { renamePairedTableBestEffort } from "../service.js";
import type { TableColumn } from "../../../shared/contracts.js";





export function cases1_1():void {


  // Owner finding #1: the «Edit form» dialog had no way to add a field.
  // web/src/app/routes/FormDefinitionEditor.tsx's "+ Add field" now creates
  // the matching column through server/tables/service.ts#addColumn (the
  // SAME writer the table's own AddColumnButton uses — never a second one)
  // and only then saves the form's own field list via storage.writeFormDoc.
  // These two calls are exactly what that save flow does server-side; this
  // pins the contract between them without needing a browser.
  it('adding a field adds the matching column to the paired table; deleting a field leaves the column in place', async () => {
    const space = await storage.createSpace(`Forms Add Field ${Date.now()}`, null);

    try {
      const columns: TableColumn[] = [{ id: 'name', name: 'Name', type: 'text' }];
      const table = await storage.createPage({ space: space.slug, parentPath: '', title: 'Add Field', kind: 'table', columns });
      const formMeta = await storage.createFormFromTable(table.id);
      const form = await storage.readFreshFormDoc(formMeta.id);
      expect(form.fields.map((f) => f.columnId)).toEqual(['name']);

      // "+ Add field" -> a Long text column, then the field is appended and saved.
      const newColumn = await tables.addColumn(table.id, { name: 'Comment', type: 'longtext' });
      await storage.writeFormDoc(formMeta.id, {
        ...form,
        fields: [...form.fields, { columnId: newColumn.id, label: 'Comment', required: false, kind: 'longtext' }],
      });

      const tableAfterAdd = await storage.readFreshTableDoc(table.id);
      expect(tableAfterAdd.columns.map((c) => c.id)).toEqual(['name', newColumn.id]);
      const formAfterAdd = await storage.readFreshFormDoc(formMeta.id);
      expect(formAfterAdd.fields.map((f) => f.columnId)).toEqual(['name', newColumn.id]);

      // Deleting the field from the form must NOT drop the table's column —
      // answers already collected in it must survive.
      await storage.writeFormDoc(formMeta.id, {
        ...formAfterAdd,
        fields: formAfterAdd.fields.filter((f) => f.columnId !== newColumn.id),
      });

      const formAfterDelete = await storage.readFreshFormDoc(formMeta.id);
      expect(formAfterDelete.fields.map((f) => f.columnId)).toEqual(['name']);
      const tableAfterDelete = await storage.readFreshTableDoc(table.id);
      expect(tableAfterDelete.columns.map((c) => c.id)).toEqual(['name', newColumn.id]); // column untouched
    } finally {
      await deleteTestSpace(space.slug);
    }
  });


  // Owner ask (22.09.2026, sidebar screenshot): renaming a form left its
  // nested table stuck showing "New form" — the default title from creation.
  // Both places a form rename lands (server/routes.ts's rename route, and
  // pageChanges.ts's undo path) call storage.renameFormDirect and then this
  // module's renamePairedTableBestEffort — mirrored here directly rather
  // than through a route, same "directly-testable module function" split
  // this module's own doc comment already uses for submitForm.
  it('renaming a form also renames its paired table title', async () => {
    const space = await storage.createSpace(`Forms Rename ${Date.now()}`, null);

    try {
      const columns: TableColumn[] = [{ id: 'name', name: 'Name', type: 'text' }];
      const table = await storage.createPage({ space: space.slug, parentPath: '', title: 'New form', kind: 'table', columns });
      const formMeta = await storage.createFormFromTable(table.id);

      await storage.renameFormDirect(formMeta.id, 'A basic survey about products');
      const formDoc = await storage.readFreshFormDoc(formMeta.id);
      const formEntry = await storage.requireEntry(formMeta.id);
      await renamePairedTableBestEffort(formEntry, formDoc.table, 'A basic survey about products', storage.fixtureActor());

      const tableAfter = await storage.requireEntry(table.id);
      expect(tableAfter.title).toBe('A basic survey about products');
      // The table's FILE/slug never moves — only its title (H1) changes, so
      // the form's `table` frontmatter reference stays valid.
      expect(tableAfter.relPath).toBe(table.path);
    } finally {
      await deleteTestSpace(space.slug);
    }
  });


  // Owner report (22.09.2026, second round: "I renamed it and nothing happened"). The
  // rename used to look the table up by the STORED path alone, so a pair
  // whose `form.table` had gone stale (a move/slug rename — the same
  // staleness that broke "Edit form" saving) silently renamed nothing,
  // best-effort swallowing the miss. It must now go through the shared
  // self-healing resolver instead.
  it('renames the paired table even when the stored table path has gone stale', async () => {
    const space = await storage.createSpace(`Forms Rename Stale ${Date.now()}`, null);

    try {
      // "+ → Form" shape: the table is the form's own CHILD, which is the
      // layout the owner's broken pair has. Renaming the TABLE's slug (a
      // leaf with no children of its own) leaves it nested exactly where it
      // was but changes its path, so `form.table` — written once at pairing
      // and never rewritten — goes stale. The old exact-path lookup found
      // nothing here and, being best-effort, renamed nothing at all.
      const formMeta = await storage.createPage({ space: space.slug, parentPath: '', title: 'Survey', kind: 'form' });
      const formDoc = await storage.readFreshFormDoc(formMeta.id);
      const tableId = (await storage.getEntryIdByExactPath(space.slug, formDoc.table))!;
      expect(tableId).toBeDefined();

      await storage.renamePageSlug(tableId, 'answers');
      expect(await storage.getEntryIdByExactPath(space.slug, formDoc.table)).toBeUndefined();

      const formEntry = await storage.requireEntry(formMeta.id);
      await renamePairedTableBestEffort(formEntry, formDoc.table, 'Questions for training', storage.fixtureActor());

      expect((await storage.requireEntry(tableId)).title).toBe('Questions for training');
    } finally {
      await deleteTestSpace(space.slug);
    }
  });


  // Reverse direction is intentionally asymmetric: a table can be the target
  // of several forms, so renaming the TABLE must not touch any form's title.
  it('renaming a table leaves its paired form untouched', async () => {
    const space = await storage.createSpace(`Tables Rename ${Date.now()}`, null);

    try {
      const columns: TableColumn[] = [{ id: 'name', name: 'Name', type: 'text' }];
      const table = await storage.createPage({ space: space.slug, parentPath: '', title: 'Event Signup', kind: 'table', columns });
      const formMeta = await storage.createFormFromTable(table.id);
      const formBefore = await storage.readFreshFormDoc(formMeta.id);

      await storage.renameTableFile(table.id, 'A basic survey about the team');

      const formAfter = await storage.readFreshFormDoc(formMeta.id);
      expect(formAfter.title).toBe(formBefore.title);
    } finally {
      await deleteTestSpace(space.slug);
    }
  });
}
