import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import type { TableDoc, TreeNode } from '@shared/contracts';
import { computeFormulaRows, referencedSheetIds, type SheetSource } from '@shared/tables/formula';
import { api, ApiError } from '../../api';
import { attempt } from '../../fk/attempt';
import { childDirOf } from '../../sidebar/treeUtils';
import { Message } from './message';
import { type Model, type Workbook } from './model';
import { project } from './project';
import { type Result } from './result';

const parentOf = (nodes: ReadonlyArray<TreeNode>, pageId: string): TreeNode | null => {
  for (const node of nodes) {
    if (node.children.some(child => child.id === pageId)) return node;
    const found = parentOf(node.children, pageId);

    if (found) return found;
  }

  return null;
};

/** A folder with several tables is a workbook. The root is not one: it can hold unrelated tables. The tree holds only pages this user may read. */
export const workbookOf = (tree: ReadonlyArray<TreeNode>, pageId: string): Workbook | null => {
  const parent = parentOf(tree, pageId);

  if (!parent) return null;

  return { folderPath: childDirOf(parent), sheets: parent.children.filter(node => node.kind === 'table').map(node => ({ id: node.id, title: node.title })) };
};

export const LoadWorkbook = Command.define('LoadNativeTableWorkbook', {
  args: { space: Schema.String, pageId: Schema.String },
  messages: [Message.LoadedWorkbook],
  execute: ({ space, pageId }) => attempt(() => api.getTree(space)).pipe(
    Effect.map(({ tree }) => Message.LoadedWorkbook({ workbook: workbookOf(tree, pageId) })),
    Effect.catch(() => Effect.succeed(Message.LoadedWorkbook({ workbook: null }))),
  ),
});

/** The server decides access and computes each sheet's own formula cells. A refusal drops rows read earlier; a network failure keeps them. */
export const LoadSheets = Command.define('LoadNativeTableSheets', {
  args: { ids: Schema.Array(Schema.String) },
  messages: [Message.LoadedSheets],
  execute: ({ ids }) => Effect.promise(async () => {
    const sheets: Record<string, SheetSource> = {};
    await Promise.all(ids.map(async id => {
      try {
        const { columns, rows } = await api.getTable(id);
        sheets[id] = { status: 'ok', columns, rows };
      } catch (error) {
        if (error instanceof ApiError && error.status < 500) sheets[id] = { status: 'no_access' };
      }
    }));

    return Message.LoadedSheets({ sheets });
  }),
});

export const AddSheet = Command.define('AddNativeTableSheet', {
  args: { space: Schema.String, folderPath: Schema.String, title: Schema.String },
  messages: [Message.FailedAddSheet],
  execute: ({ space, folderPath, title }) => attempt(() => api.createPage({ space, parentPath: folderPath, title, kind: 'table' })).pipe(
    // Another sheet is another page: loading it starts its own room and runtime.
    Effect.flatMap(page => Effect.sync(() => window.location.assign(`/s/${encodeURIComponent(space)}/p/${encodeURIComponent(page.id)}`))),
    Effect.flatMap(() => Effect.never),
    Effect.catch(() => Effect.succeed(Message.FailedAddSheet())),
  ),
});

const withFormulas = (doc: TableDoc | null, model: Model, nowMs: number): TableDoc | null =>
  doc && { ...doc, rows: computeFormulaRows(doc.columns, doc.rows, { nowMs, sheets: model.sheets }) };

/** The room's doc with its formula cells, and a load when the formulas name different sheets. A share guest has no space, so every reference shows #NO_ACCESS. */
export const receivedDoc = (model: Model, doc: TableDoc | null, nowMs: number): Result => {
  const ids = doc ? referencedSheetIds(doc.columns) : [];
  const key = ids.join('|');
  const load = key !== model.sheetsKey && model.space !== null && ids.length > 0;
  const sheets = load ? Object.fromEntries(ids.map((id): [string, SheetSource] => [id, model.sheets[id] ?? { status: 'loading' }])) : model.sheets;
  const next = { ...model, sheets, sheetsKey: key, nowMs };

  return { model: project(next, withFormulas(doc, next, nowMs), model.search), commands: load ? [LoadSheets({ ids })] : [] };
};

export const loadedSheets = (model: Model, loaded: Readonly<Record<string, SheetSource>>): Result => {
  const next = { ...model, sheets: { ...model.sheets, ...loaded } };

  return { model: project(next, withFormulas(model.doc, next, model.nowMs), model.search) };
};

export const tickedSheets = (model: Model): Result =>
  ({ model, commands: model.space !== null && model.sheetsKey !== '' ? [LoadSheets({ ids: model.sheetsKey.split('|') })] : [] });

export const clickedAddSheet = (model: Model): Result => {
  if (!model.canEdit || model.space === null || !model.workbook) return { model };

  return { model: { ...model, sheetFailed: false }, commands: [AddSheet({ space: model.space, folderPath: model.workbook.folderPath, title: `${model.labels.newSheet} ${model.workbook.sheets.length + 1}` })] };
};
