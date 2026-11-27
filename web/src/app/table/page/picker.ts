import type { TableCellValue, TableColumn } from '@shared/contracts';
import { foldText } from '../../../tables/core';
import type { TableColor } from '../../../tables/colors';
import { optionValues } from '../grid/cells';
import { CreateOptions, FocusControl } from './command';
import { setRuleValue } from './filterPanel';
import { type Model, type Picker, type PickerTarget } from './model';
import { pickerInputId } from './panel';
import { type Result } from './result';
import { writeField } from './rowPanel';

export type PickerChoice = Readonly<{ value: string; orphan: boolean; color: TableColor | undefined; description: string | undefined }>;

const asList = (value: unknown): ReadonlyArray<string> =>
  Array.isArray(value) ? value.map(String) : value === null || value === undefined || value === '' ? [] : [String(value)];

/** The column a picker fills and the values it holds now. A filter rule always takes several values and never creates one. */
export const pickerSubject = (model: Model, target: PickerTarget): Readonly<{ column: TableColumn; held: ReadonlyArray<string> }> | null => {
  const columns = model.doc?.columns ?? [];

  if (target._tag === 'Rule') {
    const rule = model.view?.filter.rules[target.index];
    const column = rule && (columns.find(item => item.id === rule.column) ?? columns[0]);

    return rule && column ? { column: { ...column, multiple: true, allowCreate: false }, held: asList(rule.value) } : null;
  }

  if (target._tag === 'Field') {
    const column = columns.find(item => item.id === target.colId);
    const row = model.doc?.rows.find(item => item.id === model.openRow);

    return column && row ? { column, held: asList(row.values[column.id]) } : null;
  }

  const column = columns.find(item => item.id === model.bulk.column);

  return column ? { column, held: asList(model.bulk.value) } : null;
};

/** The options of the column, or the people for a person column. A value held that the list lost comes first, marked. */
export const pickerChoices = (model: Model, picker: Picker): ReadonlyArray<PickerChoice> => {
  const subject = pickerSubject(model, picker.target);

  if (!subject) return [];
  const { column, held } = subject;

  const known: ReadonlyArray<PickerChoice> = column.type === 'user'
    ? optionValues(column, model.mentionable).map(value => ({ value, orphan: false, color: undefined, description: undefined }))
    : (column.options ?? []).map(option => ({ value: option.value, orphan: false, color: option.color, description: option.description }));

  const orphans: ReadonlyArray<PickerChoice> = held.filter(item => !known.some(choice => choice.value === item)).map(value => ({ value, orphan: true, color: undefined, description: undefined }));
  const all = [...orphans, ...known];
  const needle = foldText(picker.query.trim());

  return needle === '' ? all : all.filter(choice => foldText(choice.value).includes(needle));
};

/** A typed value with no option of that name can be created when the column allows it, from the row panel. */
export const canCreate = (model: Model, picker: Picker): boolean => {
  const subject = pickerSubject(model, picker.target);
  const query = picker.query.trim();

  if (picker.target._tag !== 'Field' || !subject || subject.column.allowCreate !== true || query === '') return false;
  const exists = [...(subject.column.options ?? []).map(option => option.value), ...subject.held].some(value => foldText(value) === foldText(query));

  return !exists;
};

export const openedPicker = (model: Model, target: PickerTarget): Result =>
  ({ model: { ...model, picker: { target, query: '', active: 0 } }, commands: [FocusControl({ id: pickerInputId(model) })] });

export const changedPickerQuery = (model: Model, query: string): Result =>
  model.picker ? { model: { ...model, picker: { ...model.picker, query, active: 0 } } } : { model };

export const movedPicker = (model: Model, delta: number): Result => {
  const picker = model.picker;
  const count = picker ? pickerChoices(model, picker).length : 0;

  return picker && count > 0 ? { model: { ...model, picker: { ...picker, active: (picker.active + delta + count) % count } } } : { model };
};

const write = (model: Model, target: PickerTarget, value: TableCellValue): Result => {
  if (target._tag === 'Rule') return setRuleValue(model, target.index, value);

  if (target._tag === 'Field') return writeField(model, target.colId, value);

  return { model: { ...model, bulk: { ...model.bulk, value } } };
};

/**
 * A single-value picker picks the value and closes, and a pick of the chosen value clears it.
 * A multi-value picker adds or removes the value and stays open.
 */
export const toggledPickerValue = (model: Model, value: string): Result => {
  const picker = model.picker;
  const subject = picker && pickerSubject(model, picker.target);

  if (!picker || !subject) return { model };
  const { column, held } = subject;

  if (column.multiple === true) {
    const next = held.includes(value) ? held.filter(item => item !== value) : [...held, value];

    return write(model, picker.target, picker.target._tag === 'Rule' ? [...next] : next.length === 0 ? null : [...next]);
  }

  const result = write(model, picker.target, held.includes(value) ? null : value);

  return { ...result, model: { ...result.model, picker: null } };
};

export const createdPickerValue = (model: Model): Result => {
  const picker = model.picker;
  const subject = picker && pickerSubject(model, picker.target);

  if (!picker || !subject || !canCreate(model, picker)) return { model };
  const value = picker.query.trim();
  const { column, held } = subject;
  const written = write(model, picker.target, column.multiple === true ? [...held, value] : value);
  const open = column.multiple === true ? { ...picker, query: '', active: 0 } : null;

  return { model: { ...written.model, picker: open }, commands: [CreateOptions({ key: model.key, column, values: [value] }), ...(written.commands ?? [])] };
};

export const addedToList = (model: Model, value: string): Result => {
  const subject = model.picker && pickerSubject(model, model.picker.target);

  return subject && model.picker?.target._tag === 'Field' ? { model, commands: [CreateOptions({ key: model.key, column: subject.column, values: [value] })] } : { model };
};

/** Enter creates the typed value when it is new and allowed, and otherwise picks the highlighted match. */
export const pickedHighlighted = (model: Model): Result => {
  const picker = model.picker;

  if (!picker) return { model };

  if (canCreate(model, picker)) return createdPickerValue(model);
  const choice = pickerChoices(model, picker)[picker.active];

  return choice ? toggledPickerValue(model, choice.value) : { model };
};
