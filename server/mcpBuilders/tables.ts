import { beforeAll, describe, expect, it } from "vitest";
import { STATUS_PRESET_OPTIONS } from "../../shared/tables/index.js";
import * as tables from "../tables/service.js";
import { as, call, editor, fails, ids, ok, slug, viewer } from './fixture.js';

export function registerTables():void {


  // ---------------------------------------------------------------- tables

  describe('table columns and views', () => {
    let t: string;
    beforeAll(async () => {
      const created = ok(
        await call(as(editor), 'sotai_table_create', {
          space: slug,
          parentPath: '',
          title: 'Tasks',
          columns: [
            { name: 'Task', type: 'text' },
            { name: 'Estimate', type: 'number' },
            { name: 'State', type: 'status' },
          ],
        }),
      );

      t = created.id;
      ok(await call(as(editor), 'sotai_table_insert', { id: t, rows: [{ task: 'A', estimate: 3, state: 'DONE' }, { task: 'B', estimate: 5, state: 'IN PROG' }] }));
    });

    it('a status column made through MCP gets the status preset, as in the web app', async () => {
      expect((await tables.getTableSnapshot(t)).columns.find((c) => c.id === 'state')?.options).toEqual(STATUS_PRESET_OPTIONS);
      const added = ok(await call(as(editor), 'sotai_table_add_column', { id: t, name: 'Phase', type: 'status' }));
      expect(added.options).toEqual(STATUS_PRESET_OPTIONS);
    });

    it('sotai_table_update_column: rename, options as labels, a type change with its conversion report', async () => {
      const renamed = ok(await call(as(editor), 'sotai_table_update_column', { id: t, columnId: 'task', name: 'Title', description: 'What to do' }));
      expect(renamed.column).toMatchObject({ id: 'task', name: 'Title', type: 'text', description: 'What to do' });
      expect(renamed).toMatchObject({ converted: 0, cleared: 0 });
      const opts = ok(await call(as(editor), 'sotai_table_update_column', { id: t, columnId: 'phase', options: ['Draft', { value: 'Final', color: 'green' }] }));
      expect(opts.column.options).toEqual([{ value: 'Draft', color: 'gray' }, { value: 'Final', color: 'green' }]);
      const typed = ok(await call(as(editor), 'sotai_table_update_column', { id: t, columnId: 'estimate', type: 'text' }));
      expect(typed.column.type).toBe('text');
      expect(typed.converted).toBe(2);
      const rows = await tables.queryRows(t, {});
      expect(rows.rows.map((r) => r.values.estimate)).toEqual(['3', '5']);
    });

    it('sotai_table_update_column / delete_column: errors and roles', async () => {
      fails(await call(as(editor), 'sotai_table_update_column', { id: t, columnId: 'task' }), 'nothing to change');
      fails(await call(as(editor), 'sotai_table_update_column', { id: t, columnId: 'ghost', name: 'G' }), 'not found');
      fails(await call(as(editor), 'sotai_table_update_column', { id: ids.feedback, columnId: 'rating', name: 'G' }), 'not a data table');
      fails(await call(as(viewer), 'sotai_table_update_column', { id: t, columnId: 'task', name: 'V' }), 'requires editor+');
      fails(await call(as(editor, ['read']), 'sotai_table_delete_column', { id: t, columnId: 'task' }), 'write scope');
      fails(await call(as(editor), 'sotai_table_delete_column', { id: ids.locked, columnId: 'name' }), 'requires editor+');
      fails(await call(as(editor), 'sotai_table_delete_column', { id: t, columnId: 'ghost' }), 'not found');
      const deleted = ok(await call(as(editor), 'sotai_table_delete_column', { id: t, columnId: 'phase' }));
      expect(deleted).toEqual({ deleted: 'phase' });
      expect((await tables.getTableSnapshot(t)).columns.map((c) => c.id)).toEqual(['task', 'estimate', 'state']);
    });

    it('sotai_table_save_view: creates a view, changes only what is given, refuses unknown columns and views; delete_view keeps the last one', async () => {
      const created = ok(
        await call(as(editor), 'sotai_table_save_view', {
          id: t,
          name: 'Open',
          filter: { op: 'and', rules: [{ column: 'state', operator: 'is_not', value: 'DONE' }] },
          sort: [{ column: 'task', dir: 'desc' }],
          hiddenColumns: ['estimate'],
        }),
      );

      expect(created.created).toBe(true);
      expect(created.view).toMatchObject({ name: 'Open', sort: [{ column: 'task', dir: 'desc' }], columns: { hidden: ['estimate'] }, frozen: 0, rowHeight: 'short' });
      const viewId = created.view.id as string;
      const q = ok(await call(as(viewer), 'sotai_table_query', { id: t, view: viewId, format: 'json' }));
      expect(q.rows.map((r: { values: { task: string } }) => r.values.task)).toEqual(['B']);

      const renamed = ok(await call(as(editor), 'sotai_table_save_view', { id: t, viewId, name: 'Not done', rowHeight: 'tall' }));
      expect(renamed.created).toBe(false);
      expect(renamed.view).toMatchObject({ id: viewId, name: 'Not done', rowHeight: 'tall', columns: { hidden: ['estimate'] } });
      expect((await tables.getTableSnapshot(t)).views.find((v) => v.id === viewId)?.filter.rules).toHaveLength(1);

      fails(await call(as(editor), 'sotai_table_save_view', { id: t }), 'name is required');
      fails(await call(as(editor), 'sotai_table_save_view', { id: t, viewId }), 'nothing to change');
      fails(await call(as(editor), 'sotai_table_save_view', { id: t, name: 'Bad', sort: [{ column: 'nope', dir: 'asc' }] }), 'has no column nope');
      fails(await call(as(editor), 'sotai_table_save_view', { id: t, viewId: 'ghost', name: 'G' }), 'has no view "ghost"');
      fails(await call(as(viewer), 'sotai_table_save_view', { id: t, name: 'V' }), 'requires editor+');

      ok(await call(as(editor), 'sotai_table_delete_view', { id: t, viewId }));
      const views = (await tables.getTableSnapshot(t)).views;
      expect(views).toHaveLength(1);
      fails(await call(as(editor), 'sotai_table_delete_view', { id: t, viewId: views[0]!.id }), 'cannot delete the last view');
      fails(await call(as(editor, ['read']), 'sotai_table_delete_view', { id: t, viewId: views[0]!.id }), 'write scope');
    });

    it('sotai_read_page on a table answers with its metadata and points at the table tools instead of failing', async () => {
      const r = ok(await call(as(viewer), 'sotai_read_page', { id: t }));
      expect(r.kind).toBe('table');
      expect(r.note).toContain('sotai_table_schema');
    });
  });
}
