import { Option } from 'effect';
import { type Html } from 'foldkit/html';
import type { TableCellValue, TableColumn } from '@shared/contracts';
import { cellToText } from '../../../tables/core';
import { parseLink, serializeLink } from '../../../tables/linkValue';
import { button } from '../../fk/kit/button';
import { chip } from './chips';
import { icon } from './icons';
import { rowPanelId } from './ids';
import { Message } from './message';
import { type Model, rowIndex } from './model';
import { fieldButtonId } from './panel';
import { pickerView } from './pickerView';
import { type H, type Translate } from './viewTypes';

const FIELD_CLASS = 'kit-well w-full px-2 py-1.5 text-sm disabled:opacity-60';

const label = (h: H, column: TableColumn): Html => h.span([h.Class('flex items-center gap-1 text-xs text-muted')], [
  h.span([], [icon(h, column.type, 13)]), h.span([h.Class('truncate')], [column.name]),
]);

const asList = (value: TableCellValue): ReadonlyArray<string> =>
  Array.isArray(value) ? value : value === null || value === '' ? [] : [cellToText(value)];

const field = (h: H, model: Model, t: Translate, column: TableColumn, value: TableCellValue): Html => {
  const disabled = !model.canEdit;
  const set = (next: TableCellValue) => Message.ChangedField({ colId: column.id, value: next });

  const body = ((): Html | ReadonlyArray<Html | null> => {
    if (column.type === 'formula') return h.p([h.Class('px-2 py-1.5 text-sm text-foreground')], [cellToText(value)]);

    if (column.type === 'checkbox') {
      return h.input([h.Type('checkbox'), h.Checked(value === true), h.Disabled(disabled), h.AriaLabel(column.name), h.Class('size-4'), h.OnChange(() => set(value !== true))]);
    }

    if (column.type === 'select' || column.type === 'status' || column.type === 'user') {
      const items = asList(value);

      return [
        h.button([
          h.Id(fieldButtonId(model, column.id)), h.Type('button'), h.Disabled(disabled), h.AriaExpanded(model.picker?.target._tag === 'Field' && model.picker.target.colId === column.id),
          h.Class(`${FIELD_CLASS} flex flex-wrap items-center gap-1 text-left`), h.OnClick(Message.OpenedPicker({ target: { _tag: 'Field', colId: column.id } })),
        ], items.length === 0 ? [h.span([h.Class('text-muted')], [t('row.pick')])] : items.map(item => chip(h, column, item, t('cell.outOfList')))),
        pickerView(h, model, t, { _tag: 'Field', colId: column.id }),
      ];
    }

    if (column.type === 'longtext') {
      return h.textarea([h.Rows(5), h.Disabled(disabled), h.Value(cellToText(value)), h.AriaLabel(column.name), h.Class(FIELD_CLASS), h.OnInput(text => set(text === '' ? null : text))]);
    }

    if (column.type === 'link') {
      const { label: text, url } = parseLink(cellToText(value));

      return [
        h.input([h.Type('text'), h.Disabled(disabled), h.Value(url), h.Placeholder('https://'), h.AriaLabel(t('cell.linkUrl')), h.Class(FIELD_CLASS), h.OnInput(next => set(serializeLink(text, next)))]),
        h.input([h.Type('text'), h.Disabled(disabled), h.Value(text), h.Placeholder(t('cell.linkLabel')), h.AriaLabel(t('cell.linkLabel')), h.Class(FIELD_CLASS), h.OnInput(next => set(serializeLink(next, url)))]),
      ];
    }

    if (column.type === 'number') {
      const number = Number(cellToText(value));
      const shown = model.fieldText?.colId === column.id ? model.fieldText.text : cellToText(value) === '' || Number.isNaN(number) ? '' : String(number);

      return h.input([
        h.Type('text'), h.Attribute('inputmode', 'decimal'), h.Disabled(disabled), h.Value(shown), h.AriaLabel(column.name), h.Class(`${FIELD_CLASS} text-right tabular-nums`),
        h.OnInput(text => Message.ChangedFieldText({ colId: column.id, text })), h.OnBlur(Message.BlurredFieldText()),
      ]);
    }

    if (column.type === 'date') {
      return h.input([h.Type(column.time === true ? 'datetime-local' : 'date'), h.Disabled(disabled), h.Value(cellToText(value)), h.AriaLabel(column.name), h.Class(FIELD_CLASS), h.OnInput(text => set(text === '' ? null : text))]);
    }

    return h.input([h.Type('text'), h.Disabled(disabled), h.Value(cellToText(value)), h.AriaLabel(column.name), h.Class(FIELD_CLASS), h.OnInput(text => set(text === '' ? null : text))]);
  })();

  return h.div([h.Key(column.id), h.Class('flex flex-col gap-1')], [label(h, column), ...(Array.isArray(body) ? body : [body])]);
};

/** The row panel: every column of the table with its value, the row's place in the view, and the row id at the bottom. */
export const rowPanel = (h: H, model: Model, t: Translate): Html | null => {
  const rowId = model.openRow;
  const row = rowId === null ? undefined : model.rows[rowIndex(model.rows, rowId)];
  const doc = model.doc;

  if (!row || !doc) return null;
  const index = rowIndex(model.rows, row.id);
  const total = model.rows.length;

  return h.aside([
    h.Key('row-panel'), h.Id(rowPanelId(model)), h.Role('dialog'), h.AriaLabel(t('row.panel')), h.Tabindex(-1),
    h.Class(model.phone ? 'fixed inset-0 z-[60] flex flex-col bg-surface outline-none' : 'flex w-80 shrink-0 flex-col border-l border-border bg-surface outline-none'),
    h.OnKeyDownPreventDefault(key => key === 'Escape' ? Option.some(Message.PressedEscapeInRow()) : Option.none()),
  ], [
    h.header([h.Class('flex items-center gap-1 border-b border-border px-3 py-2')], [
      h.p([h.Class('min-w-0 flex-1 truncate text-xs text-muted')], [t('row.counter', { index: index + 1, total })]),
      button(h, { size: 'sm', variant: 'ghost', isIconOnly: true, isDisabled: index <= 0, onClick: Message.NavigatedRow({ delta: -1 }), attributes: [h.AriaLabel(t('row.previous'))] }, [icon(h, 'up', 14)]),
      button(h, { size: 'sm', variant: 'ghost', isIconOnly: true, isDisabled: index >= total - 1, onClick: Message.NavigatedRow({ delta: 1 }), attributes: [h.AriaLabel(t('row.next'))] }, [icon(h, 'down', 14)]),
      button(h, { size: 'sm', variant: 'ghost', isIconOnly: true, onClick: Message.CopiedRowLink(), attributes: [h.AriaLabel(t('row.copyLink'))] }, [icon(h, 'link2', 14)]),
      button(h, { size: 'sm', variant: 'ghost', isIconOnly: true, onClick: Message.ClosedRow(), attributes: [h.AriaLabel(t('common.close'))] }, [icon(h, 'close', 14)]),
    ]),
    h.div([h.Class('flex-1 overflow-y-auto p-3')], [h.div([h.Class('flex flex-col gap-3')], doc.columns.map(column => field(h, model, t, column, (row.values[column.id] ?? null) as TableCellValue)))]),
    h.footer([h.Class('border-t border-border px-3 py-1.5 text-[11px] text-muted')], ['id: ', h.code([], [row.id])]),
  ]);
};
