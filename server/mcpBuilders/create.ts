import { describe, expect, it, vi } from "vitest";
import { listPageVersions, readPageVersion } from '../content/history.js';
import { STATUS_PRESET_OPTIONS } from "../../shared/tables/index.js";
import { query } from "../db/pool.js";
import { submitForm } from "../forms/service.js";
import * as storage from "../fixture.js";
import * as tables from "../tables/service.js";
import { as, call, editor, fails, ids, ok, outsider, slug, viewer } from './fixture.js';

export function registerCreate():void {


  // ---------------------------------------------------------------- forms

  describe('sotai_create_form', () => {
    it('creates the form and its paired table as one pair: one column per field, settings applied, status seeded, answerable', async () => {
      const r = ok(
        await call(as(editor), 'sotai_create_form', {
          space: slug,
          parentPath: 'events',
          title: 'Offsite feedback',
          description: 'Two minutes.',
          submitButton: 'Send',
          fields: [
            { label: 'Your name', type: 'text', help: 'Optional' },
            { label: 'Rating', type: 'select', options: ['1', '2', { value: '3', color: 'green' }], required: true },
            { label: 'State', type: 'status' },
          ],
        }),
      );

      expect(r.kind).toBe('form');
      expect(r.path).toBe('events/offsite-feedback.form.md');
      expect(r.form).toMatchObject({ title: 'Offsite feedback', description: 'Two minutes.', submitButton: 'Send', public: false });
      expect(r.form.fields).toEqual([
        { columnId: 'your_name', label: 'Your name', help: 'Optional', required: false, kind: 'text' },
        { columnId: 'rating', label: 'Rating', required: true, kind: 'select' },
        { columnId: 'state', label: 'State', required: false, kind: 'status' },
      ]);
      expect(r.columnsAdded).toEqual(['your_name', 'rating', 'state']);
      expect(r.etag).toMatch(/^[0-9a-f]{40}$/);
      // The table is the form's child page, with exactly these columns — the status one seeded like the web app does.
      const table = await tables.getTableSnapshot(r.tableId);
      expect(table.meta.path).toBe('events/offsite-feedback/offsite-feedback.table.md');
      expect(table.columns.map((c) => [c.id, c.name, c.type])).toEqual([
        ['your_name', 'Your name', 'text'],
        ['rating', 'Rating', 'select'],
        ['state', 'State', 'status'],
      ]);
      expect(table.columns[1]!.options!.map((o) => o.value)).toEqual(['1', '2', '3']);
      expect(table.columns[2]!.options).toEqual(STATUS_PRESET_OPTIONS);
      expect(r.form.table).toEqual({ id: r.tableId, path: table.meta.path });

      // sotai_read_page shows the same definition and etag; the form takes an answer through the web's own submit path.
      const read = ok(await call(as(viewer), 'sotai_read_page', { id: r.id }));
      expect(read.form).toEqual(r.form);
      expect(read.etag).toBe(r.etag);
      const { rowId } = await submitForm((await storage.requireEntry(r.id))!, 'Viewer', { your_name: 'Ann', rating: '3', state: 'DONE' });
      const rows = await tables.queryRows(r.tableId, {});
      expect(rows.rows.find((row) => row.id === rowId)?.values).toMatchObject({ your_name: 'Ann', rating: '3', state: 'DONE', submitter: 'Viewer' });
      ids.feedback = r.id;
      ids.feedbackTable = r.tableId;

      // The latest version holds the committed form file's whole text.
      const latest = (await listPageVersions(r.id))[0]!;
      expect(await readPageVersion(r.id, latest.rev)).toBe(await storage.readCommittedBody(r.id));
      await vi.waitFor(async () => {
        const audit = await query<{ meta: { tool: string } }>(`SELECT meta FROM audit_log WHERE action = 'page.created' AND target = $1`, [r.id]);
        expect(audit[0]?.meta.tool).toBe('sotai_create_form');
      });
    });

    it('without fields: the same starter as "+ -> Form" (one text field)', async () => {
      const r = ok(await call(as(editor), 'sotai_create_form', { space: slug, title: 'Blank form' }));
      expect(r.form.fields).toHaveLength(1);
      expect(r.form.fields[0]).toMatchObject({ kind: 'text', required: false });
      expect(r.path).toBe('blank-form.form.md');
    });

    it('on an existing table: the form goes under the table and starts with one field per column; `fields` picks columns and adds new ones', async () => {
      const all = ok(await call(as(editor), 'sotai_create_form', { space: slug, title: 'All columns', table: ids.requests }));
      expect(all.path.startsWith('events/requests/')).toBe(true);
      expect(all.form.fields.map((f: { columnId: string }) => f.columnId)).toEqual(['title', 'priority', 'qty']);
      expect(all.tableId).toBe(ids.requests);
      expect(all.columnsAdded).toEqual([]);

      const picked = ok(
        await call(as(editor), 'sotai_create_form', {
          space: slug,
          title: 'New request',
          table: ids.requests,
          public: true,
          fields: [
            { columnId: 'priority', label: 'How urgent?', required: true },
            { columnId: 'title', label: 'What do you need?', type: 'text' },
            { label: 'Due', type: 'date' },
          ],
        }),
      );

      expect(picked.form.public).toBe(true);
      expect(picked.form.fields).toEqual([
        { columnId: 'priority', label: 'How urgent?', required: true, kind: 'select' },
        { columnId: 'title', label: 'What do you need?', required: false, kind: 'text' },
        { columnId: 'due', label: 'Due', required: false, kind: 'date' },
      ]);
      expect(picked.columnsAdded).toEqual(['due']);
      expect((await tables.getTableSnapshot(ids.requests)).columns.map((c) => c.id)).toEqual(['title', 'priority', 'qty', 'due']);
      ids.request = picked.id;
    });

    it('validation errors come back before anything is written', async () => {
      const before = (await tables.getTableSnapshot(ids.requests)).columns.length;

      const cases: Array<[Record<string, unknown>, string]> = [
        [{ space: slug, title: 'X', table: ids.requests, fields: [{ columnId: 'nope', label: 'Q' }] }, 'has no column "nope"'],
        [{ space: slug, title: 'X', table: ids.requests, fields: [{ label: 'New', type: 'text' }, { columnId: 'submitted_at', label: 'When' }] }, 'filled in by Sotai'],
        [{ space: slug, title: 'X', table: ids.requests, fields: [{ columnId: 'qty', label: 'A' }, { columnId: 'qty', label: 'B' }] }, 'already used'],
        [{ space: slug, title: 'X', table: ids.requests, fields: [{ columnId: 'qty', label: 'A', type: 'text' }] }, 'is of type number'],
        [{ space: slug, title: 'X', table: ids.requests, fields: [{ columnId: 'priority', label: 'A', options: ['x'] }] }, 'belong to the column'],
        [{ space: slug, title: 'X', fields: [{ label: 'A', type: 'text', options: ['x'] }] }, 'select and status fields only'],
        [{ space: slug, title: 'X', fields: [{ columnId: 'title', label: 'A' }] }, 'no table yet'],
        [{ space: slug, title: 'X', table: ids.nonTable }, 'not a data table'],
      ];

      for (const [args, fragment] of cases) fails(await call(as(editor), 'sotai_create_form', args), fragment);
      expect((await tables.getTableSnapshot(ids.requests)).columns.length).toBe(before);
      expect(await storage.getEntryIdByExactPath(slug, 'x.form.md')).toBeUndefined();
      // The input schema itself: an unknown field type.
      expect((await call(as(editor), 'sotai_create_form', { space: slug, title: 'X', fields: [{ label: 'A', type: 'rating' }] })).isError).toBe(true);
    });

    it('roles, scope and page access: a viewer, a read-only token, an outsider and a table the editor may only read are refused', async () => {
      fails(await call(as(viewer), 'sotai_create_form', { space: slug, title: 'V' }), 'requires editor+');
      fails(await call(as(editor, ['read']), 'sotai_create_form', { space: slug, title: 'R' }), 'write scope');
      fails(await call(as(outsider), 'sotai_create_form', { space: slug, title: 'O' }), 'space not found');
      fails(await call(as(editor), 'sotai_create_form', { space: slug, title: 'L', table: ids.locked }), "requires editor+ role in this page's space");
      fails(await call(as(outsider), 'sotai_create_form', { space: slug, title: 'L', table: ids.locked }), 'space not found');
      fails(await call(as(editor), 'sotai_create_form', { space: slug, parentPath: '.agent', title: 'A' }), '.agent is admin-only');
    });
  });
}
