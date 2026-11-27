import * as FoldkitMenu from '@foldkit/ui/menu';
import { Command } from 'foldkit';
import type { TableColumn } from '@shared/contracts';
import { uniqueColumnId } from '../../../tables/core';
import { openAsk } from './ask';
import { updateView } from './draft';
import { openEditor } from './columnEditor';
import { Message } from './message';
import { type Model } from './model';
import { type Result, applied, chain } from './result';

export const MIN_COLUMN_WIDTH = 60;

export const MAX_COLUMN_WIDTH = 1200;

const KEYBOARD_STEP = 16;

export type ColumnAction = 'configure' | 'sortAsc' | 'sortDesc' | 'insertAfter' | 'duplicate' | 'hide' | 'delete';

export const COLUMN_ACTIONS: ReadonlyArray<ColumnAction> = ['configure', 'sortAsc', 'sortDesc', 'insertAfter', 'duplicate', 'hide', 'delete'];

export const ColumnMenu = FoldkitMenu.create<ColumnAction>();

export const columnMenuId = (model: Pick<Model, 'key'>, colId: string): string => `${model.key}-column-menu-${colId}`;

export const clampWidth = (width: number): number => Math.round(Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, width)));

const shownWidth = (model: Model, colId: string): number => model.layout.boxes.find(box => box.column.id === colId)?.width ?? MIN_COLUMN_WIDTH;

/** Widths live in the view, so a resize reaches the draft and never the saved view. A width the view already holds changes nothing. */
const setWidth = (model: Model, colId: string, width: number): Result => {
  const view = model.view;

  if (!view || view.columns.width[colId] === width) return { model };

  return updateView(model, { columns: { ...view.columns, width: { ...view.columns.width, [colId]: width } } });
};

/** A drag starts from the width the column shows now, whether or not the view or the column stores one. */
export const startedResize = (model: Model, colId: string, x: number): Result =>
  model.canEdit ? { model: { ...model, resize: { colId, startX: x, startWidth: shownWidth(model, colId) } } } : { model };

export const movedResize = (model: Model, x: number): Result => {
  const drag = model.resize;

  return drag ? setWidth(model, drag.colId, clampWidth(drag.startWidth + (x - drag.startX))) : { model };
};

export const endedResize = (model: Model): Result => model.resize ? { model: { ...model, resize: null } } : { model };

export const resizedByKey = (model: Model, colId: string, delta: number): Result =>
  model.canEdit ? setWidth(model, colId, clampWidth(shownWidth(model, colId) + delta)) : { model };

export { KEYBOARD_STEP };

const insertAt = (model: Model, column: TableColumn, name: string, copy: boolean): Result => {
  const doc = model.doc;

  if (!doc || !model.canEdit) return { model };
  const id = uniqueColumnId(name, doc.columns.length, new Set(doc.columns.map(item => item.id)));
  const at = doc.columns.findIndex(item => item.id === column.id) + 1;

  return applied(model, [{ kind: 'columns:create', at, column: copy ? { ...column, id, name } : { id, name, type: 'text' } }]);
};

const choose = (model: Model, colId: string, action: ColumnAction): Result => {
  const column = model.doc?.columns.find(item => item.id === colId);

  if (!column || !model.canEdit) return { model };

  if (action === 'configure') return openEditor(model, column);

  if (action === 'sortAsc' || action === 'sortDesc') return updateView(model, { sort: [{ column: colId, dir: action === 'sortAsc' ? 'asc' : 'desc' }] });

  if (action === 'insertAfter') return insertAt(model, column, model.labels.newColumn, false);

  if (action === 'duplicate') return insertAt(model, column, `${column.name} 2`, true);

  if (action === 'hide') return model.view ? updateView(model, { columns: { ...model.view.columns, hidden: [...model.view.columns.hidden, colId] } }) : { model };

  return openAsk(model, { _tag: 'DeleteColumn', id: colId });
};

export const gotColumnMenu = (model: Model, colId: string, message: FoldkitMenu.Message): Result => {
  const result = ColumnMenu.update(model.columnMenus[colId] ?? FoldkitMenu.init({ id: columnMenuId(model, colId) }), message);

  const own: Result = {
    model: { ...model, columnMenus: { ...model.columnMenus, [colId]: result.model } },
    commands: Command.mapMessages(result.commands ?? [], inner => Message.GotColumnMenu({ colId, message: inner })),
  };

  const chosen = result.outMessage?._tag === 'Selected' ? result.outMessage.value : null;

  return chosen ? chain(own, next => choose(next, colId, chosen)) : own;
};

/** A double click on a header, away from its buttons, opens the column editor. */
export const headerDoublePressed = (model: Model, colId: string): Result => {
  const column = model.doc?.columns.find(item => item.id === colId);

  return column && model.canEdit ? openEditor(model, column) : { model };
};
