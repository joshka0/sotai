import type { TableCellValue, TableColumn, TableDoc, TableRow } from '@shared/contracts';
import { formatCellText, joinLabels, parseCellText, splitLabels } from '../../../tables/core';
import { parseClipboardGrid } from '../../../tables/clipboard';
import { parseLink } from '../../../tables/linkValue';
import { makeEmptyRow } from '../../../tables/patch';
import type { TablePatch } from '../../../tables/types';

export type RowValues = Readonly<Record<string, TableCellValue>>;

export type CellRect = Readonly<{ top: number; bottom: number; left: number; right: number }>;

const same = (left: TableCellValue | undefined, right: TableCellValue | undefined): boolean =>
  JSON.stringify(left ?? null) === JSON.stringify(right ?? null);

export const cellValue = (row: TableRow, column: TableColumn): TableCellValue => (row.values[column.id] ?? null) as TableCellValue;

export const editable = (column: TableColumn): boolean => column.type !== 'checkbox' && column.type !== 'formula';

export const hasOptions = (column: TableColumn): boolean => column.type === 'select' || column.type === 'status' || column.type === 'user';

export const emptyValue = (column: TableColumn): TableCellValue => column.type === 'checkbox' ? false : null;

/** The address a link cell may open: only http and https, so a stored `javascript:` value stays plain text. */
export const safeUrl = (raw: string): string | null => {
  const { url } = parseLink(raw);

  try {
    const parsed = new URL(url);

    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? url : null;
  } catch { return null; }
};

export const draftFor = (column: TableColumn, value: TableCellValue): string => {
  return formatCellText(column, value);
};

export const optionValues = (column: TableColumn, mentionable: ReadonlyArray<string>): ReadonlyArray<string> =>
  column.type === 'user' ? mentionable : (column.options ?? []).map(option => option.value);

const DATE = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/;

const validDate = (text: string, withTime: boolean): boolean => {
  const match = DATE.exec(text);

  if (!match || (match[4] !== undefined) !== withTime) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  const clockValid = !withTime || (Number(match[4]) < 24 && Number(match[5]) < 60);

  return clockValid && date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

export type Commit = Readonly<{ value: TableCellValue; created: ReadonlyArray<string> }> | null;

/** The value a draft becomes, or null to keep the old value: a draft that cannot parse never overwrites data. */
export const commitValue = (column: TableColumn, draft: string, mentionable: ReadonlyArray<string>): Commit => {
  const text = draft.trim();

  if (text === '') return { value: null, created: [] };

  if (column.type === 'date') {
    const normal = text.replace(' ', 'T');

    return validDate(normal, column.time === true) ? { value: parseCellText(column, normal), created: [] } : null;
  }

  if (column.type === 'number') {
    if (text === '-') return { value: null, created: [] };
    const value = parseCellText(column, text);

    return value === null ? null : { value, created: [] };
  }

  if (!hasOptions(column)) return { value: parseCellText(column, draft), created: [] };
  const known = optionValues(column, mentionable);
  const canonical = (label: string) => known.find(option => option.toLowerCase() === label.toLowerCase()) ?? label;
  const labels = splitLabels(text.replace(/^@/, '')).map(canonical);
  const missing = labels.filter(label => !known.includes(label));
  const creatable = column.type === 'select' && column.allowCreate === true;

  if (missing.length > 0 && column.type !== 'user' && !creatable) return null;

  return { value: parseCellText(column, joinLabels(labels)), created: column.type === 'select' ? missing : [] };
};

/** A multi-value pick adds to or removes from the labels. A fragment still being typed is not a label. */
export const pickLabel = (column: TableColumn, draft: string, value: string, mentionable: ReadonlyArray<string>): string => {
  if (column.multiple !== true) return value;
  const known = optionValues(column, mentionable);
  const labels = splitLabels(draft).filter(label => known.includes(label));

  return joinLabels(labels.includes(value) ? labels.filter(label => label !== value) : [...labels, value]);
};

export const updatePatch = (changes: ReadonlyArray<Readonly<{ id: string; values: RowValues }>>): ReadonlyArray<TablePatch> =>
  changes.length === 0 ? [] : [{ kind: 'rows:update', rows: changes.map(change => ({ id: change.id, values: { ...change.values } })) }];

export const clearRange = (rows: ReadonlyArray<TableRow>, columns: ReadonlyArray<TableColumn>, rect: CellRect): ReadonlyArray<TablePatch> => {
  const changes: Array<{ id: string; values: RowValues }> = [];

  for (let index = rect.top; index <= rect.bottom; index += 1) {
    const row = rows[index];

    if (!row) continue;
    const values: Record<string, TableCellValue> = {};

    for (const column of columns.slice(rect.left, rect.right + 1)) {
      if (column.type === 'formula') continue;

      if (!same(cellValue(row, column), emptyValue(column))) values[column.id] = emptyValue(column);
    }

    if (Object.keys(values).length > 0) changes.push({ id: row.id, values });
  }

  return updatePatch(changes);
};

const quoteField = (text: string): string => /[\t\n\r"]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;

export const rangeText = (rows: ReadonlyArray<TableRow>, columns: ReadonlyArray<TableColumn>, rect: CellRect): string => {
  const lines: Array<string> = [];

  for (let index = rect.top; index <= rect.bottom; index += 1) {
    const row = rows[index];

    if (row) lines.push(columns.slice(rect.left, rect.right + 1).map(column => quoteField(formatCellText(column, cellValue(row, column)))).join('\t'));
  }

  return lines.join('\n');
};

export type PasteResult = Readonly<{ patches: ReadonlyArray<TablePatch>; created: ReadonlyArray<RowValues> }>;

/** A paste from one cell: updates existing rows in one patch, and returns the values of the rows it must create. */
export const pasteAt = (
  doc: TableDoc, rows: ReadonlyArray<TableRow>, columns: ReadonlyArray<TableColumn>, top: number, left: number, text: string, mayCreate: boolean,
): PasteResult => {
  const changes: Array<{ id: string; values: RowValues }> = [];
  const created: Array<RowValues> = [];
  parseClipboardGrid(text).forEach((line, offset) => {
    const row = rows[top + offset];

    if (!row && !mayCreate) return;
    const base = row ?? makeEmptyRow(doc, '');
    const values: Record<string, TableCellValue> = {};
    line.forEach((field, fieldOffset) => {
      const column = columns[left + fieldOffset];

      if (!column || column.type === 'formula') return;
      const value = parseCellText(column, field);

      if (column.type === 'number' && value === null && field.trim() !== '') return;

      if (!same(cellValue(base, column), value)) values[column.id] = value;
    });

    if (row) { if (Object.keys(values).length > 0) changes.push({ id: row.id, values }); }
    else created.push({ ...base.values, ...values });
  });

  return { patches: updatePatch(changes), created };
};
