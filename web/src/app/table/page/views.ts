import * as FoldkitMenu from '@foldkit/ui/menu';
import * as FoldkitTabs from '@foldkit/ui/tabs';
import { Command } from 'foldkit';
import { openAsk } from './ask';
import { syncDraft } from './draft';
import { Message } from './message';
import { type Model } from './model';
import { project } from './project';
import { type Result, applied, chain } from './result';
import { ClearDraft, CreateView } from './viewCommand';
import type { DraftableFields } from '../../../tables/views/viewDraft';

export type ViewAction = 'rename' | 'duplicate' | 'delete';

export type AddViewAction = 'empty' | 'copy';

export const ViewTabs = FoldkitTabs.create<string>();

export const ViewMenu = FoldkitMenu.create<ViewAction>();

export const AddViewMenu = FoldkitMenu.create<AddViewAction>();

const selectView = (model: Model, id: string): Result => {
  if (id === model.saved?.id) return { model };

  return syncDraft(project({ ...model, activeViewId: id, draft: null }, model.doc, model.search));
};

export const gotTabs = (model: Model, message: FoldkitTabs.Message): Result => {
  const result = ViewTabs.update(model.tabs, message);
  const own: Result = { model: { ...model, tabs: result.model }, commands: Command.mapMessages(result.commands ?? [], inner => Message.GotTabs({ message: inner })) };

  return result.outMessage?._tag === 'Selected' ? chain(own, next => selectView(next, result.outMessage?._tag === 'Selected' ? result.outMessage.value : '')) : own;
};

export const gotViewMenu = (model: Model, message: FoldkitMenu.Message): Result => {
  const result = ViewMenu.update(model.viewMenu, message);
  const own: Result = { model: { ...model, viewMenu: result.model }, commands: Command.mapMessages(result.commands ?? [], inner => Message.GotViewMenu({ message: inner })) };
  const chosen = result.outMessage?._tag === 'Selected' ? result.outMessage.value : null;
  const saved = model.saved;

  if (!chosen || !saved || !model.canEdit) return own;

  if (chosen === 'rename') return chain(own, next => openAsk(next, { _tag: 'RenameView', id: saved.id, name: saved.name }));

  if (chosen === 'delete') return (model.doc?.views.length ?? 0) > 1 ? chain(own, next => openAsk(next, { _tag: 'DeleteView', id: saved.id })) : own;

  return { ...own, commands: [...(own.commands ?? []), CreateView({ key: model.key, name: `${saved.name} 2`, from: saved })] };
};

export const gotAddViewMenu = (model: Model, message: FoldkitMenu.Message): Result => {
  const result = AddViewMenu.update(model.addViewMenu, message);
  const own: Result = { model: { ...model, addViewMenu: result.model }, commands: Command.mapMessages(result.commands ?? [], inner => Message.GotAddViewMenu({ message: inner })) };
  const chosen = result.outMessage?._tag === 'Selected' ? result.outMessage.value : null;

  if (!chosen || !model.canEdit) return own;

  return chain(own, next => openAsk(next, { _tag: 'NewView', copy: chosen === 'copy', name: next.labels.newView }));
};

/** Writes the draft to the saved view in one change, then drops the draft. */
export const savedChanges = (model: Model): Result => {
  const { saved, draft } = model;

  if (!saved || !draft || !model.canEdit) return { model };
  const patch: DraftableFields = { ...draft };
  const written = applied({ ...model, draft: null }, [{ kind: 'views:update', id: saved.id, patch }]);

  return { model: written.model, commands: [...(written.commands ?? []), ClearDraft({ pageId: model.pageId, viewId: saved.id })] };
};

export const askedSaveAsNew = (model: Model): Result =>
  model.draft && model.canEdit ? openAsk(model, { _tag: 'SaveAsNew', name: model.labels.newView }) : { model };

/** A stored draft arrives after the page opened. A change made in between wins over it. */
export const loadedDraft = (model: Model, viewId: string, draft: Model['draft']): Result =>
  viewId !== model.saved?.id || viewId !== model.draftFor || model.draft !== null ? { model } : { model: project({ ...model, draft }, model.doc, model.search) };
