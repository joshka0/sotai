import type { TableColumn } from '@shared/contracts';
import type { TableCellValue } from '@shared/contracts';
import type { TableColor } from '../../../tables/colors';
import { foldText, splitLabels } from '../../../tables/core';
import { clearRange, cellValue, commitValue, draftFor, editable, hasOptions, optionValues, pickLabel, updatePatch } from '../grid/cells';
import { CreateOptions, FocusEditor, Redo, Undo } from './command';
import { editorId } from './ids';
import { type Cell, type Model, rowIndex, selectionRect } from './model';
import { cellAt, moveByKey, moveDownFrom, moveFocus } from './navigate';
import { type Result, applied, chain, withFocus } from './result';

export const columnOf = (model: Model, colId: string): TableColumn | undefined => model.columns.find(column => column.id === colId);

export const startEdit = (model: Model, cell: Cell, typed: string | null): Result => {
  const column = columnOf(model, cell.colId);
  const row = model.rows[rowIndex(model.rows, cell.rowId)];

  if (!model.canEdit || !column || !row || !editable(column)) return { model };
  const draft = typed ?? draftFor(column, cellValue(row, column));
  const known = hasOptions(column) ? optionValues(column, model.mentionable) : [];
  const optionIndex = typed === null ? Math.max(0, known.indexOf(draft)) : 0;

  return { model: { ...model, active: cell, range: null, edit: { ...cell, draft, optionIndex, moved: false } },
    commands: [FocusEditor({ id: editorId(model), select: typed === null && column.type !== 'longtext' })] };
};

/** Ends an edit by row id, so a row that moved still gets its value, and a deleted row gets none. */
export const commit = (model: Model): Result => {
  const edit = model.edit;

  if (!edit) return { model };
  const closed = { ...model, edit: null };
  const column = columnOf(model, edit.colId);
  const row = model.doc?.rows.find(item => item.id === edit.rowId);
  const result = column && row ? commitValue(column, edit.draft, model.mentionable) : null;

  if (!column || !row || !result) return { model: closed };
  const options = result.created.length > 0 ? [CreateOptions({ key: model.key, column, values: result.created })] : [];
  const changed = JSON.stringify(cellValue(row, column)) !== JSON.stringify(result.value);
  const written = applied(closed, changed ? updatePatch([{ id: row.id, values: { [column.id]: result.value } }]) : []);

  return { model: written.model, commands: [...options, ...(written.commands ?? [])] };
};


export type OptionChoice = Readonly<{ value: string; orphan: boolean; color: TableColor | undefined; description: string | undefined }>;

const heldLabels = (value: TableCellValue): ReadonlyArray<string> =>
  Array.isArray(value) ? value.map(String) : value === null || value === '' ? [] : [String(value)];

/**
 * The options an open option editor lists: a stored value the column's list lost first, marked; then the options
 * whose name holds the typed text, ignoring case and diacritics. Until the text changes, every option shows.
 */
export const optionChoices = (model: Model): ReadonlyArray<OptionChoice> => {
  const edit = model.edit;
  const column = edit && columnOf(model, edit.colId);

  if (!edit || !column || !hasOptions(column)) return [];

  const known: ReadonlyArray<OptionChoice> = column.type === 'user'
    ? optionValues(column, model.mentionable).map(value => ({ value, orphan: false, color: undefined, description: undefined }))
    : (column.options ?? []).map(option => ({ value: option.value, orphan: false, color: option.color, description: option.description }));

  const row = model.doc?.rows.find(item => item.id === edit.rowId);

  const orphans: ReadonlyArray<OptionChoice> = row && column.type !== 'user'
    ? heldLabels(cellValue(row, column)).filter(label => !known.some(choice => choice.value === label)).map(value => ({ value, orphan: true, color: undefined, description: undefined })) : [];

  const all = [...orphans, ...known];

  if (row && edit.draft === draftFor(column, cellValue(row, column))) return all;
  const needle = foldText((column.multiple === true ? splitLabels(edit.draft).at(-1) ?? '' : edit.draft).trim());

  return all.filter(choice => foldText(choice.value).includes(needle));
};

export const matchingOptions = (model: Model): ReadonlyArray<string> => optionChoices(model).map(choice => choice.value);

/** A typed value that no option is named is offered as a new option, when the column allows it. */
export const typedNewOption = (model: Model): string | null => {
  const edit = model.edit;
  const column = edit && columnOf(model, edit.colId);

  if (!edit || !column || column.type !== 'select' || column.allowCreate !== true) return null;
  const typed = (column.multiple === true ? splitLabels(edit.draft).at(-1) ?? '' : edit.draft).trim();
  const exists = (column.options ?? []).some(option => foldText(option.value) === foldText(typed));

  return typed === '' || exists ? null : typed;
};

export const toggleCheckbox = (model: Model, cell: Cell): Result => {
  const column = columnOf(model, cell.colId);
  const row = model.rows[rowIndex(model.rows, cell.rowId)];

  if (!model.canEdit || !column || !row || column.type !== 'checkbox') return { model };

  return applied(model, updatePatch([{ id: row.id, values: { [column.id]: cellValue(row, column) !== true } }]));
};

export const keyInEdit = (model: Model, key: string, shift: boolean, mod = false): Result => {
  const edit = model.edit;

  if (!edit) return { model };
  const longText = columnOf(model, edit.colId)?.type === 'longtext';

  // In a long text box Enter adds a line, and Cmd or Ctrl+Enter finishes the edit where it is.
  if (longText && key === 'Enter') return mod ? withFocus(commit(model)) : { model: { ...model, edit: { ...edit, draft: `${edit.draft}\n` } } };
  const options = matchingOptions(model);

  if (key === 'ArrowDown' || key === 'ArrowUp') {
    const delta = key === 'ArrowDown' ? 1 : -1;
    const optionIndex = options.length === 0 ? 0 : (edit.optionIndex + delta + options.length) % options.length;

    return { model: { ...model, edit: { ...edit, optionIndex, moved: true } } };
  }

  if (key === 'Escape') return withFocus({ model: { ...model, edit: null } });
  const chosen = options[edit.optionIndex];
  const column = columnOf(model, edit.colId);
  const singleTyped = column?.multiple !== true && edit.draft.trim() !== '';
  const useOption = key === 'Enter' && column && hasOptions(column) && chosen !== undefined && (edit.moved || (singleTyped && typedNewOption(model) === null));
  const committed = commit(useOption ? { ...model, edit: { ...edit, draft: pickLabel(column, edit.draft, chosen, model.mentionable) } } : model);

  if (key === 'Enter') return withFocus(chain(committed, next => moveFocus(next, moveDownFrom(next, edit), false)));

  if (key === 'Tab') return withFocus(chain(committed, next => moveByKey({ ...next, active: { rowId: edit.rowId, colId: edit.colId } }, 'Tab', shift, false) ?? { model: next }));

  return committed;
};

export const keyInGrid = (model: Model, key: string, shift: boolean, mod: boolean): Result => {
  if (mod && key.toLowerCase() === 'a') {
    const first = cellAt(model, 0, 0);
    const last = cellAt(model, model.rows.length - 1, model.columns.length - 1);

    return first && last ? { model: { ...model, active: model.active ?? first, range: { anchor: first, focus: last } } } : { model };
  }

  if (mod && key.toLowerCase() === 'z') {
    if (!model.canEdit) return { model };

    return { model, commands: [shift ? Redo({ key: model.key }) : Undo({ key: model.key })] };
  }

  if (!model.active) {
    const first = cellAt(model, 0, 0);

    return first && key.startsWith('Arrow') ? moveFocus(model, first, false) : { model };
  }

  if (key === 'Escape') return { model: { ...model, range: null } };

  if (key === 'Enter' || key === 'F2') return startEdit(model, model.active, null);

  if (key === ' ') return columnOf(model, model.active.colId)?.type === 'checkbox' ? toggleCheckbox(model, model.active) : startEdit(model, model.active, ' ');

  if (key === 'Delete' || key === 'Backspace') {
    const rect = selectionRect(model);

    return model.canEdit && rect ? applied(model, clearRange(model.rows, model.columns, rect)) : { model };
  }

  const moved = moveByKey(model, key, shift, mod);

  if (moved) return moved;

  return key.length === 1 ? startEdit(model, model.active, key) : { model };
};
