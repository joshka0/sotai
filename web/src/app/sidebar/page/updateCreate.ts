import { CreatePageDialog, NewBaseDialog, SaveBaseDialog } from './createSchemas';
import { Predicate } from 'effect';
import { isValidFileName, normalizeFileName } from '../slugUtils';
import { saveAsBaseDraft } from '../../../bases/baseSource';
import { basesText, labelOf } from './baseRules';
import { CreateBase, CreateSavedBase } from './baseCommand';
import { FocusElement } from './command';
import { CreateNewPage } from './createPageCommand';
import { clashFor, nameAfterKind, placeFor, placesAndPages, TASK_BOARD_TITLE } from './createRules';
import { closeDialog, openDialog } from './dialogs';
import { type Message } from './message';
import { type Dialogs, type Model } from './model';
import { canManage } from './selectors';
import { Out, type Result } from './types';
import { openPublish } from './updatePublish';

export const KIND_BUTTON_ID = (kind: string): string => `sidebar-create-kind-${kind}`;

/** The quick switcher's task board action: New page with the task board chosen, its name filled in and no folder to pick. */
export const openTaskBoard = (model: Model): Result =>
  openDialog(model, CreatePageDialog.make({ name: TASK_BOARD_TITLE, kind: 'taskboard', path: '', fold: false, pending: false, error: null }));

/** New page in a folder ("" = the top level), opened from the folder screen: a page of the Page kind, no name yet. */
export const openNewPage = (model: Model, path: string): Result =>
  openDialog(model, CreatePageDialog.make({ name: '', kind: 'doc', path, fold: false, pending: false, error: null }));

/** New base in a folder ("" = the space root), with the default name. */
export const openNewBase = (model: Model, dir: string): Result =>
  openDialog(model, NewBaseDialog.make({ name: basesText(model.context.locale)('new.defaultName'), dir, scoped: true, picking: false, filter: '', pending: false, error: null }));

/** Save as base from a search: the name, the folder and the file text come from the query. */
export const openSaveBase = (model: Model, query: string): Result => {
  const t = basesText(model.context.locale);
  const draft = saveAsBaseDraft(query, t('defaultView'), t('saveAs.defaultName'));

  return openDialog(model, SaveBaseDialog.make({ query, ...draft, pending: false, error: null }));
};

const where = (model: Model) => ({ space: model.context.space, locale: model.context.locale });

/** The three dialogs share the submit message. A double press finds `pending` set and sends nothing. */
export const submitCreate = (model: Model): Result | null => {
  const dialog = model.dialog;

  switch (dialog?._tag) {
    case 'CreatePage': {
      const { places, pages } = placesAndPages(model.tree);
      const place = placeFor(dialog.kind, dialog.path, places);
      const title = dialog.name.trim();

      if (!title || dialog.pending || clashFor(pages, title, place.path)) return { model };

      return { model: { ...model, dialog: { ...dialog, pending: true, error: null } },
        commands: [CreateNewPage({ space: model.context.space, title, kind: dialog.kind, parentId: place.id, parentPath: place.path, administersSpace: canManage(model) })] };
    }

    case 'NewBase': {
      if (dialog.pending || !isValidFileName(dialog.name, 'base')) return { model };
      const rootLabel = basesText(model.context.locale)('new.rootLabel');

      return { model: { ...model, dialog: { ...dialog, pending: true, error: null } },
        commands: [CreateBase({ ...where(model), dir: dialog.dir, title: normalizeFileName(dialog.name, 'base'), limitTo: dialog.scoped && dialog.dir !== '' ? dialog.dir : '', location: labelOf(model.tree, dialog.dir, rootLabel) })] };
    }

    case 'SaveBase': {
      if (dialog.pending || !dialog.name.trim()) return { model };

      return { model: { ...model, dialog: { ...dialog, pending: true, error: null } },
        commands: [CreateSavedBase({ space: model.context.space, parentPath: dialog.folder.trim().replace(/^\/+|\/+$/g, ''), title: dialog.name.trim(), source: dialog.source })] };
    }

    default: return null;
  }
};

const url = (space: string, id: string): string => `/s/${encodeURIComponent(space)}/p/${encodeURIComponent(id)}`;

export const createUpdate = (model: Model, message: Message): Result | null => {
  const dialog = model.dialog;
  const set = (next: Dialogs, commands: Result['commands'] = []): Result => ({ model: { ...model, dialog: next }, commands });

  switch (message._tag) {
    case 'OpenedTaskBoard': return openTaskBoard(model);
    case 'OpenedNewPage': return openNewPage(model, message.path);
    case 'OpenedPublish': return openPublish(model);
    case 'OpenedNewBase': return openNewBase(model, message.dir);
    case 'OpenedSaveBase': return openSaveBase(model, message.query);
    // A page made by a dialog that was closed meanwhile still opens, as React did: a task board is revealed and opened.
    case 'PageMade': {
      const closed = Predicate.isTagged(dialog, 'CreatePage') ? closeDialog(model) : { model };

      return { ...closed, outs: message.taskBoard ? [Out.Navigate({ url: url(message.space, message.id) })] : [] };
    }

    case 'BaseCreated': {
      const closed = Predicate.isTagged(dialog, 'NewBase') || Predicate.isTagged(dialog, 'SaveBase') ? closeDialog(model) : { model };

      return { ...closed, outs: [message.configure ? Out.NavigateToNewBase({ url: url(message.space, message.id), pageId: message.id }) : Out.Navigate({ url: url(message.space, message.id) })] };
    }

    case 'PageMakeFailed': return Predicate.isTagged(dialog, 'CreatePage') ? set({ ...dialog, pending: false, error: message.text }) : { model };
    case 'BaseFailed': return Predicate.isTagged(dialog, 'NewBase') || Predicate.isTagged(dialog, 'SaveBase') ? set({ ...dialog, pending: false, error: message.text }) : { model };
    case 'EditedPageName': return Predicate.isTagged(dialog, 'CreatePage') ? set({ ...dialog, name: message.value }) : { model };
    case 'ChosePageKind': return Predicate.isTagged(dialog, 'CreatePage')
      ? set({ ...dialog, kind: message.kind, name: nameAfterKind(dialog.name, message.kind) }, message.viaKey ? [FocusElement({ id: KIND_BUTTON_ID(message.kind) })] : []) : { model };
    case 'ChosePagePlace': return Predicate.isTagged(dialog, 'CreatePage') ? set({ ...dialog, path: message.path }) : { model };
    case 'ToggledPageFold': return Predicate.isTagged(dialog, 'CreatePage') ? set({ ...dialog, fold: !dialog.fold }) : { model };
    case 'OpenedExistingPage': return Predicate.isTagged(dialog, 'CreatePage') ? { ...closeDialog(model), outs: [Out.Navigate({ url: url(model.context.space, message.id) })] } : { model };
    case 'EditedBaseField': {
      if (Predicate.isTagged(dialog, 'NewBase')) {
        if (message.field === 'name') return set({ ...dialog, name: message.value });

        if (message.field === 'filter') return set({ ...dialog, filter: message.value });
      }

      if (Predicate.isTagged(dialog, 'SaveBase')) {
        if (message.field === 'name') return set({ ...dialog, name: message.value });

        if (message.field === 'folder') return set({ ...dialog, folder: message.value });
      }

      return { model };
    }

    case 'ToggledBasePicker': return Predicate.isTagged(dialog, 'NewBase') && !dialog.pending ? set({ ...dialog, picking: !dialog.picking }) : { model };
    // Picking the folder that is chosen already leaves the list open, as the React list did.
    case 'PickedBaseDir': return Predicate.isTagged(dialog, 'NewBase') && message.dir !== dialog.dir ? set({ ...dialog, dir: message.dir, picking: false, filter: '' }) : { model };
    case 'ChoseBaseScope': return Predicate.isTagged(dialog, 'NewBase') && !dialog.pending ? set({ ...dialog, scoped: message.scoped }) : { model };
    default: return null;
  }
};
