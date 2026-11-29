import * as access from '../fixture.js';
import { describe, expect, it } from "vitest";
import * as tables from "../tables/service.js";
import { as, call, editor, fails, ids, ok, outsider, owner, slug, viewer } from './fixture.js';

export function registerUpdate():void {


  describe('sotai_update_form', () => {
    it('changes settings and the ordered field list like the editor\'s Save: new columns added, a dropped field keeps its column', async () => {
      const before = ok(await call(as(editor), 'sotai_read_page', { id: ids.feedback }));

      const r = ok(
        await call(as(editor), 'sotai_update_form', {
          id: ids.feedback,
          etag: before.etag,
          description: null,
          public: true,
          fields: [
            { columnId: 'rating', label: 'Overall rating', required: true },
            { columnId: 'your_name', label: 'Name', required: true },
            { label: 'E-mail', type: 'text' },
            { label: 'Topics', type: 'select', multiple: true, options: ['food', 'talks'] },
          ],
        }),
      );

      expect(r.form.description).toBeUndefined();
      expect(r.form.public).toBe(true);
      expect(r.form.title).toBe('Offsite feedback');
      expect(r.form.fields.map((f: { columnId: string; label: string; required: boolean }) => [f.columnId, f.label, f.required])).toEqual([
        ['rating', 'Overall rating', true],
        ['your_name', 'Name', true],
        ['e_mail', 'E-mail', false],
        ['topics', 'Topics', false],
      ]);
      expect(r.columnsAdded).toEqual(['e_mail', 'topics']);
      expect(r.etag).not.toBe(before.etag);
      const columns = (await tables.getTableSnapshot(ids.feedbackTable)).columns;
      // `state` is no longer a field but stays a column (and keeps its answers); the two new fields are new columns.
      expect(columns.map((c) => c.id)).toEqual(expect.arrayContaining(['your_name', 'rating', 'state', 'e_mail', 'topics']));
      expect(columns.find((c) => c.id === 'topics')).toMatchObject({ type: 'select', multiple: true });
      // A kept field keeps what is not given (its hint here); a field given by columnId alone keeps everything but its place.
      expect(r.form.fields[1].help).toBe('Optional');
      const minimal = ok(await call(as(editor), 'sotai_update_form', { id: ids.feedback, etag: r.etag, fields: [{ columnId: 'your_name', help: '' }, { columnId: 'rating', required: false }] }));
      expect(minimal.form.fields).toEqual([
        { columnId: 'your_name', label: 'Name', required: true, kind: 'text' },
        { columnId: 'rating', label: 'Overall rating', required: false, kind: 'select' },
      ]);
      fails(await call(as(editor), 'sotai_update_form', { id: ids.feedback, fields: [{ type: 'text' }] }), 'a new field needs a label');
    });

    it('settings only: the fields stay as they are', async () => {
      const before = ok(await call(as(editor), 'sotai_read_page', { id: ids.feedback }));
      const r = ok(await call(as(editor), 'sotai_update_form', { id: ids.feedback, title: 'Offsite feedback 2026', submitButton: null }));
      expect(r.form.title).toBe('Offsite feedback 2026');
      expect(r.form.submitButton).toBeUndefined();
      expect(r.form.fields).toEqual(before.form.fields);
      expect(r.title).toBe('Offsite feedback 2026');
    });

    it('a stale etag is refused with the current one, and nothing is written (no column either)', async () => {
      const columns = (await tables.getTableSnapshot(ids.feedbackTable)).columns.length;
      const current = ok(await call(as(editor), 'sotai_read_page', { id: ids.feedback })).etag as string;
      const r = await call(as(editor), 'sotai_update_form', { id: ids.feedback, etag: 'deadbeef', fields: [{ label: 'Extra' }] });
      fails(r, `current etag: ${current}`);
      expect((await tables.getTableSnapshot(ids.feedbackTable)).columns.length).toBe(columns);
      expect(ok(await call(as(editor), 'sotai_read_page', { id: ids.feedback })).etag).toBe(current);
    });

    it('validation, roles and the paired table\'s own access', async () => {
      fails(await call(as(editor), 'sotai_update_form', { id: ids.feedback }), 'nothing to change');
      fails(await call(as(editor), 'sotai_update_form', { id: ids.requests, title: 'T' }), 'not a form');
      fails(await call(as(editor), 'sotai_update_form', { id: ids.feedback, fields: [{ columnId: 'ghost', label: 'G' }] }), 'has no column "ghost"');
      fails(await call(as(viewer), 'sotai_update_form', { id: ids.feedback, title: 'V' }), 'requires editor+');
      fails(await call(as(editor, ['read']), 'sotai_update_form', { id: ids.feedback, title: 'R' }), 'write scope');
      fails(await call(as(outsider), 'sotai_update_form', { id: ids.feedback, title: 'O' }), 'page not found');
      // A form on the locked table: the editor may edit the form's wording but not add a column to that table.
      const lockedForm = ok(await call(as(owner), 'sotai_create_form', { space: slug, title: 'Locked form', table: ids.locked }));
      await access.setAccess(owner, await access.requireEntry(lockedForm.id), 'space', [{ userId: editor.id, role: 'editor' }]);
      ok(await call(as(editor), 'sotai_update_form', { id: lockedForm.id, title: 'Locked form, renamed' }));
      fails(await call(as(editor), 'sotai_update_form', { id: lockedForm.id, fields: [{ columnId: 'name', label: 'Name' }, { label: 'New' }] }), 'cannot add a column to the paired table');
      expect((await tables.getTableSnapshot(ids.locked)).columns.map((c) => c.id)).toEqual(['name']);
    });
  });
}
