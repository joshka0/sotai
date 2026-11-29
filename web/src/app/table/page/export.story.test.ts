// Update-level tests for Export, the paste preview and the table menu (TP-122 to TP-148, TP-200).
import { describe, expect, test } from 'vitest';
import { Message } from './message';
import { COLUMNS, DONE, at, clipboard, gridFocused, patches, rowId, run, send, writes } from './acceptance.steps';
import { createdRows, exports, parityModel, pasteRuns, twoViews } from './parity.steps';

const base = () => parityModel();

const viewer = () => parityModel({ canEdit: false });

const rowsWritten = (step: ReturnType<typeof run>) => patches(step).flat().flatMap(patch => patch.kind === 'rows:update' ? patch.rows : []);

const empty = () => parityModel({}, twoViews(0, { columns: [], rows: [] }));

describe('Export', () => {
  test('TP-122/123 it starts on the current view, which exports the filtered and searched rows with the shown columns, and Whole dataset exports every row and column', () => {
    expect(base().exportState.scope).toBe('view');
    const narrowed = send(base(), Message.ChangedSearch({ search: 'task 1' }), Message.ToggledColumn({ column: 'notes', visible: false }));
    const view = exports(run(narrowed, Message.RequestedExport({ format: 'csv' })))[0];
    expect((view.rows as ReadonlyArray<unknown>)).toHaveLength(narrowed.rows.length);
    expect((view.rows as ReadonlyArray<unknown>).length).toBeLessThan(30);
    expect((view.columns as ReadonlyArray<unknown>)).toHaveLength(COLUMNS.length - 1);
    const all = exports(run(send(narrowed, Message.ChangedExportScope({ scope: 'all' })), Message.RequestedExport({ format: 'json' })))[0];
    expect(all.format).toBe('json');
    expect(all.rows as ReadonlyArray<unknown>).toHaveLength(30);
    expect(all.columns as ReadonlyArray<unknown>).toHaveLength(COLUMNS.length);
  });

  test('TP-124/125 the id column is off at the start, and a choice of scope or id column stays when a format is clicked', () => {
    expect(base().exportState.includeIds).toBe(false);
    expect(exports(run(base(), Message.RequestedExport({ format: 'tsv' })))[0].includeIds).toBe(false);
    const chosen = send(base(), Message.ChangedExportScope({ scope: 'all' }), Message.ToggledIncludeIds({ on: true }));
    const step = run(chosen, Message.RequestedExport({ format: 'md' }));
    expect(exports(step)[0].includeIds).toBe(true);
    expect(step.model.exportState).toMatchObject({ scope: 'all', includeIds: true });
  });

  test('TP-127/128 one export runs at a time, a finished format is marked for a moment, and a failure shows and leaves the table alone', () => {
    const running = run(base(), Message.RequestedExport({ format: 'csv' }));
    expect(running.model.exportState.pending).toBe('csv');
    expect(exports(run(running.model, Message.RequestedExport({ format: 'json' })))).toHaveLength(0);
    const done = run(running.model, Message.FinishedExport({ format: 'csv' }));
    expect(done.model.exportState).toMatchObject({ pending: null, done: 'csv', failed: null });
    expect(done.commands).toHaveLength(1);
    const generation = done.model.exportState.generation;
    const again = send(done.model, Message.RequestedExport({ format: 'tsv' }));
    expect(send(again, Message.ClearedExportFeedback({ generation })).exportState.pending).toBe('tsv');
    expect(send(done.model, Message.ClearedExportFeedback({ generation })).exportState.done).toBeNull();
    const failed = send(running.model, Message.FailedExport({ format: 'csv' }));
    expect(failed.exportState).toMatchObject({ failed: 'csv', pending: null });
    expect(failed.rows).toEqual(base().rows);
  });

  test('TP-130 a viewer can export', () => {
    expect(exports(run(viewer(), Message.RequestedExport({ format: 'csv' })))).toHaveLength(1);
  });
});

describe('the paste preview', () => {
  const paste = (text: string, model = base()) => run(model, Message.PastedOutsideGrid({ text }));

  test('TP-131/132 two or more rows or columns open the preview, one cell does not, a viewer gets none, and a quoted cell keeps its newline, tab and quote', () => {
    expect(paste('a\tb').model.paste).not.toBeNull();
    expect(paste('a\nb').model.paste).not.toBeNull();
    expect(paste('single').model.paste).toBeNull();
    expect(paste('a\tb', viewer()).model.paste).toBeNull();
    const quoted = paste('"line one\nline\ttwo ""quoted"""\tnext\r\nsecond\tcell\r\n\r\n').model.paste;
    expect(quoted?.rows).toEqual([['line one\nline\ttwo "quoted"', 'next'], ['second', 'cell']]);
  });

  test('TP-134 the header row is on at the start, and off it the first row is data with columns named Column 1 and Column 2', () => {
    const model = paste('Name\tQty\nA\t1').model;
    expect(model.paste?.header).toBe(true);
    expect(model.paste?.inferred.map(column => column.name)).toEqual(['Name', 'Qty']);
    const off = send(model, Message.ToggledPasteHeader({ on: false }));
    expect(off.paste?.inferred.map(column => column.name)).toEqual(['Column 1', 'Column 2']);
    const step = run(send(empty(), Message.PastedOutsideGrid({ text: 'Name\tQty\nA\t1' }), Message.ToggledPasteHeader({ on: false })), Message.ConfirmedPaste());
    expect(pasteRuns(step)[0].rows).toHaveLength(2);
  });

  test('TP-135 a table with no columns creates them from the pasted rows with the types the person chose', () => {
    const preview = send(empty(), Message.PastedOutsideGrid({ text: 'Name\tQty\nA\t1\nB\t2' }));
    const guessed = preview.paste!.inferred;
    expect(guessed.map(column => column.type)).toEqual(['text', 'number']);
    const changed = send(preview, Message.ChangedPasteType({ colId: guessed[1].id, type: 'text' }));
    const step = run(changed, Message.ConfirmedPaste());
    const [call] = pasteRuns(step);
    expect((call.columns as ReadonlyArray<{ type: string }>).map(column => column.type)).toEqual(['text', 'text']);
    expect(call.rows).toEqual([['A', '1'], ['B', '2']]);
  });

  test('TP-136/137/138 a table with columns sends no schema, Append writes at once, Replace rows asks first, and a paste with no data rows writes nothing', () => {
    const preview = send(base(), Message.PastedOutsideGrid({ text: 'Name\tQty\nA\t1' }));
    const append = pasteRuns(run(preview, Message.ConfirmedPaste()))[0];
    expect(append).toMatchObject({ columns: null, mode: 'append' });
    const replace = send(preview, Message.ChangedPasteMode({ mode: 'replace' }));
    const asked = run(replace, Message.ConfirmedPaste());
    expect(pasteRuns(asked)).toHaveLength(0);
    expect(asked.model.ask).toEqual({ _tag: 'ReplaceRows' });
    const confirmed = run(asked.model, Message.ConfirmedAsk());
    expect(pasteRuns(confirmed)[0]).toMatchObject({ columns: null, mode: 'replace' });
    const headerOnly = send(base(), Message.PastedOutsideGrid({ text: 'Name\tQty' }));
    expect(pasteRuns(run(headerOnly, Message.ConfirmedPaste()))).toHaveLength(0);
  });

  test('TP-200 localized yes words pasted into a checkbox column give a checkbox, and the preview guesses a checkbox for them', () => {
    const step = run(at(base(), 2, DONE), Message.Pasted({ text: 'так\nні\nTRUE' }));
    expect(rowsWritten(step)).toEqual([{ id: rowId(2), values: { done: true } }, { id: rowId(4), values: { done: true } }]);
    const guess = send(empty(), Message.PastedOutsideGrid({ text: 'Done\nТак\nНі\nТак' }));
    expect(guess.paste?.inferred[0].type).toBe('checkbox');
  });
});

describe('the table menu', () => {
  const menu = (target: 'cell' | 'gutter' | 'head' | 'add', model = base(), rowIdValue: string | null = rowId(4), colId: string | null = 'qty') =>
    send(model, Message.OpenedTableMenu({ x: 10, y: 10, target, rowId: target === 'head' || target === 'add' ? null : rowIdValue, colId: target === 'gutter' || target === 'add' ? null : colId }));

  const pick = (model: ReturnType<typeof base>, item: string) => run(model, Message.PickedMenuItem({ item }));

  test('TP-145/50 a viewer gets no table menu, and a table with a sort gets no row insert, duplicate or delete', () => {
    expect(menu('cell', viewer()).menu).toBeNull();
    const sorted = send(base(), Message.AddedSort());
    const open = menu('cell', sorted);
    expect(open.menu).not.toBeNull();

    for (const item of ['insertBelow', 'duplicate', 'delete']) expect(writes(pick(open, item)) + createdRows(pick(open, item)).length).toBe(0);
    expect(clipboard(pick(open, 'copy'))).toHaveLength(1);
  });

  test('TP-142 Cut copies the range and clears it, Insert row below adds an empty row under the clicked row, and Duplicate row adds a copy right below', () => {
    const open = menu('cell');
    const cut = pick(open, 'cut');
    expect(clipboard(cut)).toEqual(['4']);
    expect(rowsWritten(cut)).toEqual([{ id: rowId(4), values: { qty: null } }]);
    const insert = createdRows(pick(open, 'insertBelow'));
    expect(insert).toHaveLength(1);
    expect(insert[0].at).toBe(5);
    expect((insert[0].rows as ReadonlyArray<{ name: unknown; done: unknown }>)[0]).toMatchObject({ name: null, done: false });
    const duplicate = createdRows(pick(open, 'duplicate'));
    expect(duplicate[0].at).toBe(5);
    expect((duplicate[0].rows as ReadonlyArray<{ name: string }>)[0].name).toBe('Task 4');
  });

  test('TP-141 with several rows selected, Duplicate and Delete act on the whole block', () => {
    const block = send(at(base(), 2, 0), Message.KeyPressed({ key: 'ArrowDown', shift: true, mod: false, inEditor: false }), Message.KeyPressed({ key: 'ArrowDown', shift: true, mod: false, inEditor: false }));
    const open = send(block, Message.OpenedTableMenu({ x: 5, y: 5, target: 'cell', rowId: rowId(3), colId: 'name' }));
    const del = pick(open, 'delete');
    expect(patches(del).flat()).toEqual([{ kind: 'rows:delete', ids: [rowId(2), rowId(3), rowId(4)] }]);
    const duplicate = createdRows(pick(open, 'duplicate'))[0];
    expect((duplicate.rows as ReadonlyArray<unknown>)).toHaveLength(3);
    expect(duplicate.at).toBe(5);
  });

  test('TP-143/144 Configure opens the column editor from a header, Hide hides the column, and a gutter or the add cell offers no column entries', () => {
    const head = menu('head', base(), null, 'qty');
    expect(pick(head, 'configure').model.editor?.original.id).toBe('qty');
    expect(pick(head, 'hide').model.view?.columns.hidden).toEqual(['qty']);
    expect(pick(menu('cell'), 'hide').model.view?.columns.hidden).toEqual(['qty']);

    for (const target of ['gutter', 'add'] as const) {
      const open = menu(target);
      expect(pick(open, 'hide').model.view?.columns.hidden).toEqual([]);
      expect(pick(open, 'configure').model.editor).toBeNull();
    }
  });

  test('TP-146/147/148 the menu opens with no item marked, the arrows, Home and End move the mark, Enter and Space run the item once and close the menu, and Escape and a press outside close it', () => {
    const open = menu('cell');
    const last = 6;
    expect(open.menu?.active).toBe(-1);
    expect(send(open, Message.PressedMenuKey({ key: 'ArrowDown' })).menu?.active).toBe(0);
    expect(send(open, Message.PressedMenuKey({ key: 'ArrowUp' })).menu?.active).toBe(last);
    expect(send(open, Message.PressedMenuKey({ key: 'End' })).menu?.active).toBe(last);
    expect(send(open, Message.PressedMenuKey({ key: 'ArrowDown' }), Message.PressedMenuKey({ key: 'ArrowDown' }), Message.PressedMenuKey({ key: 'Home' })).menu?.active).toBe(0);
    const onCut = send(open, Message.PressedMenuKey({ key: 'ArrowDown' }), Message.PressedMenuKey({ key: 'ArrowDown' }));

    for (const key of ['Enter', ' ']) {
      const step = run(onCut, Message.PressedMenuKey({ key }));
      expect(step.model.menu).toBeNull();
      expect(clipboard(step)).toEqual(['4']);
      expect(rowsWritten(step)).toEqual([{ id: rowId(4), values: { qty: null } }]);
    }

    expect(run(open, Message.PressedMenuKey({ key: 'Enter' })).model.menu).not.toBeNull();
    expect(writes(run(open, Message.PressedMenuKey({ key: 'Enter' })))).toBe(0);
    const escaped = run(open, Message.PressedMenuKey({ key: 'Escape' }));
    expect(escaped.model.menu).toBeNull();
    expect(gridFocused(escaped)).toBe(true);
    expect(send(open, Message.ClosedTableMenu()).menu).toBeNull();
  });
});
