// Update-level tests for the Filter, Sort and Columns panels, row height and search (TP-27 to TP-58, TP-199).
import { describe, expect, test } from 'vitest';
import { isRuleComplete } from '../../../tables/core';
import { defaultOperatorForColumn } from '../../../tables/operators';
import { Message } from './message';
import { COLUMNS, makeDoc, makeRow, run, send, writes } from './acceptance.steps';
import { completeRules } from './filterPanel';
import { exports, parityModel, twoViews } from './parity.steps';

const base = () => parityModel();

const rules = (model: ReturnType<typeof base>) => model.view?.filter.rules ?? [];

const sorts = (model: ReturnType<typeof base>) => model.view?.sort ?? [];

const withRule = () => send(base(), Message.AddedFilter());

describe('the Filter panel', () => {
  test('TP-34/36 Add filter adds a rule on the first column with its first operator and a blank value, and only a complete rule counts', () => {
    const added = withRule();
    expect(rules(added)).toHaveLength(1);
    expect(rules(added)[0]).toMatchObject({ column: 'name', operator: defaultOperatorForColumn(COLUMNS[0]) });
    expect(isRuleComplete(rules(added)[0])).toBe(false);
    expect(completeRules(added.view!.filter)).toBe(0);
    const typed = send(added, Message.ChangedFilterValue({ index: 0, value: 'Task 1' }));
    expect(completeRules(typed.view!.filter)).toBe(1);
    expect(typed.rows.length).toBeLessThan(30);
  });

  test('TP-39 a change of column resets the operator and clears the value, and a change of operator clears the value', () => {
    const typed = send(withRule(), Message.ChangedFilterValue({ index: 0, value: 'Task 1' }));
    const status = send(typed, Message.ChangedFilterColumn({ index: 0, column: 'status' }));
    expect(rules(status)[0]).toMatchObject({ column: 'status', operator: defaultOperatorForColumn(COLUMNS[4]) });
    expect(rules(status)[0].value === undefined || rules(status)[0].value === null || rules(status)[0].value === '' || (Array.isArray(rules(status)[0].value) && (rules(status)[0].value as unknown[]).length === 0)).toBe(true);
    const operator = send(typed, Message.ChangedFilterOperator({ index: 0, operator: 'is_empty' }));
    expect(rules(operator)[0].operator).toBe('is_empty');
    expect(rules(operator)[0].value === 'Task 1').toBe(false);
  });

  test('TP-40/41 one joiner sets and/or for all rules, Remove rule removes one, and Clear removes all', () => {
    const two = send(base(), Message.AddedFilter(), Message.AddedFilter(), Message.ChangedFilterJoiner({ op: 'or' }));
    expect(two.view?.filter.op).toBe('or');
    expect(rules(two)).toHaveLength(2);
    expect(rules(send(two, Message.RemovedFilter({ index: 0 })))).toHaveLength(1);
    expect(rules(send(two, Message.ClearedFilters()))).toHaveLength(0);
  });

  test('TP-42 a multi-value picker in a rule picks several values in a row, stays open, and never creates a value', () => {
    const rule = send(withRule(), Message.ChangedFilterColumn({ index: 0, column: 'status' }), Message.ChangedFilterOperator({ index: 0, operator: 'is_any_of' }), Message.OpenedPicker({ target: { _tag: 'Rule', index: 0 } }));
    const picked = send(rule, Message.ToggledPickerValue({ value: 'Todo' }), Message.ToggledPickerValue({ value: 'Doing' }));
    expect(rules(picked)[0].value).toEqual(['Todo', 'Doing']);
    expect(picked.picker).not.toBeNull();
    expect(rules(send(picked, Message.ToggledPickerValue({ value: 'Todo' })))[0].value).toEqual(['Doing']);
    const typed = send(picked, Message.ChangedPickerQuery({ query: 'Brand new' }), Message.CreatedPickerValue());
    expect(rules(typed)[0].value).toEqual(['Todo', 'Doing']);
  });

  test('TP-33 a viewer can change the filter, and the change goes to the draft', () => {
    const viewer = send(parityModel({ canEdit: false }), Message.AddedFilter(), Message.ChangedFilterValue({ index: 0, value: 'Task 2' }));
    expect(viewer.draft?.filter.rules).toHaveLength(1);
    expect(viewer.rows.length).toBeLessThan(30);
  });
});

describe('the Sort panel', () => {
  test('TP-44/45 Add sort adds the first column with no level, ascending, and is a no-op once every column has one', () => {
    const one = send(base(), Message.AddedSort());
    expect(sorts(one)).toEqual([{ column: 'name', dir: 'asc' }]);
    const two = send(one, Message.AddedSort());
    expect(sorts(two)).toEqual([{ column: 'name', dir: 'asc' }, { column: 'qty', dir: 'asc' }]);
    const all = Array.from({ length: COLUMNS.length }).reduce<ReturnType<typeof base>>(model => send(model, Message.AddedSort()), base());
    expect(sorts(all)).toHaveLength(COLUMNS.length);
    expect(sorts(send(all, Message.AddedSort()))).toHaveLength(COLUMNS.length);
  });

  test('TP-47/48/49 a level cannot take a column another level uses, Move up and Move down change the priority, and a move past an end changes nothing', () => {
    const two = send(base(), Message.AddedSort(), Message.AddedSort());
    expect(sorts(send(two, Message.ChangedSortColumn({ index: 1, column: 'name' })))).toEqual(sorts(two));
    expect(sorts(send(two, Message.ChangedSortColumn({ index: 1, column: 'due' })))[1].column).toBe('due');
    expect(sorts(send(two, Message.MovedSort({ index: 1, delta: -1 }))).map(level => level.column)).toEqual(['qty', 'name']);
    expect(sorts(send(two, Message.MovedSort({ index: 0, delta: -1 })))).toEqual(sorts(two));
    expect(sorts(send(two, Message.MovedSort({ index: 1, delta: 1 })))).toEqual(sorts(two));
    const flipped = send(two, Message.ChangedSortDir({ index: 0, dir: 'desc' }));
    expect(sorts(flipped)[0]).toEqual({ column: 'name', dir: 'desc' });
    expect(flipped.rows[0].values.name).toBe('Task 9');
    expect(sorts(send(two, Message.RemovedSort({ index: 0 })))).toEqual([{ column: 'qty', dir: 'asc' }]);
  });
});

describe('the Columns panel', () => {
  test('TP-53 a hidden column leaves the grid but stays in the row panel list and in the whole-dataset export', () => {
    const hidden = send(base(), Message.ToggledColumn({ column: 'notes', visible: false }));
    expect(hidden.columns.map(column => column.id)).not.toContain('notes');
    expect(hidden.doc?.columns.map(column => column.id)).toContain('notes');
    const all = run(send(hidden, Message.ChangedExportScope({ scope: 'all' })), Message.RequestedExport({ format: 'csv' }));
    expect((exports(all)[0].columns as ReadonlyArray<unknown>).length).toBe(COLUMNS.length);
    const view = run(hidden, Message.RequestedExport({ format: 'csv' }));
    expect((exports(view)[0].columns as ReadonlyArray<unknown>).length).toBe(COLUMNS.length - 1);
  });

  test('TP-54/55 the last visible column cannot be hidden, Show all shows every column, and Hide all hides all but the first', () => {
    const none = send(base(), Message.HidAllColumns());
    expect(none.columns.map(column => column.id)).toEqual(['name']);
    expect(send(none, Message.ToggledColumn({ column: 'name', visible: false })).columns.map(column => column.id)).toEqual(['name']);
    expect(send(none, Message.ShowedAllColumns()).columns).toHaveLength(COLUMNS.length);
    expect(send(none, Message.ToggledColumn({ column: 'qty', visible: true })).columns.map(column => column.id)).toEqual(['name', 'qty']);
  });
});

describe('row height and search', () => {
  test('TP-56 each Row height choice sets the view row height and writes to the draft', () => {
    for (const rowHeight of ['medium', 'tall', 'short'] as const) {
      const step = run(send(base(), Message.ChangedRowHeight({ rowHeight: 'tall' })), Message.ChangedRowHeight({ rowHeight }));
      expect(step.model.view?.rowHeight).toBe(rowHeight);
      expect(writes(step)).toBe(0);
    }
  });

  test('TP-57/58/199 search ignores case and diacritics, the x button clears it, and search text is not part of the draft', () => {
    const rows = ['Передати звіт', 'Його план', 'Їжак у тумані'].map((name, index) => makeRow(index, { name }));
    const cyrillic = parityModel({}, twoViews(3, { rows }));
    const found = (search: string) => send(cyrillic, Message.ChangedSearch({ search })).rows.map(row => row.values.name);
    expect(found('передати')).toEqual(['Передати звіт']);
    expect(found('ЙОГО')).toEqual(['Його план']);
    expect(found('іжак')).toEqual(['Їжак у тумані']);
    const searched = send(cyrillic, Message.ChangedSearch({ search: 'його' }));
    expect(searched.draft).toBeNull();
    expect(send(searched, Message.ClearedSearch()).rows).toHaveLength(3);
    const filtered = send(cyrillic, Message.AddedFilter(), Message.ChangedFilterOperator({ index: 0, operator: 'contains' }), Message.ChangedFilterValue({ index: 0, value: 'ІЖАК' }));
    expect(filtered.rows.map(row => row.values.name)).toEqual(['Їжак у тумані']);
  });
});
