/**
 * Round FORMS — server/forms/service.ts + the paired-creation/write path in
 * server/storage.ts. Real fs + real PG (server/db/testSchema.ts), same
 * conventions as server/tables/service.test.ts and server/officePages.test.ts.
 */
import { expect, it } from "vitest";
import { deleteTestSpace } from "../../db/testSchema.js";
import * as storage from "../../fixture.js";
import { FormValidationError, submitForm } from "../service.js";
import type { TableColumn } from "../../../shared/contracts.js";





export function cases1_0():void {


  it('"+ → Form" creates the form AND a paired table in one shot, table nested UNDER the form', async () => {
    const space = await storage.createSpace(`Forms Create ${Date.now()}`, null);

    try {
      const meta = await storage.createPage({ space: space.slug, parentPath: '', title: 'Registration', kind: 'form' });
      expect(meta.kind).toBe('form');
      expect(meta.path).toBe('registration.form.md');

      const form = await storage.readFreshFormDoc(meta.id);
      expect(form.fields).toHaveLength(1); // sensible starter: one text column
      expect(form.public).toBe(false);
      // Nesting (owner decision): the table lives in the form's OWN child
      // directory, `<formSlug>/`, not as a sibling.
      expect(form.table).toBe('registration/registration.table.md');

      const tableId = await storage.getEntryIdByExactPath(space.slug, form.table);
      expect(tableId).toBeDefined();
      const tableEntry = await storage.requireEntry(tableId!);
      expect(tableEntry.kind).toBe('table');
      const tableDoc = await storage.readFreshTableDoc(tableId!);
      expect(tableDoc.columns.map((c) => c.id)).toEqual([form.fields[0].columnId]);

      // The tree agrees: the table shows up as the FORM's own child.
      const formEntry = await storage.requireEntry(meta.id);
      const children = await storage.getSubtree(formEntry, 1);
      expect(children.map((c) => c.id)).toEqual([tableId]);
    } finally {
      await deleteTestSpace(space.slug);
    }
  });


  it('"Create a form" on an existing table derives one field per column, form nested UNDER the table', async () => {
    const space = await storage.createSpace(`Forms From Table ${Date.now()}`, null);

    try {
      const columns: TableColumn[] = [
        { id: 'name', name: 'Name', type: 'text' },
        { id: 'attends', name: 'Attending', type: 'checkbox' },
      ];

      const table = await storage.createPage({ space: space.slug, parentPath: '', title: 'Event Signup', kind: 'table', columns });
      const formMeta = await storage.createFormFromTable(table.id);
      expect(formMeta.kind).toBe('form');
      // Nesting (owner decision, opposite direction from the paired-creation
      // case above): the NEW form lives in the EXISTING table's own child
      // directory, `<tableSlug>/`.
      expect(formMeta.path).toBe('event-signup/event-signup.form.md');

      const form = await storage.readFreshFormDoc(formMeta.id);
      expect(form.table).toBe('event-signup.table.md');
      expect(form.fields).toEqual([
        { columnId: 'name', label: 'Name', help: undefined, required: false, kind: 'text' },
        { columnId: 'attends', label: 'Attending', help: undefined, required: false, kind: 'checkbox' },
      ]);

      // The tree agrees: the form shows up as the TABLE's own child.
      const tableEntry = await storage.requireEntry(table.id);
      const children = await storage.getSubtree(tableEntry, 1);
      expect(children.map((c) => c.id)).toEqual([formMeta.id]);

      // Deleting the form never deletes the paired table.
      await storage.deletePage(formMeta.id);
      const tableStillThere = await storage.requireEntry(table.id);
      expect(tableStillThere.kind).toBe('table');
    } finally {
      await deleteTestSpace(space.slug);
    }
  });


  it('submitForm appends exactly one row with the submitted values, plus submitted_at/submitter', async () => {
    const space = await storage.createSpace(`Forms Submit ${Date.now()}`, null);

    try {
      const columns: TableColumn[] = [{ id: 'name', name: 'Name', type: 'text' }, { id: 'age', name: 'Age', type: 'number' }];
      const table = await storage.createPage({ space: space.slug, parentPath: '', title: 'Signup', kind: 'table', columns });
      const formMeta = await storage.createFormFromTable(table.id);
      // Mark the name field required, same as the "missing required field" test below expects.
      const form = await storage.readFreshFormDoc(formMeta.id);
      await storage.writeFormDoc(formMeta.id, { ...form, fields: form.fields.map((f) => (f.columnId === 'name' ? { ...f, required: true } : f)) });

      const formEntry = await storage.requireEntry(formMeta.id);
      const result = await submitForm(formEntry, 'Ivan Petrenko', { name: 'Maria', age: '30' });
      expect(result.rowId).toMatch(/^[0-9a-z]{8}$/);

      const doc = await storage.readFreshTableDoc(table.id);
      expect(doc.rows).toHaveLength(1);
      expect(doc.rows[0].values.name).toBe('Maria');
      expect(doc.rows[0].values.age).toBe(30);
      expect(doc.rows[0].values.submitter).toBe('Ivan Petrenko');
      // BUGFIX regression (owner repro: "Submitted at" rendered as an empty
      // date input after a real submit): the value must be a LOCAL
      // `YYYY-MM-DDTHH:mm:ss` string, no `Z`/milliseconds — the exact shape
      // the table model's `date, time: true` cell reads back into an
      // `<input type="datetime-local">` (see shared/forms/fields.test.ts's
      // formatSubmittedAt tests for why anything else renders empty there).
      expect(doc.rows[0].values.submitted_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);

      // A second submission appends a SECOND row — never overwrites the first.
      await submitForm(formEntry, 'anonymous', { name: 'Oleh' });
      const docAfter = await storage.readFreshTableDoc(table.id);
      expect(docAfter.rows).toHaveLength(2);
    } finally {
      await deleteTestSpace(space.slug);
    }
  });


  it('rejects a submission missing a required field, without writing a row', async () => {
    const space = await storage.createSpace(`Forms Required ${Date.now()}`, null);

    try {
      const columns: TableColumn[] = [{ id: 'name', name: 'Name', type: 'text' }];
      const table = await storage.createPage({ space: space.slug, parentPath: '', title: 'Required Field', kind: 'table', columns });
      const formMeta = await storage.createFormFromTable(table.id);
      const form = await storage.readFreshFormDoc(formMeta.id);
      await storage.writeFormDoc(formMeta.id, { ...form, fields: form.fields.map((f) => ({ ...f, required: true })) });

      const formEntry = await storage.requireEntry(formMeta.id);
      await expect(submitForm(formEntry, 'anonymous', {})).rejects.toBeInstanceOf(FormValidationError);

      const doc = await storage.readFreshTableDoc(table.id);
      expect(doc.rows).toHaveLength(0);
    } finally {
      await deleteTestSpace(space.slug);
    }
  });
}
