import { Match, Predicate } from 'effect';
import * as Dialog from '@foldkit/ui/dialog';
import { Command } from 'foldkit';
import type { TablePatch } from '../../../tables/types';
import { ClearDraft, CreateView } from './viewCommand';
import { Message } from './message';
import { type Ask, type Model } from './model';
import { type Result, applied } from './result';
import { syncDraft } from './draft';
import { project } from './project';
import { replaceRows } from './paste';
import { deletedSelected } from './selection';

const fromDialog = (commands: ReturnType<typeof Dialog.update>['commands']) =>
  Command.mapMessages(commands, message => Message.GotDialog({ message }));

/** Opens the one dialog on a question. */
export const openAsk = (model: Model, ask: Ask): Result => {
  const opened = Dialog.open(model.dialog);

  return { model: { ...model, dialog: opened.model, ask }, commands: fromDialog(opened.commands) };
};

export const gotDialog = (model: Model, message: Dialog.Message): Result => {
  const result = Dialog.update(model.dialog, message);

  return { model: { ...model, dialog: result.model, ask: Predicate.isTagged(result.outMessage, 'Closed') ? null : model.ask }, commands: fromDialog(result.commands) };
};

export const changedAskName = (model: Model, name: string): Result =>
  model.ask && (Predicate.isTagged(model.ask, 'NewView') || Predicate.isTagged(model.ask, 'RenameView') || Predicate.isTagged(model.ask, 'SaveAsNew'))
    ? { model: { ...model, ask: { ...model.ask, name } } } : { model };

const withClosed = (model: Model, result: Result): Result => {
  const closed = Dialog.close(model.dialog);

  return { model: { ...result.model, dialog: closed.model }, commands: [...(result.commands ?? []), ...fromDialog(closed.commands)] };
};

const write = (model: Model, patches: ReadonlyArray<TablePatch>): Result => applied(model, [...patches]);

/** Applies the answer. A name that is blank after trimming does nothing, and the dialog stays open. */
export const confirmedAsk = (model: Model): Result => {
  const ask = model.ask;

  if (!ask || !model.canEdit) return { model };

  return Match.value(ask).pipe(Match.tagsExhaustive({
    NewView: ask => {
      const name = ask.name.trim();

      return name === '' ? { model } : withClosed(model, { model, commands: [CreateView({ key: model.key, name, from: ask.copy ? model.view : null })] });
    },
    SaveAsNew: ask => {
      const name = ask.name.trim();
      const saved = model.saved;

      if (name === '' || !saved) return { model };

      return withClosed(model, { model, commands: [CreateView({ key: model.key, name, from: model.view }), ClearDraft({ pageId: model.pageId, viewId: saved.id })] });
    },
    RenameView: ask => {
      const name = ask.name.trim();

      return name === '' ? { model } : withClosed(model, write(model, [{ kind: 'views:update', id: ask.id, patch: { name } }]));
    },
    DeleteView: ask => {
      const doc = model.doc;
      const fallback = doc?.views.find(view => view.id !== ask.id);

      if (!doc || !fallback || doc.views.length <= 1) return withClosed(model, { model });
      const next = { ...model, activeViewId: model.activeViewId === ask.id || model.saved?.id === ask.id ? fallback.id : model.activeViewId };
      const written = write(next, [{ kind: 'views:delete', id: ask.id }]);
      const synced = syncDraft(written.model);

      return withClosed(model, { model: synced.model, commands: [...(written.commands ?? []), ClearDraft({ pageId: model.pageId, viewId: ask.id }), ...(synced.commands ?? [])] });
    },
    DeleteRows: () => withClosed(model, deletedSelected(model)),
    ReplaceRows: () => withClosed(model, replaceRows(model)),
    DeleteColumn: ask => withClosed(model, write(model, [{ kind: 'columns:delete', id: ask.id }])),
  }));
};

/** The new view arrives from its command with its random id. It is active at once, and the doc reports it a frame later. */
export const createdView = (model: Model, view: NonNullable<Model['saved']>): Result => {
  if (!model.doc) return { model };
  const doc = { ...model.doc, views: [...model.doc.views.filter(item => item.id !== view.id), view] };
  const active = project({ ...model, activeViewId: view.id, draft: null, draftFor: view.id }, doc, model.search);

  return { model: active };
};
