import * as Dialog from '@foldkit/ui/dialog';
import { Command } from 'foldkit';
import { parseClipboardGrid } from '../../../tables/clipboard';
import { inferColumns } from '../../../tables/core';
import type { TableColumn } from '@shared/contracts';
import { openAsk } from './ask';
import { Message } from './message';
import { type Model, type Paste } from './model';
import { ApplyPaste } from './pasteCommand';
import { type Result } from './result';

export const PREVIEW_ROWS = 5;

const fromDialog = (commands: ReturnType<typeof Dialog.update>['commands']) =>
  Command.mapMessages(commands, message => Message.GotPasteDialog({ message }));

/** The columns a header row, or generated names, would give. The types are guesses: the person sees and can change each one. */
const infer = (rows: ReadonlyArray<ReadonlyArray<string>>, header: boolean, word: string): ReadonlyArray<TableColumn> =>
  inferColumns((header ? rows : [rows[0]?.map((_, index) => `${word} ${index + 1}`) ?? [], ...rows]).map(line => [...line]));

/** The rows the paste adds: without a header, the first line is data too. */
export const bodyRows = (paste: Paste): ReadonlyArray<ReadonlyArray<string>> => paste.header ? paste.rows.slice(1) : paste.rows;

/** The columns the table gets when it had none, with the types the person chose. */
export const chosenColumns = (paste: Paste): ReadonlyArray<TableColumn> =>
  paste.inferred.map(column => ({ ...column, type: (paste.types[column.id] ?? column.type) as TableColumn['type'] }));

/** A paste of two or more rows or columns, from outside a text field and outside the grid, opens the preview. A viewer gets none. */
export const pastedOutsideGrid = (model: Model, text: string): Result => {
  if (!model.canEdit || !model.doc || model.paste) return { model };
  const rows = parseClipboardGrid(text);

  if (rows.length < 2 && (rows[0]?.length ?? 0) < 2) return { model };
  const opened = Dialog.open(model.pasteDialog);

  return { model: { ...model, pasteDialog: opened.model, paste: { rows, header: true, mode: 'append', inferred: infer(rows, true, model.labels.columnWord), types: {} } }, commands: fromDialog(opened.commands) };
};

export const gotPasteDialog = (model: Model, message: Dialog.Message): Result => {
  const result = Dialog.update(model.pasteDialog, message);

  return { model: { ...model, pasteDialog: result.model, paste: result.outMessage?._tag === 'Closed' ? null : model.paste }, commands: fromDialog(result.commands) };
};

const edit = (model: Model, change: (paste: Paste) => Paste): Result => model.paste ? { model: { ...model, paste: change(model.paste) } } : { model };

export const toggledPasteHeader = (model: Model, on: boolean): Result => edit(model, paste => ({ ...paste, header: on, inferred: infer(paste.rows, on, model.labels.columnWord) }));

export const changedPasteMode = (model: Model, mode: 'append' | 'replace'): Result => edit(model, paste => ({ ...paste, mode }));

export const changedPasteType = (model: Model, colId: string, type: string): Result => edit(model, paste => ({ ...paste, types: { ...paste.types, [colId]: type } }));

const closed = (model: Model, result: Result): Result => {
  const dialog = Dialog.close(model.pasteDialog);

  return { model: { ...result.model, pasteDialog: dialog.model }, commands: [...(result.commands ?? []), ...fromDialog(dialog.commands)] };
};

const run = (model: Model): Result => {
  const { paste, doc } = model;

  if (!paste || !doc) return { model };
  const rows = bodyRows(paste);

  return closed(model, { model, commands: [ApplyPaste({ key: model.key, doc, columns: doc.columns.length === 0 ? chosenColumns(paste) : null, rows, mode: doc.columns.length === 0 ? 'append' : paste.mode })] });
};

/** Replace rows deletes every row, so it asks first. Append and a new schema write at once. A paste with no data rows writes nothing. */
export const confirmedPaste = (model: Model): Result => {
  const { paste, doc } = model;

  if (!paste || !doc || !model.canEdit || bodyRows(paste).length === 0) return { model };

  return doc.columns.length > 0 && paste.mode === 'replace' ? openAsk(model, { _tag: 'ReplaceRows' }) : run(model);
};

/** The answer to the Replace rows question. */
export const replaceRows = (model: Model): Result => run(model);
