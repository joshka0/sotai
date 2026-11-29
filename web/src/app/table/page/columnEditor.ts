import * as Dialog from '@foldkit/ui/dialog';
import { Command } from 'foldkit';
import type { TableCellValue, TableColumn } from '@shared/contracts';
import { defaultColumnOptions } from '@shared/tables/columnDefaults';
import { TABLE_COLORS, type TableColor } from '../../../tables/colors';
import { hasOptions, supportsMultiple } from '../../../tables/columnTypes';
import { sheetAlias } from '../../../tables/sheetAlias';
import { FocusControl } from './command';
import { Message } from './message';
import { type Editor, type EditorOption, type Model } from './model';
import { type Result, applied } from './result';

export const COLOR_GRID_COLUMNS = 7;

export const colorButtonId = (model: Pick<Model, 'key'>, key: number): string => `native-table-${model.key}-option-${key}-color`;

export const swatchId = (model: Pick<Model, 'key'>, key: number, index: number): string => `native-table-${model.key}-option-${key}-swatch-${index}`;

type ColumnType = TableColumn['type'];

const fromDialog = (commands: ReturnType<typeof Dialog.update>['commands']) => Command.mapMessages(commands, (message) => Message.GotEditorDialog({ message }));

const optionRows = (column: TableColumn): ReadonlyArray<EditorOption> =>
  (column.options ?? []).map((option, key) => ({ key, value: option.value, description: option.description ?? '', color: option.color ?? 'gray' }));

export const openEditor = (model: Model, column: TableColumn): Result => {
  const opened = Dialog.open(model.editorDialog);
  const options = optionRows(column);

  const editor: Editor = {
    formula: column.formula ?? '',
    sheets: column.sheets ?? {},
    original: column,
    name: column.name,
    type: column.type,
    description: column.description ?? '',
    multiple: column.multiple === true,
    allowCreate: column.allowCreate === true,
    time: column.time === true,
    options,
    nextKey: options.length,
    colorOpen: null,
    multipleLoss: 0,
    typeLoss: 0,
  };

  return { model: { ...model, editor, editorDialog: opened.model, panel: null }, commands: fromDialog(opened.commands) };
};

export const gotEditorDialog = (model: Model, message: Dialog.Message): Result => {
  const result = Dialog.update(model.editorDialog, message);

  return {
    model: { ...model, editorDialog: result.model, editor: result.outMessage?._tag === 'Closed' ? null : model.editor },
    commands: fromDialog(result.commands),
  };
};

const unconvertible = (type: string, value: TableCellValue | undefined): boolean => {
  if (value === null || value === undefined || value === '') return false;

  if (type === 'formula') return true;
  const text = Array.isArray(value) ? value.join(', ') : String(value);

  if (type === 'number') return Number.isNaN(Number(text.replace(',', '.')));

  if (type === 'date') return !/^\d{4}-\d{2}-\d{2}/.test(text);

  if (type === 'checkbox') return !['true', 'false', '[x]', '[ ]'].includes(text.toLowerCase());

  return false;
};

/** Counts the rows that saving would change. Runs when the type or the multiple flag changes, never while the name is typed. */
const withLosses = (model: Model, editor: Editor): Editor => {
  const rows = model.doc?.rows ?? [];
  const id = editor.original.id;
  const losingMultiple = editor.original.multiple === true && !editor.multiple;
  const typeChanged = editor.type !== editor.original.type;

  return {
    ...editor,
    multipleLoss: losingMultiple
      ? rows.filter((row) => {
          const value = row.values[id];

          return Array.isArray(value) && value.length > 1;
        }).length
      : 0,
    typeLoss: typeChanged ? rows.filter((row) => unconvertible(editor.type, row.values[id])).length : 0,
  };
};

const edit = (model: Model, change: (editor: Editor) => Editor): Result => (model.editor ? { model: { ...model, editor: change(model.editor) } } : { model });

/** A type with options keeps them, or starts from the preset (Status) or an empty list (Select) when there are none. A type without options drops them. */
export const changedEditorField = (model: Model, field: 'name' | 'type' | 'description' | 'formula', text: string): Result => {
  if (field !== 'type') return edit(model, (editor) => ({ ...editor, [field]: text }));

  return edit(model, (editor) => {
    const type = text as ColumnType;
    const kept = editor.options.length > 0 ? editor.options : optionRows({ ...editor.original, options: defaultColumnOptions(type) });

    return withLosses(model, {
      ...editor,
      type,
      options: hasOptions(type) ? kept : [],
      multiple: supportsMultiple(type) ? editor.multiple : false,
      colorOpen: null,
      nextKey: Math.max(editor.nextKey, kept.length),
    });
  });
};

const appended = (formula: string, text: string): string => (formula === '' || formula.endsWith(' ') ? `${formula}${text}` : `${formula} ${text}`);

export const insertedFormulaText = (model: Model, text: string): Result => edit(model, (editor) => ({ ...editor, formula: appended(editor.formula, text) }));

/** A sheet keeps its alias, and its page id is the reference: renaming the page does not break the formula. */
export const insertedFormulaSheet = (model: Model, id: string, title: string): Result =>
  edit(model, (editor) => {
    const existing = Object.keys(editor.sheets).find((alias) => editor.sheets[alias] === id);
    const alias = existing ?? sheetAlias(title, editor.sheets);

    return { ...editor, sheets: { ...editor.sheets, [alias]: id }, formula: appended(editor.formula, `sheets.${alias}`) };
  });

export const toggledEditorFlag = (model: Model, flag: 'multiple' | 'allowCreate' | 'time', on: boolean): Result =>
  edit(model, (editor) => withLosses(model, { ...editor, [flag]: on }));

export const changedOptionField = (model: Model, key: number, field: 'value' | 'description', text: string): Result =>
  edit(model, (editor) => ({ ...editor, options: editor.options.map((option) => (option.key === key ? { ...option, [field]: text } : option)) }));

export const addedOption = (model: Model): Result =>
  edit(model, (editor) => ({
    ...editor,
    options: [...editor.options, { key: editor.nextKey, value: '', description: '', color: 'gray' }],
    nextKey: editor.nextKey + 1,
  }));

export const removedOption = (model: Model, key: number): Result =>
  edit(model, (editor) => ({
    ...editor,
    options: editor.options.filter((option) => option.key !== key),
    colorOpen: editor.colorOpen?.key === key ? null : editor.colorOpen,
  }));

const colorIndex = (editor: Editor, key: number): number =>
  Math.max(0, TABLE_COLORS.indexOf(editor.options.find((option) => option.key === key)?.color ?? 'gray'));

/** Opens the swatch grid on the option's own colour, or closes it when it is open. */
export const toggledColorGrid = (model: Model, key: number): Result => {
  const editor = model.editor;

  if (!editor) return { model };

  if (editor.colorOpen?.key === key) return { model: { ...model, editor: { ...editor, colorOpen: null } } };
  const index = colorIndex(editor, key);

  return { model: { ...model, editor: { ...editor, colorOpen: { key, index } } }, commands: [FocusControl({ id: swatchId(model, key, index) })] };
};

/** The arrow keys move over the grid and stop at its edges. */
export const movedColor = (model: Model, key: number, delta: number): Result => {
  const open = model.editor?.colorOpen;
  const target = open ? open.index + delta : -1;

  if (!model.editor || !open || open.key !== key || target < 0 || target >= TABLE_COLORS.length) return { model };

  return {
    model: { ...model, editor: { ...model.editor, colorOpen: { key, index: target } } },
    commands: [FocusControl({ id: swatchId(model, key, target) })],
  };
};

export const pickedColor = (model: Model, key: number, color: TableColor): Result => {
  const editor = model.editor;

  if (!editor) return { model };

  return {
    model: { ...model, editor: { ...editor, colorOpen: null, options: editor.options.map((option) => (option.key === key ? { ...option, color } : option)) } },
    commands: [FocusControl({ id: colorButtonId(model, key) })],
  };
};

/** One update for the column: the trimmed name, the type, the hint (empty means none) and the settings that fit the type. */
export const savedEditor = (model: Model): Result => {
  const editor = model.editor;

  if (!editor || !model.canEdit || editor.name.trim() === '') return { model };
  const type = editor.type as ColumnType;

  const patch: Partial<TableColumn> = {
    name: editor.name.trim(),
    type,
    description: editor.description.trim() === '' ? undefined : editor.description.trim(),
    align: editor.original.align,
    multiple: supportsMultiple(type) ? editor.multiple : undefined,
    allowCreate: type === 'select' ? editor.allowCreate : undefined,
    precision: type === 'number' ? editor.original.precision : undefined,
    time: type === 'date' ? editor.time : undefined,
    formula: type === 'formula' ? editor.formula : undefined,
    sheets: type === 'formula' ? editor.sheets : undefined,
    options: hasOptions(type)
      ? editor.options.map((option) => ({
          value: option.value,
          color: option.color,
          ...(option.description === '' ? {} : { description: option.description }),
        }))
      : undefined,
  };

  const written = applied(model, [{ kind: 'columns:update', id: editor.original.id, patch }]);
  const closed = Dialog.close(model.editorDialog);

  return { model: { ...written.model, editorDialog: closed.model }, commands: [...(written.commands ?? []), ...fromDialog(closed.commands)] };
};
