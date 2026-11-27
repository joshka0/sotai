import { Schema } from 'effect';
import * as Dialog from '@foldkit/ui/dialog';
import * as FoldkitMenu from '@foldkit/ui/menu';
import * as FoldkitTabs from '@foldkit/ui/tabs';
import type { TableCellValue, TableColumn, TableDoc, TableRow, TableView } from '@shared/contracts';
import type { SheetSource } from '@shared/tables/formula';
import type { TableColor } from '../../../tables/colors';
import type { DraftableFields } from '../../../tables/views/viewDraft';
import type { CellRect } from '../grid/cells';
import type { Layout } from '../grid/layout';

const Opaque = <T>() => Schema.declare((_: unknown): _ is T => true);

export const Cell = Schema.Struct({ rowId: Schema.String, colId: Schema.String });

export type Cell = typeof Cell.Type;

export const Range = Schema.Struct({ anchor: Cell, focus: Cell });

export const Edit = Schema.Struct({ rowId: Schema.String, colId: Schema.String, draft: Schema.String, optionIndex: Schema.Number, moved: Schema.Boolean });

export type Edit = typeof Edit.Type;

export const Status = Schema.Literals(['loading', 'ready', 'notTable', 'unavailable', 'invalid']);

/** The question the one dialog asks: a name to type, or a deletion to confirm. */
export const Ask = Schema.Union([
  Schema.TaggedStruct('NewView', { copy: Schema.Boolean, name: Schema.String }),
  Schema.TaggedStruct('RenameView', { id: Schema.String, name: Schema.String }),
  Schema.TaggedStruct('SaveAsNew', { name: Schema.String }),
  Schema.TaggedStruct('DeleteView', { id: Schema.String }),
  Schema.TaggedStruct('DeleteColumn', { id: Schema.String }),
  Schema.TaggedStruct('DeleteRows', {}),
  Schema.TaggedStruct('ReplaceRows', {}),
]);

export type Ask = typeof Ask.Type;

export const Panel = Schema.Literals(['filter', 'sort', 'columns', 'addColumn', 'addColumnFull', 'bulk', 'export']);

export type Panel = typeof Panel.Type;

/** What a value picker fills: a filter rule, a field of the row panel, or the value of the selection bar. */
export const PickerTarget = Schema.Union([
  Schema.TaggedStruct('Rule', { index: Schema.Number }),
  Schema.TaggedStruct('Field', { colId: Schema.String }),
  Schema.TaggedStruct('Bulk', {}),
]);

export type PickerTarget = typeof PickerTarget.Type;

/** The open value picker: its target, the typed search and the highlighted option. */
export const Picker = Schema.Struct({ target: PickerTarget, query: Schema.String, active: Schema.Number });

export type Picker = typeof Picker.Type;

/** The selection bar's Set value panel: the column and the value to write to every selected row. */
export const Bulk = Schema.Struct({ column: Schema.String, value: Opaque<TableCellValue>() });

export const ExportState = Schema.Struct({
  scope: Schema.Literals(['view', 'all']),
  includeIds: Schema.Boolean,
  pending: Schema.NullOr(Schema.String),
  failed: Schema.NullOr(Schema.String),
  done: Schema.NullOr(Schema.String),
  /** Counts the feedback timers, so an old timer cannot clear a newer message. */
  generation: Schema.Number,
});

export const Paste = Schema.Struct({
  rows: Opaque<ReadonlyArray<ReadonlyArray<string>>>(),
  header: Schema.Boolean,
  mode: Schema.Literals(['append', 'replace']),
  /** The columns guessed from the pasted rows, for a table that has none. */
  inferred: Opaque<ReadonlyArray<TableColumn>>(),
  types: Schema.Record(Schema.String, Schema.String),
});

export type Paste = typeof Paste.Type;

/** What a right click landed on. */
export const MenuTarget = Schema.Literals(['cell', 'gutter', 'head', 'add']);

export const TableMenu = Schema.Struct({
  x: Schema.Number, y: Schema.Number, target: MenuTarget,
  rowId: Schema.NullOr(Schema.String), colId: Schema.NullOr(Schema.String),
  /** The item the keys are on, or -1 while none is marked. */
  active: Schema.Number,
});

export type TableMenu = typeof TableMenu.Type;

export const Resize = Schema.Struct({ colId: Schema.String, startX: Schema.Number, startWidth: Schema.Number });

export const HeightDrag = Schema.Struct({ startY: Schema.Number, startHeight: Schema.Number, before: Schema.NullOr(Schema.Number), moved: Schema.Boolean });

/** One option row of the column editor. The key stays with the row when others are removed, so the right fields keep their text and focus. */
export const EditorOption = Schema.Struct({ key: Schema.Number, value: Schema.String, description: Schema.String, color: Opaque<TableColor>() });

export type EditorOption = typeof EditorOption.Type;

/** The column editor's working copy, and what saving it would lose. */
export const Editor = Schema.Struct({
  original: Opaque<TableColumn>(),
  name: Schema.String,
  type: Schema.String,
  description: Schema.String,
  multiple: Schema.Boolean,
  allowCreate: Schema.Boolean,
  time: Schema.Boolean,
  options: Schema.Array(EditorOption),
  formula: Schema.String,
  sheets: Opaque<Readonly<Record<string, string>>>(),
  nextKey: Schema.Number,
  /** The option whose colour grid is open, and the swatch the arrow keys are on. */
  colorOpen: Schema.NullOr(Schema.Struct({ key: Schema.Number, index: Schema.Number })),
  multipleLoss: Schema.Number,
  typeLoss: Schema.Number,
});

export type Editor = typeof Editor.Type;

/** The names a new view and a new column get, read once from the language bundle when the page starts. */
export const Labels = Schema.Struct({ newView: Schema.String, newColumn: Schema.String, newSheet: Schema.String, columnWord: Schema.String });

export const Workbook = Schema.Struct({ folderPath: Schema.String, sheets: Schema.Array(Schema.Struct({ id: Schema.String, title: Schema.String })) });

export type Workbook = typeof Workbook.Type;

export const Model = Schema.Struct({
  key: Schema.String,
  /** Absent for a share guest, whose session cannot read other sheets. */
  space: Schema.NullOr(Schema.String),
  /** Other tables that formulas read, by page id, and the ids they were loaded for. */
  sheets: Opaque<Readonly<Record<string, SheetSource>>>(),
  sheetsKey: Schema.String,
  nowMs: Schema.Number,
  workbook: Schema.NullOr(Workbook),
  sheetFailed: Schema.Boolean,
  pageId: Schema.String,
  status: Status,
  canEdit: Schema.Boolean,
  seeded: Schema.Boolean,
  doc: Schema.NullOr(Opaque<TableDoc>()),
  /** The saved view that is active, after the fall back to the first view. */
  saved: Schema.NullOr(Opaque<TableView>()),
  /** What the grid shows: the saved view with the draft laid over it. */
  view: Schema.NullOr(Opaque<TableView>()),
  activeViewId: Schema.String,
  draft: Schema.NullOr(Opaque<DraftableFields>()),
  /** The view whose stored draft `draft` holds. A different saved view means the stored draft is not read yet. */
  draftFor: Schema.NullOr(Schema.String),
  labels: Labels,
  tabs: FoldkitTabs.Model,
  viewMenu: FoldkitMenu.Model,
  addViewMenu: FoldkitMenu.Model,
  dialog: Dialog.Model,
  ask: Schema.NullOr(Ask),
  panel: Schema.NullOr(Panel),
  picker: Schema.NullOr(Picker),
  /** The tooltip that is open: `rowHeight`, or `column:` and a column id. */
  hint: Schema.NullOr(Schema.String),
  resize: Schema.NullOr(Resize),
  /** The height dragged in this browser. Null fills the page. */
  gridHeight: Schema.NullOr(Schema.Number),
  heightDrag: Schema.NullOr(HeightDrag),
  columnMenus: Schema.Record(Schema.String, FoldkitMenu.Model),
  addName: Schema.String,
  addType: Schema.Number,
  editor: Schema.NullOr(Editor),
  editorDialog: Dialog.Model,
  openRow: Schema.NullOr(Schema.String),
  /** The interface language, and whether the window is a phone: the host reports both. */
  locale: Schema.String,
  phone: Schema.Boolean,
  /** The row a `?row=` link names, the link already acted on, and what the link found. */
  linkRow: Schema.NullOr(Schema.String),
  linkHandled: Schema.NullOr(Schema.String),
  linkNotice: Schema.NullOr(Schema.Literals(['rowMissing', 'filtersOff'])),
  /** True while a link to a row the view hides shows the table without its filters. */
  ignoreFilters: Schema.Boolean,
  invalidReason: Schema.String,
  /** The text of a number field of the row panel while it is typed in: `1.` must stay `1.` until the person moves on. */
  fieldText: Schema.NullOr(Schema.Struct({ colId: Schema.String, text: Schema.String })),
  bulk: Bulk,
  exportState: ExportState,
  paste: Schema.NullOr(Paste),
  pasteDialog: Dialog.Model,
  menu: Schema.NullOr(TableMenu),
  columns: Opaque<ReadonlyArray<TableColumn>>(),
  rows: Opaque<ReadonlyArray<TableRow>>(),
  layout: Opaque<Layout>(),
  mentionable: Schema.Array(Schema.String),
  search: Schema.String,
  scrollTop: Schema.Number,
  scrollLeft: Schema.Number,
  viewportWidth: Schema.Number,
  viewportHeight: Schema.Number,
  active: Schema.NullOr(Cell),
  range: Schema.NullOr(Range),
  dragging: Schema.Boolean,
  edit: Schema.NullOr(Edit),
  selected: Schema.Array(Schema.String),
  notice: Schema.NullOr(Schema.Literals(['copyFailed'])),
});

export type Model = typeof Model.Type;

const rowIndexes = new WeakMap<ReadonlyArray<TableRow>, ReadonlyMap<string, number>>();

export const rowIndex = (rows: ReadonlyArray<TableRow>, id: string): number => {
  let indexes = rowIndexes.get(rows);

  if (!indexes) { indexes = new Map(rows.map((row, index) => [row.id, index])); rowIndexes.set(rows, indexes); }

  return indexes.get(id) ?? -1;
};

export const columnIndex = (model: Model, id: string): number => model.columns.findIndex(column => column.id === id);

export const sortActive = (model: Model): boolean => (model.view?.sort.length ?? 0) > 0;

/** The cells a copy, delete or paste acts on, as indexes in the current view. */
export const selectionRect = (model: Model): CellRect | null => {
  const from = model.range?.anchor ?? model.active;
  const to = model.range?.focus ?? model.active;

  if (!from || !to) return null;
  const [rowA, rowB] = [rowIndex(model.rows, from.rowId), rowIndex(model.rows, to.rowId)];
  const [colA, colB] = [columnIndex(model, from.colId), columnIndex(model, to.colId)];

  if (rowA < 0 || rowB < 0 || colA < 0 || colB < 0) return null;

  return { top: Math.min(rowA, rowB), bottom: Math.max(rowA, rowB), left: Math.min(colA, colB), right: Math.max(colA, colB) };
};
