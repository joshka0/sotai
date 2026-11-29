import { Predicate } from 'effect';
import { type PageKind } from '@shared/contracts';
import { canReorder, computeReorder } from '../reorderPages';
import { getPageSlugInfo, isFreeNameKind } from '../slugUtils';
import { childDirOf, dirname, resolvePlusTargetDir } from '../treeUtils';
import { CopyLink, FocusElement, OpenPicker, ResetPicker, ToggleStar } from './command';
import { CreateAgentPage, CreateFromTemplate, CreatePage, UploadFile } from './createCommands';
import { closeDialog, openDialog } from './dialogs';
import { Message } from './message';
import { type Model } from './model';
import { openPublish } from './updatePublish';
import { openKey } from './updateKey';
import { openReport } from './updateReport';
import { openSettings } from './updateSettings';
import { openAssistantSettings } from './updateAssistant';
import { openConfluenceCredentials, openConfluenceImport } from './updateConfluence';
import { openTokens } from './updateTokens';
import { openNewBase } from './updateCreate';
import { openFolderPicker, openImport, openZipPicker } from './updateImport';
import { DuplicatePage, RenamePage, ReorderPages, ReplaceFile } from './rowCommands';
import { canEdit, locate, type Located } from './selectors';
import { LoadCopyTree } from './dialogCommands';
import { withNode, withStored } from './tree';
import { join, Out, type Result } from './types';

/** A route inside the open space. */
const inSpace = (model: Model, path: string): Out => Out.Navigate({ url: `/s/${model.context.space}${path}` });

const home = (model: Model): Out => inSpace(model, '');

const where = (model: Model) => ({ space: model.context.space, locale: model.context.locale });

const contextTarget = (model: Model) => ({ _tag: 'Context' as const, activeId: model.context.activeId, folderPath: model.context.folderPath });

const folderTarget = (located: Located) => ({ _tag: 'Folder' as const, path: childDirOf(located.node), rowId: located.node.id });

const KINDS = new Set(['doc', 'board', 'table', 'form']);

/** A create item from the top menu or a row: `scope` says which. */
const create = (model: Model, kind: string, row: Located | null): Result => ({
  model: { ...model, popup: null },
  commands: [CreatePage({ ...where(model), kind, target: row ? folderTarget(row) : contextTarget(model) })],
});

const withPick = (model: Model, purpose: 'upload' | 'replace', rowId: string | null, input: string): Result => ({
  model: { ...model, popup: null, pick: { purpose, rowId } }, commands: [OpenPicker({ id: input })],
});

/** The row menu: each item acts on the row it was opened for. */
const rowItem = (model: Model, located: Located, item: string): Result => {
  const { node } = located;
  const base: Model = { ...model, popup: null };

  switch (item) {
    case 'up': case 'down': {
      if (model.reordering || !canReorder(located.siblings, node.id, item)) return { model: base };

      return { model: { ...base, reordering: true }, commands: [ReorderPages({ ...where(model), id: node.id, orders: computeReorder(located.siblings, node.id, item) })] };
    }

    case 'copyLink': return { model: base, commands: [CopyLink({ ...where(model), id: node.id })] };
    case 'rename': return { model: { ...base, rename: { id: node.id, draft: node.title, committing: false } }, commands: [FocusElement({ id: 'sidebar-rename-input' })] };
    case 'slug': return openDialog(base, { _tag: 'Slug', id: node.id, value: getPageSlugInfo(node.path, node.kind).slug, pending: false });
    case 'replace': return model.replacing ? { model: base } : withPick(base, 'replace', node.id, 'sidebar-replace-input');
    case 'move': return openDialog(base, { _tag: 'Move', id: node.id, selected: dirname(node.path), pending: false });
    case 'duplicate': return model.duplicating ? { model: base }
      : { model: { ...base, duplicating: true }, commands: [DuplicatePage({ ...where(model), id: node.id, title: node.title })] };
    case 'copyTo': {
      const space = model.context.space;

      return openDialog(base, { _tag: 'Copy', id: node.id, space, dir: '', include: true,
        tree: model.tree ? { _tag: 'Ready', value: model.tree } : { _tag: 'Loading' }, pending: false },
      model.tree ? [] : [LoadCopyTree({ space })]);
    }

    case 'delete': return openDialog(base, { _tag: 'Delete', id: node.id, scope: located.scope, pending: false });
    case 'discard': return openDialog(base, { _tag: 'Discard', id: node.id, pending: false });
    default: return { model: base };
  }
};

const menuItem = (model: Model, item: string): Result => {
  const popup = model.popup;
  const [group, ...rest] = item.split(':');
  const value = rest.join(':');

  if (group === 'go') return { model: { ...model, popup: null, spaceSearch: '' }, outs: [Out.Navigate({ url: `/s/${value}` })] };

  if (item === 'new-space') return openDialog({ ...model, spaceSearch: '' }, { _tag: 'CreateSpace', name: '', pending: false, error: null });

  if (group === 'import') return { model, commands: [value === 'folder' ? openFolderPicker() : openZipPicker()] };

  if (group === 'space') return spaceItem(model, value);

  if (group === 'user') return userItem(model, value);

  if (group === 'tag' && Predicate.isTagged(popup, 'TagMenu')) return openDialog(model, { _tag: 'RenameTag', tag: popup.tag, value: popup.tag, pending: false });
  const row = Predicate.isTagged(popup, 'RowAdd') || Predicate.isTagged(popup, 'RowMore') ? locate(model, popup.id) : null;

  if (group === 'row') return row ? rowItem(model, row, value) : { model: { ...model, popup: null } };
  const forRow = Predicate.isTagged(popup, 'RowAdd') ? row : null;

  if (Predicate.isTagged(popup, 'AgentAdd') && group === 'create') return { model: { ...model, popup: null }, commands: [CreateAgentPage({ ...where(model), kind: value })] };
  const target = forRow ? folderTarget(forRow) : contextTarget(model);

  if (group === 'create' && KINDS.has(value)) return create(model, value, forRow);

  if (item === 'base') {
    const dir = forRow ? childDirOf(forRow.node) : '';

    return openNewBase({ ...model, popup: null }, forRow ? dir : contextDir(model));
  }

  if (item === 'upload') return withPick(model, 'upload', forRow ? forRow.node.id : null, 'sidebar-upload-input');

  if (group === 'template') {
    const template = model.templates.find(entry => entry.id === value);

    return template ? { model: { ...model, popup: null }, commands: [CreateFromTemplate({ ...where(model), template, target, author: model.context.userName })] } : { model: { ...model, popup: null } };
  }

  return { model: { ...model, popup: null } };
};

/** The folder of the open page, from the tree in hand: a dialog that must open at once cannot wait for a fresh read. */
const contextDir = (model: Model): string =>
  resolvePlusTargetDir(model.shown?.tree ?? [], model.context.activeId ?? undefined, model.context.folderPath ?? undefined);

const spaceItem = (model: Model, item: string): Result => {
  const space = model.context.space;
  const base: Model = { ...model, popup: null };

  switch (item) {
    case 'import': return openImport(base);
    case 'members': return { model: base, outs: [Out.OpenMembers()] };
    case 'assistantKey': return openKey(base);
    case 'publish': return openPublish(base);
    case 'settings': return { model: base, outs: [Out.Navigate({ url: `/s/${encodeURIComponent(space)}/settings` })] };
    case 'trash': return { model: base, outs: [Out.Navigate({ url: `/trash?space=${encodeURIComponent(space)}` })] };
    case 'siteAppearance': return { model: base, outs: [Out.Navigate({ url: `/s/${encodeURIComponent(space)}/settings?tab=site` })] };
    case 'imageStorage': {
      const current = model.spaces?.find(entry => entry.slug === space)?.assetMode ?? 'store';

      return openDialog(base, { _tag: 'ImageStorage', value: current, pending: false, error: null });
    }

    default: return { model: base };
  }
};

const ROUTE: Readonly<Record<string, string>> = { analytics: '/admin/assistant', activity: '/admin/activity', general: '/admin/general', users: '/admin/users', spaces: '/admin/spaces', trash: '/trash', sharedLinks: '/shared-links' };

/** The user menu: a dialog, a route (the Tours page among them) or sign out. */
const userItem = (model: Model, item: string): Result => {
  const base: Model = { ...model, popup: null };

  if (item === 'settings') return openSettings(base);

  if (item === 'help') return openDialog(base, { _tag: 'Help' });

  if (item === 'layout') return { model: { ...base, layoutEditor: true } };

  if (item === 'report') return openReport(base);

  if (item === 'tokens') return openTokens(base);

  if (item === 'confluence') return openConfluenceCredentials(base);

  if (item === 'import') return openConfluenceImport(base);

  if (item === 'assistantSettings') return openAssistantSettings(base);
  const route = ROUTE[item];

  if (route) return { model: base, outs: [Out.Navigate({ url: route })] };

  if (item === 'tours') return { model: base, outs: [inSpace(model, '/tours')] };

  if (item === 'signOut') return { model: base, outs: [Out.SignOut()] };

  return { model: base };
};

const popupFor = (model: Model, id: string, kind: 'add' | 'more'): Result => {
  const located = locate(model, id);

  if (!located) return { model };
  const popup = { _tag: kind === 'add' ? 'RowAdd' as const : 'RowMore' as const, id, scope: located.scope };
  const same = model.popup?._tag === popup._tag && model.popup.id === id;

  return { model: { ...model, popup: same ? null : popup } };
};

const committed = (model: Model): Result => {
  const rename = model.rename;
  const located = rename ? locate(model, rename.id) : null;

  if (!rename || rename.committing || !located) return { model };
  const title = rename.draft.trim();

  if (!title || title === located.node.title) return { model: { ...model, rename: null } };

  return { model: { ...model, rename: { ...rename, draft: title, committing: true } }, commands: [RenamePage({ ...where(model), id: rename.id, title })] };
};

const picked = (model: Model, files: ReadonlyArray<File>, purpose: 'upload' | 'replace'): Result => {
  const pick = model.pick;
  const reset = ResetPicker({ id: purpose === 'upload' ? 'sidebar-upload-input' : 'sidebar-replace-input' });
  const file = files[0];

  if (!pick || pick.purpose !== purpose || !file) return { model: { ...model, pick: null }, commands: [reset] };
  const next: Model = { ...model, pick: null };

  if (purpose === 'replace') {
    return pick.rowId ? { model: { ...next, replacing: true }, commands: [reset, ReplaceFile({ ...where(model), id: pick.rowId, file })] } : { model: next, commands: [reset] };
  }

  const row = pick.rowId ? locate(model, pick.rowId) : null;

  return { model: next, commands: [reset, UploadFile({ ...where(model), file, target: row ? folderTarget(row) : contextTarget(model) })] };
};

const dialogDone = (model: Model, tag: 'Delete' | 'Discard', id: string, ok: boolean): Result => {
  const dialog = model.dialog;

  if (!dialog || dialog._tag !== tag || dialog.id !== id) return { model };

  if (!ok) return { model: { ...model, dialog: { ...dialog, pending: false } } };
  const closed = closeDialog(model);

  return join(model, closed, model.context.activeId === id ? { model: closed.model, outs: [home(model)] } : null);
};

export const rowUpdate = (model: Model, message: Message): Result | null => {
  switch (message._tag) {
    case 'RowClicked': {
      if (model.rename?.id === message.id) return { model };
      const located = locate(model, message.id);
      const open = inSpace(model, `/p/${message.id}`);

      if (!located?.node.children.length) return { model, outs: [open] };
      const current = model.context.activeId === message.id;

      return { ...withNode(model, message.id, located.scope, current ? 'toggle' : true), outs: current ? [] : [open] };
    }

    case 'OpenedPage': return { model, outs: [Out.Navigate({ url: `/s/${message.space}/p/${message.id}` })] };
    case 'FolderClicked': {
      const located = locate(model, message.id);

      if (!located) return { model };
      const current = model.context.folderPath === message.path;

      return { ...withNode(model, message.id, located.scope, current ? 'toggle' : true), outs: current ? [] : [inSpace(model, `/d/${message.path}`)] };
    }

    case 'HomeClicked': return { model, outs: [home(model)] };
    case 'GraphClicked': return { model, outs: [inSpace(model, '/graph'), Out.CloseMobile()] };
    case 'RowContextMenu': {
      const located = locate(model, message.id);

      if (!located || located.node.kind === 'folder' || model.rename?.id === message.id) return { model };

      return located.scope === 'agent' || canEdit(model) ? popupFor(model, message.id, 'more') : { model, commands: [CopyLink({ ...where(model), id: message.id })] };
    }

    case 'RowActionClicked': return popupFor(model, message.id, message.action);
    case 'OpenedPopup': return { model: { ...model, popup: message.popup, spaceSearch: '' } };
    case 'ClosedPopup': {
      const popup = model.popup;
      const trigger = popup ? triggerId(popup) : null;

      return { model: { ...model, popup: null, spaceSearch: '' }, commands: message.restoreFocus && trigger ? [FocusElement({ id: trigger })] : [] };
    }

    case 'PickedItem': return menuItem(model, message.item);
    case 'ChangedSpaceSearch': return { model: { ...model, spaceSearch: message.value } };
    case 'ToggledStar': {
      const list = message.kind === 'space' ? model.stars?.spaces : model.stars?.pages;

      return { model, commands: [ToggleStar({ kind: message.kind, id: message.id, starred: !(list ?? []).includes(message.id) })] };
    }

    case 'EditedRename': return model.rename && !model.rename.committing ? { model: { ...model, rename: { ...model.rename, draft: message.draft } } } : { model };
    case 'CommittedRename': return committed(model);
    case 'CancelledRename': return { model: { ...model, rename: null } };
    case 'PickedUpload': return picked(model, message.files, 'upload');
    case 'PickedReplacement': return picked(model, message.files, 'replace');
    case 'CreatedPage': {
      const row = message.rowId ? withNode(model, message.rowId, 'tree', true) : { model, commands: [] };
      const section = message.scope === 'agent' ? withStored(row.model, { agentOpen: true }, 'agentOpen') : { model: row.model, commands: [] };

      return { model: section.model, commands: [...row.commands, ...section.commands], outs: [inSpace(model, `/p/${message.page.id}`)] };
    }

    case 'RenameSettled': return { model: { ...model, rename: model.rename?.id === message.id ? null : model.rename } };
    case 'DeleteSettled': return dialogDone(model, 'Delete', message.id, message.ok);
    case 'DiscardSettled': return dialogDone(model, 'Discard', message.id, message.ok);
    case 'ReorderSettled': return { model: { ...model, reordering: false } };
    case 'DuplicateSettled': return { model: { ...model, duplicating: false }, outs: message.id ? [inSpace(model, `/p/${message.id}`)] : [] };
    case 'ReplaceSettled': return { model: { ...model, replacing: false } };
    case 'UndoSettled': return { model: { ...model, undoing: false }, outs: message.goHome ? [home(model)] : [] };
    default: return null;
  }
};

export const triggerId = (popup: NonNullable<Model['popup']>): string => {
  switch (popup._tag) {
    case 'Switcher': return 'sidebar-switcher-trigger';
    case 'SpaceMenu': return 'sidebar-space-menu-trigger';
    case 'NewPage': return 'sidebar-new-page-trigger';
    case 'AgentAdd': return 'sidebar-agent-add-trigger';
    case 'RowAdd': return `sidebar-row-add-${popup.id}`;
    case 'RowMore': return `sidebar-row-more-${popup.id}`;
    case 'TagMenu': return `sidebar-tag-menu-${popup.tag}`;
    case 'Changes': return 'sidebar-changes-trigger';
    case 'UserMenu': return 'sidebar-user-menu-trigger';
  }
};

