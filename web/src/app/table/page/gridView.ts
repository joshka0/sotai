import { isFormulaError } from '@shared/tables/formula';
import { createKeyedLazy, type Html } from 'foldkit/html';
import type { TableColumn, TableRow } from '@shared/contracts';
import { cellToText, formatCellText } from '../../../tables/core';
import { parseLink } from '../../../tables/linkValue';
import { ROW_HEIGHT_PX } from '../../../tables/types';
import { button } from '../../fk/kit/button';
import { cellValue, hasOptions, safeUrl } from '../grid/cells';
import { ADD_COLUMN_PX, type ColumnBox, GUTTER_PX, HEADER_PX, columnInWindow, rowWindow } from '../grid/layout';
import { ADD_ROW_LINE_PX } from '../../../tables/gridHeight';
import { addColumnButton, addColumnPanel } from './addColumn';
import { headerCell } from './columnHeaderView';
import { addRowLine } from './gridHeightView';
import { GridEvents } from './events';
import { Message } from './message';
import { type Edit, type Model, columnIndex, rowIndex, selectionRect } from './model';
import { type H, type Translate } from './viewTypes';
import { editorId, gridId, scrollerId } from './ids';
import { type OptionChoice, optionChoices, typedNewOption } from './editing';
import { type CellLabels, cellLabels } from './cellLabels';
import { chip } from './chips';
import { icon } from './icons';
import { swatchClass } from '../../../tables/colors';
import type { TableColor } from '../../../tables/colors';

const highlighted = (h: H, text: string, search: string): ReadonlyArray<Html | string> => {
  const needle = search.trim().toLowerCase();
  const at = needle === '' ? -1 : text.toLowerCase().indexOf(needle);

  if (at < 0) return [text];

  return [text.slice(0, at), h.mark([h.Class('fk-grid__match')], [text.slice(at, at + needle.length)]), text.slice(at + needle.length)];
};

const LINES: Readonly<Record<number, number>> = { 32: 1, 44: 2, 64: 3 };

const readView = (h: H, column: TableColumn, row: TableRow, search: string, labels: CellLabels, height: number, active: boolean): Html => {
  const value = cellValue(row, column);

  if (column.type === 'checkbox') {
    return h.input([
      h.Type('checkbox'), h.Checked(value === true), h.Tabindex(-1), h.Readonly(true), h.DataAttribute('grid-check', ''), h.AriaLabel(column.name),
      h.Title(value === true ? labels.checked : labels.unchecked), h.Class('fk-grid__check'),
    ]);
  }

  if (hasOptions(column)) {
    const values = Array.isArray(value) ? value.map(String) : value === null || value === '' ? [] : [String(value)];

    return h.span([h.Class('fk-grid__text flex items-center gap-1')], values.map(item => chip(h, column, item, labels.outOfList, highlighted(h, item, search))));
  }

  if (column.type === 'link') {
    const raw = cellToText(value);
    const { label, url } = parseLink(raw);
    const safe = safeUrl(raw);

    return safe
      ? h.a([
        h.Href(safe), h.Target('_blank'), h.Rel('noreferrer noopener'), h.Title(safe), h.DataAttribute('grid-control', ''), h.Class('fk-grid__text flex items-center gap-1 text-accent'),
      ], [...highlighted(h, label || url, search), icon(h, 'external', 11, 'ml-auto shrink-0 text-muted')])
      : h.span([h.Class('fk-grid__text')], highlighted(h, label || url, search));
  }

  if (column.type === 'formula' && isFormulaError(value)) {
    return h.span([h.Class('fk-grid__text text-danger'), h.Title(labels.formulaError(value))], [value]);
  }

  const align = column.align === 'right' || (column.type === 'number' && !column.align) ? ' text-right' : column.align === 'center' ? ' text-center' : '';

  if (column.type === 'longtext') {
    const text = formatCellText(column, value);

    return h.span([h.Class(`fk-grid__longtext${align}`), h.Style({ WebkitLineClamp: String(LINES[height] ?? 1) })],
      text === '' && active ? [h.span([h.Class('text-muted')], [labels.editHint])] : highlighted(h, text, search));
  }

  return h.span([h.Class(`fk-grid__text${align}${column.type === 'number' ? ' tabular-nums' : ''}`)], highlighted(h, formatCellText(column, value), search));
};

const swatch = (h: H, color: TableColor | undefined): Html => h.span([h.Class(`mt-1 inline-block size-2.5 shrink-0 rounded-sm ${swatchClass(color)}`)], []);

/** The link panel under the cell: URL and Label. Each key press writes the cell. */
const linkPanel = (h: H, model: Pick<Model, 'key'>, edit: Edit, labels: CellLabels): Html => {
  const { label, url } = parseLink(edit.draft);

  const field = (text: string, name: 'url' | 'label', caption: string, id?: string): Html => h.label([h.Class('flex flex-col gap-1 text-[11px] text-muted')], [
    caption, h.input([
      ...(id ? [h.Id(id)] : []), h.Type('text'), h.Value(text), h.Autocomplete('off'), h.Class('kit-well h-8 px-2 text-xs text-foreground'),
      ...(name === 'url' ? [h.Placeholder('https://')] : []), h.OnInput(next => Message.ChangedLinkField({ field: name, text: next })),
    ]),
  ]);

  return h.div([h.DataAttribute('grid-editor', ''), h.DataAttribute('link-editor', ''), h.AriaLabel(edit.colId), h.Class('absolute left-0 top-full z-10 flex w-72 flex-col gap-2 rounded-lg border border-border bg-surface p-2 shadow-lg')], [
    field(url, 'url', labels.linkUrl, editorId(model)), field(label, 'label', labels.linkLabel),
  ]);
};

const editorView = (h: H, model: Pick<Model, 'key'>, column: TableColumn, edit: Edit, options: ReadonlyArray<OptionChoice>, labels: CellLabels, createValue: string | null): Html => {
  if (column.type === 'link') return h.span([h.DataAttribute('grid-editor', ''), h.Class('fk-grid__editor')], [linkPanel(h, model, edit, labels)]);

  if (column.type === 'longtext') {
    return h.span([h.DataAttribute('grid-editor', ''), h.Class('fk-grid__editor')], [h.textarea([
      h.Id(editorId(model)), h.Value(edit.draft), h.AriaLabel(column.name), h.Class('fk-grid__input fk-grid__input--long'),
      h.OnInput(draft => Message.ChangedDraft({ draft })),
    ])]);
  }

  const type = column.type === 'date' ? column.time === true ? 'datetime-local' : 'date' : 'text';
  const picker = hasOptions(column);

  const input = h.input([
    h.Id(editorId(model)), h.Type(type), h.Value(edit.draft), h.AriaLabel(picker ? labels.search : column.name), h.Class('fk-grid__input'), h.Autocomplete('off'),
    h.OnInput(draft => Message.ChangedDraft({ draft })),
  ]);

  if (!picker) return h.span([h.DataAttribute('grid-editor', ''), h.Class('fk-grid__editor')], [input]);

  return h.span([h.DataAttribute('grid-editor', ''), h.DataAttribute('grid-options', ''), h.Class('fk-grid__editor')], [
    input,
    h.ul([h.Role('listbox'), h.AriaLabel(column.name), h.AriaMultiSelectable(column.multiple === true), h.Class('fk-grid__options')], [
      ...options.map((option, index) => {
        const body = [
          ...(column.type === 'user' ? [] : [swatch(h, option.color)]),
          h.span([h.Class('min-w-0 flex-1')], [
            h.span([h.Class('block truncate')], [option.value]),
            ...(option.description ? [h.span([h.Class('block truncate text-[11px] text-muted')], [option.description])] : []),
            ...(option.orphan ? [h.span([h.Class('block text-[11px] text-warning')], [labels.outOfList])] : []),
          ]),
        ];

        const classes = `fk-grid__option flex items-start gap-2${index === edit.optionIndex ? ' fk-grid__option--active' : ''}`;

        // A value the list lost can be added to it. Its button is a sibling of the pick area, so a click on it picks nothing.
        return option.orphan
          ? h.li([h.Key(option.value), h.Role('option'), h.AriaSelected(index === edit.optionIndex), h.Class(classes)], [
            h.span([h.Class('flex min-w-0 flex-1 items-start gap-2'), h.OnClick(Message.PickedOption({ value: option.value }))], body),
            h.button([h.Type('button'), h.AriaLabel(labels.addToList), h.Title(labels.addToList), h.Class('mt-0.5 shrink-0 text-muted hover:text-foreground'),
              h.OnClick(Message.AddedEditorOption({ value: option.value }))], [icon(h, 'plus', 12)]),
          ])
          : h.li([h.Key(option.value), h.Role('option'), h.AriaSelected(index === edit.optionIndex), h.Class(classes), h.OnClick(Message.PickedOption({ value: option.value }))], body);
      }),
      ...(options.length === 0 && createValue === null ? [h.li([h.Key('empty'), h.Class('px-2 py-3 text-center text-[12px] text-muted')], [labels.nothingFound])] : []),
      ...(createValue === null ? [] : [h.li([h.Key('create'), h.Role('presentation'), h.Class('fk-grid__option text-accent'), h.OnClick(Message.ClickedCreate())], [labels.create(createValue)])]),
    ]),
  ]);
};

const rowView = (h: H, key: string, row: TableRow, index: number, height: number, boxes: ReadonlyArray<ColumnBox>, shownFrom: number, shownTo: number,
  width: number, activeCol: number, top: number, bottom: number, left: number, right: number, selected: boolean, edit: Edit | null,
  options: ReadonlyArray<OptionChoice>, search: string, labels: CellLabels, canEdit: boolean, createValue: string | null): Html => {
  const inRange = index >= top && index <= bottom;
  const frozen = boxes.filter(box => box.frozen);
  const flowing = boxes.filter((box, boxIndex) => !box.frozen && boxIndex >= shownFrom && boxIndex <= shownTo);
  const lead = flowing[0]?.left ?? (frozen.length > 0 ? 0 : GUTTER_PX);
  const frozenEnd = frozen.reduce((sum, box) => sum + box.width, GUTTER_PX);

  const cell = (box: ColumnBox): Html => {
    const colIndex = boxes.indexOf(box);
    const isActive = colIndex === activeCol;
    const editing = edit?.colId === box.column.id;
    const classes = `fk-grid__cell${isActive ? ' fk-grid__cell--active' : ''}${inRange && colIndex >= left && colIndex <= right ? ' fk-grid__cell--range' : ''}${box.frozen ? ' fk-grid__cell--frozen' : ''}${editing ? ' fk-grid__cell--editing' : ''}`;

    return h.div([
      h.Key(box.column.id), h.Id(`${key}-${row.id}-${box.column.id}`), h.Role('gridcell'), h.Attribute('aria-colindex', String(colIndex + 2)),
      h.AriaSelected(inRange && colIndex >= left && colIndex <= right), ...(canEdit ? [] : [h.AriaReadonly(true)]),
      h.DataAttribute('grid-cell', ''), h.DataAttribute('row-id', row.id), h.DataAttribute('col-id', box.column.id), h.Class(classes),
      h.Style({ width: `${box.width}px`, ...(box.frozen ? { left: `${box.left}px` } : {}) }),
    ], [editing && edit ? editorView(h, { key: key.replace('cell-', '') }, box.column, edit, options, labels, createValue) : readView(h, box.column, row, search, labels, height, isActive)]);
  };

  return h.div([
    h.Key(row.id), h.Role('row'), h.Attribute('aria-rowindex', String(index + 2)), h.Class(`fk-grid__row${selected ? ' fk-grid__row--selected' : ''}`),
    h.Style({ top: `${HEADER_PX + index * height}px`, height: `${height}px`, width: `${width}px` }),
  ], [
    h.div([h.Key('gutter'), h.Role('gridcell'), h.Attribute('aria-colindex', '1'), h.DataAttribute('grid-gutter', ''), h.DataAttribute('row-id', row.id), h.Class('fk-grid__gutter')], [
      h.input([h.Type('checkbox'), h.Checked(selected), h.AriaLabel(labels.select), h.DataAttribute('grid-control', ''), h.OnChange(() => Message.ToggledRow({ rowId: row.id }))]),
      h.button([h.Type('button'), h.Tabindex(-1), h.AriaLabel(labels.expand), h.Title(labels.expand), h.DataAttribute('grid-control', ''), h.DataAttribute('row-expand', ''), h.DataAttribute('row-id', row.id), h.Class('fk-grid__expand')], [icon(h, 'expand', 12)]),
    ]),
    ...frozen.map(cell),
    h.div([h.Key('spacer'), h.Style({ width: `${Math.max(0, lead - frozenEnd)}px`, flex: 'none' })], []),
    ...flowing.map(cell),
  ]);
};

let rowLazy = { key: '', lazy: createKeyedLazy() };

const lazyFor = (key: string) => {
  if (rowLazy.key !== key) rowLazy = { key, lazy: createKeyedLazy() };

  return rowLazy.lazy;
};

const headerView = (h: H, model: Model, t: Translate, shownFrom: number, shownTo: number): Html => {
  const boxes = model.layout.boxes;
  const allSelected = model.rows.length > 0 && model.selected.length === model.rows.length;
  const frozen = boxes.filter(box => box.frozen);
  const flowing = boxes.filter((box, index) => !box.frozen && index >= shownFrom && index <= shownTo);
  const frozenEnd = frozen.reduce((sum, box) => sum + box.width, GUTTER_PX);
  const lead = flowing[0]?.left ?? frozenEnd;
  const sortDirs = new Map((model.view?.sort ?? []).map(level => [level.column, level.dir]));
  const cell = (box: ColumnBox): ReadonlyArray<Html | null> => headerCell(h, model, t, box, boxes.indexOf(box), sortDirs.get(box.column.id));

  return h.div([h.Role('row'), h.Attribute('aria-rowindex', '1'), h.Class('fk-grid__header'), h.Style({ width: `${model.layout.width}px`, height: `${HEADER_PX}px` })], [
    h.div([h.Key('gutter'), h.Role('columnheader'), h.Attribute('aria-colindex', '1'), h.Class('fk-grid__gutter')], [
      h.input([h.Type('checkbox'), h.Checked(allSelected), h.AriaLabel(t('row.selectAll')), h.DataAttribute('grid-control', ''), h.OnChange(() => Message.ToggledAll())]),
    ]),
    ...frozen.flatMap(cell),
    h.div([h.Key('spacer'), h.Style({ width: `${Math.max(0, lead - frozenEnd)}px`, flex: 'none' })], []),
    ...flowing.flatMap(cell),
    ...(model.canEdit ? [h.div([h.Key('add-column'), h.DataAttribute('grid-add', ''), h.Style({ position: 'absolute', top: '0', left: `${model.layout.width}px`, width: `${ADD_COLUMN_PX}px`, height: `${HEADER_PX}px` })], [
      addColumnButton(h, model, t, 'addColumn'), addColumnPanel(h, model, t, 'addColumn'),
    ])] : []),
  ]);
};

/** The scrolling grid: its header, the rows in the window, and the add-row line. */
export const gridView = (h: H, model: Model, t: Translate): Html => {
  const height = model.view ? ROW_HEIGHT_PX[model.view.rowHeight] : ROW_HEIGHT_PX.short;
  const [first, last] = rowWindow(model.scrollTop, model.viewportHeight, height, model.rows.length);
  const boxes = model.layout.boxes;
  const shown = boxes.map((box, index) => !box.frozen && (columnInWindow(box, model.scrollLeft, model.viewportWidth) || box.column.id === model.edit?.colId) ? index : -1).filter(index => index >= 0);
  const shownFrom = shown[0] ?? 0;
  const shownTo = shown[shown.length - 1] ?? -1;
  const editIndex = model.edit ? rowIndex(model.rows, model.edit.rowId) : -1;
  const indexes = Array.from({ length: Math.max(0, last - first) }, (_, offset) => first + offset);

  if (editIndex >= 0 && (editIndex < first || editIndex >= last)) indexes.push(editIndex);
  const rect = selectionRect(model);
  const selected = new Set(model.selected);
  const activeIndex = model.active ? rowIndex(model.rows, model.active.rowId) : -1;
  const activeCol = model.active ? columnIndex(model, model.active.colId) : -1;
  const options = model.edit ? optionChoices(model) : [];
  const createValue = model.edit ? typedNewOption(model) : null;
  const labels = cellLabels(t);
  const activeRendered = activeIndex >= 0 && indexes.includes(activeIndex) && activeCol >= 0;
  const active = activeRendered && model.active ? `cell-${model.key}-${model.active.rowId}-${model.active.colId}` : null;
  const lazy = lazyFor(model.key);

  const rows = indexes.flatMap(index => {
    const row = model.rows[index];

    if (!row) return [];
    const inRect = rect && index >= rect.top && index <= rect.bottom;

    return [lazy(row.id, rowView, [
      h, `cell-${model.key}`, row, index, height, boxes, shownFrom, shownTo, model.layout.width,
      index === activeIndex ? activeCol : -1, inRect ? rect.top : -1, inRect ? rect.bottom : -1, inRect ? rect.left : -1, inRect ? rect.right : -1,
      selected.has(row.id), model.edit?.rowId === row.id ? model.edit : null, model.edit?.rowId === row.id ? options : [],
      model.search, labels, model.canEdit, model.edit?.rowId === row.id ? createValue : null,
    ])];
  });

  return h.div([
    h.Id(gridId(model)), h.Role('grid'), h.Tabindex(0), h.AriaLabel(t('grid.label')), h.Attribute('aria-keyshortcuts', 'Control+Enter Meta+Enter'),
    h.Attribute('aria-rowcount', String(model.rows.length + 1)), h.Attribute('aria-colcount', String(model.columns.length + 1)),
    ...(active ? [h.Attribute('aria-activedescendant', active)] : []), ...(model.canEdit ? [] : [h.AriaReadonly(true)]),
    h.Class('fk-grid'), h.Style(model.gridHeight === null ? { flex: '1 1 0px', height: 'auto' } : { flex: 'none', height: `${model.gridHeight}px` }), h.OnMount(GridEvents()),
  ], [
    h.div([h.Id(scrollerId(model)), h.DataAttribute('grid-scroller', ''), h.Class('fk-grid__scroller')], [
      h.div([h.Class('fk-grid__body'), h.Style({ height: `${HEADER_PX + model.rows.length * height + (model.canEdit ? ADD_ROW_LINE_PX : 0)}px`, width: `${model.layout.width + (model.canEdit ? ADD_COLUMN_PX : 0)}px` })], [
        headerView(h, model, t, shownFrom, shownTo),
        h.div([h.Key('rows'), h.Style({ height: `${model.rows.length * height}px` })], rows),
        ...(model.canEdit ? [addRowLine(h, model, t)] : []),
      ]),
    ]),
  ]);
};
