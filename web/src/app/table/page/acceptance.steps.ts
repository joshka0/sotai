// Fixtures for the native grid tests (docs/foldkit/grid-failures.md): a table doc, a model built only through the page's public Messages, and the scene.
import i18next from 'i18next';
import type { HtmlBuilder } from 'foldkit/html';
import type { TableCellValue, TableColumn, TableDoc, TableRow, TableView } from '@shared/contracts';
import '../../../tables/i18n/register';
import { Message } from './message';
import type { Model } from './model';
import { init, update } from './update';
import { view } from './view';

export const KEY = 'gate-1';

export const PAGE = 'page-grid';

export const IDENTITY = { id: 'u1', name: 'Mira Okafor', username: 'mira', color: '#3366cc', colorLight: '#3366cc33' };

export const COLUMNS: ReadonlyArray<TableColumn> = [
  { id: 'name', name: 'Name', type: 'text' },
  { id: 'qty', name: 'Quantity', type: 'number' },
  { id: 'due', name: 'Due', type: 'date' },
  { id: 'done', name: 'Done', type: 'checkbox' },
  {
    id: 'status',
    name: 'Status',
    type: 'status',
    options: [
      { value: 'Todo', color: 'gray' },
      { value: 'Doing', color: 'blue' },
      { value: 'Done', color: 'green' },
    ],
  },
  {
    id: 'stage',
    name: 'Stage',
    type: 'select',
    allowCreate: true,
    options: [
      { value: 'Backlog', color: 'gray' },
      { value: 'Active', color: 'blue' },
    ],
  },
  {
    id: 'labels',
    name: 'Labels',
    type: 'select',
    multiple: true,
    options: [
      { value: 'bug', color: 'red' },
      { value: 'feature', color: 'green' },
    ],
  },
  { id: 'owner', name: 'Owner', type: 'user' },
  { id: 'site', name: 'Site', type: 'link' },
  { id: 'notes', name: 'Notes', type: 'longtext' },
];

export const NAME = 0;

export const QTY = 1;

export const DUE = 2;

export const DONE = 3;

export const STATUS = 4;

export const STAGE = 5;

export const LABELS = 6;

export const OWNER = 7;

export const SITE = 8;

export const NOTES = 9;

export const VIEW: TableView = {
  id: 'v1',
  name: 'All',
  columns: { hidden: [], order: [], width: {} },
  sort: [],
  filter: { op: 'and', rules: [] },
  frozen: 0,
  rowHeight: 'short',
};

export const rowId = (index: number) => `r${String(index).padStart(5, '0')}`;

export const makeRow = (index: number, values: Record<string, TableCellValue> = {}): TableRow => ({
  id: rowId(index),
  values: {
    name: `Task ${index}`,
    qty: index,
    due: '2026-11-02',
    done: false,
    status: 'Todo',
    stage: 'Backlog',
    labels: [],
    owner: null,
    site: null,
    notes: null,
    ...values,
  },
});

export const makeDoc = (count: number, overrides: Partial<TableDoc> = {}, columns: ReadonlyArray<TableColumn> = COLUMNS): TableDoc => ({
  meta: { id: PAGE, version: 1, rowIds: 'column' },
  head: '',
  tail: '',
  columns: [...columns],
  views: [VIEW],
  rows: Array.from({ length: count }, (_, index) => makeRow(index)),
  ...overrides,
});

/** Wide enough to hold all ten columns (and tall enough for exactly 10 whole rows of 32 px under the 36 px header). */
export const SIZE = { width: 1800, height: 356 };

type Options = { canEdit?: boolean; mentionable?: ReadonlyArray<string>; size?: { width: number; height: number } };

/** The model a page holds after it loads: built through the public Messages, so the grid's own projection runs. */
export const readyModel = (doc: TableDoc, { canEdit = true, mentionable = ['mira', 'tomas'], size = SIZE }: Options = {}): Model => {
  let model = init(KEY, PAGE, 'ops').model;

  for (const message of [
    Message.LoadedPage({ isTable: true, canEdit, mentionable }),
    Message.DocChanged({ doc, seeded: true, invalid: false }),
    Message.Resized(size),
  ])
    model = update(model, message).model;

  return model;
};

export const change = (model: Model, doc: TableDoc): Model => update(model, Message.DocChanged({ doc, seeded: true, invalid: false })).model;

export const send = (model: Model, ...messages: ReadonlyArray<Message>): Model => messages.reduce((current, message) => update(current, message).model, model);

export const pressed = (rowIndex: number, colIndex: number, shift = false) =>
  Message.CellPressed({ rowId: rowId(rowIndex), colId: [...COLUMNS.map((column) => column.id), 'starts'][colIndex], shift, onCheckbox: false });

export const key = (name: string, extra: { shift?: boolean; mod?: boolean; inEditor?: boolean } = {}) =>
  Message.KeyPressed({ key: name, shift: false, mod: false, inEditor: false, ...extra });

/** A model whose active cell is already set, through a click on the cell. */
export const at = (model: Model, rowIndex: number, colIndex: number): Model => send(model, pressed(rowIndex, colIndex), Message.PointerReleased());

export const activeIndexes = (model: Model): [number, number] => [
  model.rows.findIndex((row) => row.id === model.active?.rowId),
  model.columns.findIndex((column) => column.id === model.active?.colId),
];

export const t = (keyName: string, values?: Record<string, unknown>) => String(i18next.getFixedT('en', 'tables')(keyName, values));

export const gridScene = {
  update,
  view: (model: Model, h: HtmlBuilder<Message>) => view(model, { t, identity: IDENTITY }, h),
};

// ---- Scene helpers: read the rendered tree, never the model.
import { Mount, attr, findAll, textContent, type SceneSimulation } from 'foldkit/scene';
import { GridEvents, TableRoom } from './events';

export const mounts = () =>
  Mount.resolveAll([TableRoom({ key: KEY, pageId: PAGE, identity: IDENTITY }), Message.Completed()], [GridEvents(), Message.Completed()]);

type Sim = SceneSimulation<any, any, any>;

type VNode = Sim['html'];

export const style = (node: VNode, name: string): string => String(node.data?.style?.[name] ?? '');

export const px = (node: VNode, name: string): number => Number.parseFloat(style(node, name));

export const attribute = (node: VNode, name: string): string | undefined => {
  const found = attr(node, name);

  return found._tag === 'Some' ? found.value : undefined;
};

export const dataRows = (sim: Sim): ReadonlyArray<VNode> => findAll(sim.html, '[role="row"]').filter((row) => attribute(row, 'aria-rowindex') !== '1');

export const headerRow = (sim: Sim): VNode => findAll(sim.html, '[role="row"]').find((row) => attribute(row, 'aria-rowindex') === '1') as VNode;

export const headerNames = (sim: Sim): ReadonlyArray<string> =>
  findAll(sim.html, '[role="columnheader"]')
    .filter((node) => attribute(node, 'aria-colindex') !== '1')
    .map(textContent);

export const cells = (sim: Sim, colId?: string): ReadonlyArray<VNode> =>
  findAll(sim.html, colId ? `[data-grid-cell][data-col-id="${colId}"]` : '[data-grid-cell]');

export const rowNames = (sim: Sim): ReadonlyArray<string> => cells(sim, 'name').map(textContent);

export const grid = (sim: Sim): VNode => findAll(sim.html, '[role="grid"]')[0];

// ---- Update helpers: read the Commands an update asks for, by their Command definition.
import type { TablePatch } from '../../../tables/types';
import { ApplyPatches, CreateOptions, CreateRows, FocusEditor, FocusGrid, Redo, ScrollTo, Undo, WriteClipboard } from './command';

export type Step = { model: Model; commands?: ReadonlyArray<{ name: string; args?: unknown }> };

export const run = (model: Model, message: Message): Step => update(model, message) as unknown as Step;

export const argsOf = (step: Step, name: string) =>
  (step.commands ?? []).filter((command) => command.name === name).map((command) => command.args as Record<string, unknown>);

export const patches = (step: Step): ReadonlyArray<ReadonlyArray<TablePatch>> =>
  argsOf(step, ApplyPatches({ key: '', patches: [] }).name).map((args) => args.patches as ReadonlyArray<TablePatch>);

export const created = (step: Step) => argsOf(step, CreateRows({ key: '', at: 0, rows: [] }).name);

export const optionWrites = (step: Step) => argsOf(step, CreateOptions({ key: '', column: COLUMNS[0], values: [] }).name);

export const scrolls = (step: Step) => argsOf(step, ScrollTo({ id: '', top: 0, left: 0 }).name);

export const editorFocus = (step: Step) => argsOf(step, FocusEditor({ id: '', select: false }).name);

export const clipboard = (step: Step) => argsOf(step, WriteClipboard({ text: '' }).name).map((args) => String(args.text));

export const undos = (step: Step) => argsOf(step, Undo({ key: '' }).name).length;

export const redos = (step: Step) => argsOf(step, Redo({ key: '' }).name).length;

export const writes = (step: Step) => patches(step).length + created(step).length + optionWrites(step).length;

export const range = (model: Model): { anchor: [number, number]; focus: [number, number] } | null =>
  model.range && {
    anchor: [model.rows.findIndex((row) => row.id === model.range?.anchor.rowId), model.columns.findIndex((column) => column.id === model.range?.anchor.colId)],
    focus: [model.rows.findIndex((row) => row.id === model.range?.focus.rowId), model.columns.findIndex((column) => column.id === model.range?.focus.colId)],
  };

export const gridFocused = (step: Step) => argsOf(step, FocusGrid({ id: '' }).name).length > 0;

/** Starts an edit on a cell with Enter, as a person at the keyboard does. */
export const editing = (model: Model, rowIndex: number, colIndex: number): Model => run(at(model, rowIndex, colIndex), key('Enter')).model;

export const draft = (model: Model, text: string): Model => send(model, Message.ChangedDraft({ draft: text }));

export const inEditor = (name: string, shift = false) => key(name, { inEditor: true, shift });
