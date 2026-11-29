// Update-level tests for the row panel, the ?row= link and the selection bar (TP-99 to TP-120, TP-174 to TP-177).
import { describe, expect, test } from 'vitest';
import { Message } from './message';
import { init } from './update';
import { KEY, PAGE, activeIndexes, at, makeDoc, makeRow, patches, rowId, run, send, writes } from './acceptance.steps';
import { clearedDrafts, downloads, parityModel, pickTab, twoViews } from './parity.steps';

const base = () => parityModel();

const viewer = () => parityModel({ canEdit: false });

const rowsWritten = (step: ReturnType<typeof run>) => patches(step).flat().flatMap(patch => patch.kind === 'rows:update' ? patch.rows : []);

const filteredFirst = (): string => send(base(), Message.ChangedSearch({ search: 'task 1' })).rows[0].id;

const opened = (id = rowId(3)) => send(base(), Message.OpenedRow({ rowId: id }));

describe('the row panel', () => {
  test('TP-99 Previous row and Next row move through the rows of the current view, and stop at the ends', () => {
    const filtered = send(base(), Message.ChangedSearch({ search: 'task 1' }), Message.OpenedRow({ rowId: filteredFirst() }));
    expect(send(filtered, Message.NavigatedRow({ delta: -1 })).openRow).toBe(filtered.openRow);
    const next = send(filtered, Message.NavigatedRow({ delta: 1 }));
    expect(next.openRow).toBe(next.rows[1].id);
    const last = send(base(), Message.OpenedRow({ rowId: rowId(29) }));
    expect(send(last, Message.NavigatedRow({ delta: 1 })).openRow).toBe(rowId(29));
    expect(send(last, Message.NavigatedRow({ delta: -1 })).openRow).toBe(rowId(28));
  });

  test('TP-101/102 the expand button opens the row without moving the active cell, and Close and Escape close the panel', () => {
    const model = at(base(), 5, 2);
    const panel = send(model, Message.OpenedRow({ rowId: rowId(8) }));
    expect(panel.openRow).toBe(rowId(8));
    expect(activeIndexes(panel)).toEqual([5, 2]);
    expect(send(panel, Message.ClosedRow()).openRow).toBeNull();
    expect(send(panel, Message.PressedEscapeInRow()).openRow).toBeNull();
  });

  test('TP-103/104 a text field writes its cell, an emptied field writes null, and a number field writes a number and never a string', () => {
    expect(rowsWritten(run(opened(), Message.ChangedField({ colId: 'name', value: 'Renamed' })))).toEqual([{ id: rowId(3), values: { name: 'Renamed' } }]);
    expect(rowsWritten(run(opened(), Message.ChangedField({ colId: 'name', value: null })))).toEqual([{ id: rowId(3), values: { name: null } }]);
    expect(rowsWritten(run(opened(), Message.ChangedFieldText({ colId: 'qty', text: '12,5' })))).toEqual([{ id: rowId(3), values: { qty: 12.5 } }]);
    expect(rowsWritten(run(opened(), Message.ChangedFieldText({ colId: 'qty', text: '' })))).toEqual([{ id: rowId(3), values: { qty: null } }]);
    expect(rowsWritten(run(opened(), Message.ChangedFieldText({ colId: 'qty', text: '-' })))).toEqual([{ id: rowId(3), values: { qty: null } }]);
    expect(writes(run(opened(), Message.ChangedFieldText({ colId: 'qty', text: 'abc' })))).toBe(0);
    const string = parityModel({}, twoViews(5, { rows: [makeRow(0, { qty: '12' as unknown as number })] }));
    expect(rowsWritten(run(send(string, Message.OpenedRow({ rowId: rowId(0) })), Message.ChangedFieldText({ colId: 'qty', text: '13' })))).toEqual([{ id: rowId(0), values: { qty: 13 } }]);
  });

  test('TP-105/106 a checkbox field and a date field write their values, and clearing a date writes null', () => {
    expect(rowsWritten(run(opened(), Message.ChangedField({ colId: 'done', value: true })))).toEqual([{ id: rowId(3), values: { done: true } }]);
    expect(rowsWritten(run(opened(), Message.ChangedField({ colId: 'due', value: '2026-12-24' })))).toEqual([{ id: rowId(3), values: { due: '2026-12-24' } }]);
    expect(rowsWritten(run(opened(), Message.ChangedField({ colId: 'due', value: null })))).toEqual([{ id: rowId(3), values: { due: null } }]);
    expect(writes(run(opened(), Message.ChangedField({ colId: 'name', value: 'Task 3' })))).toBe(0);
  });

  test('TP-109 a single-value picker writes one value or null, a multi-value picker a list or null, and the picker can create a value when the column allows it', () => {
    const pick = (colId: string, message: Message, model = opened()) => send(model, Message.OpenedPicker({ target: { _tag: 'Field', colId } }), message);
    expect(pick('status', Message.ToggledPickerValue({ value: 'Done' })).rows[3].values.status).toBe('Done');
    expect(pick('status', Message.ToggledPickerValue({ value: 'Todo' })).rows[3].values.status).toBeNull();
    const labels = pick('labels', Message.ToggledPickerValue({ value: 'bug' }));
    expect(labels.rows[3].values.labels).toEqual(['bug']);
    expect(send(labels, Message.ToggledPickerValue({ value: 'bug' })).rows[3].values.labels).toBeNull();
    const created = run(send(opened(), Message.OpenedPicker({ target: { _tag: 'Field', colId: 'stage' } }), Message.ChangedPickerQuery({ query: 'Review' })), Message.CreatedPickerValue());
    expect(rowsWritten(created)).toEqual([{ id: rowId(3), values: { stage: 'Review' } }]);
    const refused = run(send(opened(), Message.OpenedPicker({ target: { _tag: 'Field', colId: 'status' } }), Message.ChangedPickerQuery({ query: 'Brand new' })), Message.CreatedPickerValue());
    expect(writes(refused)).toBe(0);
  });

  test('TP-110 the panel closes when its row leaves the current view', () => {
    const filtered = send(opened(rowId(3)), Message.ChangedSearch({ search: 'task 2' }));
    expect(filtered.openRow).toBeNull();
    const deleted = send(opened(rowId(3)), Message.DocChanged({ doc: makeDoc(30, { rows: makeDoc(30).rows.filter(row => row.id !== rowId(3)), views: twoViews().views }), seeded: true, invalid: false }));
    expect(deleted.openRow).toBeNull();
  });

  test('TP-111 a viewer opens the panel and writes nothing', () => {
    const panel = send(viewer(), Message.OpenedRow({ rowId: rowId(3) }));
    expect(panel.openRow).toBe(rowId(3));

    for (const message of [Message.ChangedField({ colId: 'name', value: 'x' }), Message.ChangedFieldText({ colId: 'qty', text: '5' }), Message.ChangedField({ colId: 'done', value: true })]) expect(writes(run(panel, message))).toBe(0);
  });
});

describe('the ?row= link', () => {
  const linked = (id: string | null, doc = twoViews()) => send(parityModel({}, doc), Message.LinkedRow({ rowId: id }));

  test('TP-174/175 a link opens the row, and a jump to another ?row= of the same table opens that row', () => {
    const first = linked(rowId(4));
    expect(first.openRow).toBe(rowId(4));
    expect(first.linkNotice).toBeNull();
    const second = send(first, Message.LinkedRow({ rowId: rowId(9) }));
    expect(second.openRow).toBe(rowId(9));
  });

  test('TP-174 a link that arrives before the table opens acts when the table arrives', () => {
    const loading = send(init(KEY, PAGE, null).model, Message.LoadedPage({ isTable: true, canEdit: true, mentionable: [] }));
    const waiting = send(loading, Message.LinkedRow({ rowId: rowId(2) }));
    expect(waiting.openRow).toBeNull();
    const arrived = send(waiting, Message.DocChanged({ doc: twoViews(30), seeded: true, invalid: false }));
    expect(arrived.openRow).toBe(rowId(2));
  });

  test('TP-176 a row the active view hides opens with the filters off and a notice, and the notice button applies the filters again', () => {
    const second = send(parityModel(), pickTab('v2', 1));
    expect(second.rows.some(row => row.id === rowId(3))).toBe(false);
    const hidden = send(second, Message.LinkedRow({ rowId: rowId(3) }));
    expect(hidden.openRow).toBe(rowId(3));
    expect(hidden.linkNotice).toBe('filtersOff');
    expect(hidden.rows.some(row => row.id === rowId(3))).toBe(true);
    expect(hidden.rows).toHaveLength(30);
    const again = send(hidden, Message.ClickedApplyFilters());
    expect(again.linkNotice).toBeNull();
    expect(again.rows.some(row => row.id === rowId(3))).toBe(false);
    expect(again.openRow).toBeNull();
  });

  test('TP-177 a row no one holds opens no panel and shows the notice', () => {
    const missing = linked('gone');
    expect(missing.openRow).toBeNull();
    expect(missing.linkNotice).toBe('rowMissing');
    expect(send(missing, Message.LinkedRow({ rowId: null })).linkNotice).toBeNull();
  });
});

describe('the selection bar', () => {
  const selected = (...ids: string[]) => send(base(), ...ids.map(rowId_ => Message.ToggledRow({ rowId: rowId_ })));

  test('TP-113/114 Export downloads the selected rows in view order as CSV with the visible columns, named after the table and -selection', () => {
    const model = send(selected(rowId(5), rowId(2)), Message.ToggledColumn({ column: 'notes', visible: false }));
    const step = run(model, Message.ClickedExportSelection());
    expect(downloads(step)).toHaveLength(1);
    expect(downloads(step)[0]).toMatchObject({ title: 'Weekly plan-selection', format: 'csv' });
    const lines = String(downloads(step)[0].text).trim().split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain('Task 2');
    expect(lines[2]).toContain('Task 5');
    expect(lines[0]).not.toContain('Notes');
    expect(run(selected(), Message.ClickedExportSelection()).commands ?? []).toHaveLength(0);
    expect(run(selected(rowId(1)), Message.ClearedSelection()).model.selected).toEqual([]);
  });

  test('TP-115 Delete asks first, then one delete patch removes the rows and the selection clears', () => {
    const ask = run(selected(rowId(1), rowId(4)), Message.ClickedDeleteSelected());
    expect(ask.model.ask).toEqual({ _tag: 'DeleteRows' });
    expect(writes(ask)).toBe(0);
    const done = run(ask.model, Message.ConfirmedAsk());
    expect(patches(done)).toEqual([[{ kind: 'rows:delete', ids: [rowId(1), rowId(4)] }]]);
    expect(done.model.selected).toEqual([]);
    expect(clearedDrafts(done)).toHaveLength(0);
  });

  test('TP-116/117/118/119 Set value opens on a column, a change of column clears the value, Apply writes every selected row in one patch, and a second press keeps the text', () => {
    const panel = send(selected(rowId(1), rowId(4)), Message.OpenedPanel({ panel: 'bulk' }));
    expect(panel.panel).toBe('bulk');
    expect(panel.bulk.column).toBe('name');
    const typed = send(panel, Message.ChangedBulkValue({ value: 'Shared name' }));
    expect(send(typed, Message.OpenedPanel({ panel: 'bulk' })).bulk.value).toBe('Shared name');
    expect(send(typed, Message.ChangedBulkColumn({ column: 'qty' })).bulk).toEqual({ column: 'qty', value: null });
    const applied = run(typed, Message.AppliedBulk());
    expect(patches(applied)).toHaveLength(1);
    expect(rowsWritten(applied)).toEqual([{ id: rowId(1), values: { name: 'Shared name' } }, { id: rowId(4), values: { name: 'Shared name' } }]);
    expect(applied.model.panel).toBeNull();
  });

  test('TP-118 Set value reads text through the column\'s parser, a checkbox as checked or not, and writes nothing for text a number cannot hold', () => {
    const on = (column: string, value: Parameters<typeof Message.ChangedBulkValue>[0]['value']) => send(selected(rowId(1)), Message.OpenedPanel({ panel: 'bulk' }), Message.ChangedBulkColumn({ column }), Message.ChangedBulkValue({ value }));
    expect(rowsWritten(run(on('qty', '3,5'), Message.AppliedBulk()))).toEqual([{ id: rowId(1), values: { qty: 3.5 } }]);
    expect(rowsWritten(run(on('done', true), Message.AppliedBulk()))).toEqual([{ id: rowId(1), values: { done: true } }]);
    expect(writes(run(on('qty', 'abc'), Message.AppliedBulk()))).toBe(0);
    expect(rowsWritten(run(on('status', 'Done'), Message.AppliedBulk()))).toEqual([{ id: rowId(1), values: { status: 'Done' } }]);
  });

  test('TP-120 a viewer can clear the selection and export it, and can neither delete nor set a value', () => {
    const model = send(viewer(), Message.ToggledRow({ rowId: rowId(1) }));
    expect(run(model, Message.ClickedExportSelection()).commands?.length).toBe(1);
    expect(run(model, Message.ClickedDeleteSelected()).model.ask).toBeNull();
    const bulk = send(model, Message.OpenedPanel({ panel: 'bulk' }), Message.ChangedBulkValue({ value: 'x' }));
    expect(writes(run(bulk, Message.AppliedBulk()))).toBe(0);
    expect(send(model, Message.ClearedSelection()).selected).toEqual([]);
  });
});
