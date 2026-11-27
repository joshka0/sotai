import { Predicate } from 'effect';
import { normalizeTagInput } from '../../properties/propertyValues';
import { extensionForKind, getPageSlugInfo, isFreeNameKind, isValidFileName, isValidSlug, normalizeFileName } from '../slugUtils';
import { dirname } from '../treeUtils';
import { ChangeSlug, CopyPage, CreateSpace, LoadCopyTree, MovePage, RenameTag, SaveAssetMode } from './dialogCommands';
import { closeDialog, gotDialog, openDialog } from './dialogs';
import { DeletePage, DiscardLocalPage } from './rowCommands';
import { Message } from './message';
import { type Dialogs, type Model } from './model';
import { locate } from './selectors';
import { Out, type Result } from './types';
import { importUpdate, submitImport } from './updateImport';
import { publishUpdate } from './updatePublish';
import { keyUpdate, submitKey } from './updateKey';
import { openReport, reportUpdate, submitReport } from './updateReport';
import { settingsUpdate } from './updateSettings';
import { assistantUpdate } from './updateAssistant';
import { confluenceUpdate, submitConfluenceImport } from './updateConfluence';
import { confirmUpdate } from './updateConfirm';
import { tokensUpdate } from './updateTokens';
import { createUpdate, submitCreate } from './updateCreate';

const where = (model: Model) => ({ space: model.context.space, locale: model.context.locale });

/** What a slug or file-name field holds, and whether the dialog may save it. */
export const slugState = (model: Model, id: string, value: string) => {
  const located = locate(model, id);

  if (!located) return null;
  const { node } = located;
  const freeName = isFreeNameKind(node.kind);
  const info = getPageSlugInfo(node.path, node.kind);
  const trimmed = freeName ? normalizeFileName(value, node.kind) : value.trim();
  const valid = freeName ? isValidFileName(value, node.kind) : isValidSlug(trimmed);

  return { node, freeName, info, trimmed, valid, unchanged: trimmed === info.slug, extension: extensionForKind(node.kind) };
};

export const tagState = (tag: string, value: string) => {
  const target = normalizeTagInput(value);

  return { target, valid: target !== null, unchanged: target === tag };
};

const pending = (model: Model, dialog: Dialogs): Model => ({ ...model, dialog: { ...dialog, pending: true } as Dialogs });

const submit = (model: Model): Result => {
  const dialog = model.dialog;

  if (!dialog || ('pending' in dialog && dialog.pending)) return { model };

  switch (dialog._tag) {
    case 'Help': case 'Settings': case 'Tokens': case 'AssistantSettings': case 'ConfluenceCredentials': return { model };
    case 'ConfluenceImport': return submitConfluenceImport(model);
    case 'Report': return submitReport(model);
    case 'MarkdownImport': return submitImport(model);
    case 'Publish': return { model };
    case 'CreatePage': case 'NewBase': case 'SaveBase': return submitCreate(model) ?? { model };
    case 'AssistantKey': return submitKey(model);
    case 'Delete': return { model: pending(model, dialog), commands: [DeletePage({ ...where(model), id: dialog.id })] };
    case 'Discard': return { model: pending(model, dialog), commands: [DiscardLocalPage({ ...where(model), id: dialog.id })] };
    case 'Move': {
      const located = locate(model, dialog.id);

      if (!located || dialog.selected === dirname(located.node.path)) return { model };

      return { model: pending(model, dialog), commands: [MovePage({ ...where(model), id: dialog.id, to: dialog.selected })] };
    }

    case 'Copy': {
      if (Predicate.isTagged(dialog.tree, 'Loading') || !dialog.space) return { model };

      return { model: pending(model, dialog), commands: [CopyPage({ ...where(model), id: dialog.id, toSpace: dialog.space, toParentPath: dialog.dir, includeChildren: dialog.include })] };
    }

    case 'Slug': {
      const state = slugState(model, dialog.id, dialog.value);

      if (!state || !state.valid || state.unchanged) return { model };

      return { model: pending(model, dialog), commands: [ChangeSlug({ ...where(model), id: dialog.id, slug: state.trimmed, freeName: state.freeName })] };
    }

    case 'CreateSpace': {
      const name = dialog.name.trim();

      return name ? { model: pending(model, dialog), commands: [CreateSpace({ locale: model.context.locale, name })] } : { model };
    }

    case 'ImageStorage': {
      const current = model.spaces?.find(entry => entry.slug === model.context.space)?.assetMode ?? 'store';

      if (dialog.value === current) return { model };

      return { model: { ...model, dialog: { ...dialog, pending: true, error: null } }, commands: [SaveAssetMode({ ...where(model), value: dialog.value })] };
    }

    case 'RenameTag': {
      const state = tagState(dialog.tag, dialog.value);

      if (!state.valid || state.unchanged || state.target === null) return { model };

      return { model: pending(model, dialog), commands: [RenameTag({ ...where(model), from: dialog.tag, to: state.target })] };
    }
  }
};

export const dialogUpdate = (model: Model, message: Message): Result | null => {
  const dialog = model.dialog;

  const imported = importUpdate(model, message) ?? publishUpdate(model, message) ?? keyUpdate(model, message) ?? reportUpdate(model, message) ?? settingsUpdate(model, message)
    ?? tokensUpdate(model, message) ?? confirmUpdate(model, message) ?? assistantUpdate(model, message) ?? confluenceUpdate(model, message) ?? createUpdate(model, message);

  if (imported) return imported;

  switch (message._tag) {
    case 'GotDialog': return gotDialog(model, message.message);
    case 'OpenedHelp': return openDialog(model, { _tag: 'Help' });
    case 'OpenedReport': return openReport(model);
    case 'ClosedDialog': return closeDialog(model);
    case 'SubmittedDialog': return submit(model);
    case 'ChangedValue': {
      if (Predicate.isTagged(dialog, 'Slug') || Predicate.isTagged(dialog, 'RenameTag')) return { model: { ...model, dialog: { ...dialog, value: message.value } } };

      if (Predicate.isTagged(dialog, 'CreateSpace')) return { model: { ...model, dialog: { ...dialog, name: message.value } } };

      return { model };
    }

    case 'PickedTarget': {
      if (Predicate.isTagged(dialog, 'Move')) return { model: { ...model, dialog: { ...dialog, selected: message.value } } };

      if (Predicate.isTagged(dialog, 'Copy')) return { model: { ...model, dialog: { ...dialog, dir: message.value } } };

      if (Predicate.isTagged(dialog, 'ImageStorage') && (message.value === 'store' || message.value === 'repo')) return { model: { ...model, dialog: { ...dialog, value: message.value } } };

      return { model };
    }

    case 'PickedCopySpace': {
      if (!Predicate.isTagged(dialog, 'Copy')) return { model };

      return { model: { ...model, dialog: { ...dialog, space: message.space, dir: '', tree: { _tag: 'Loading' } } }, commands: [LoadCopyTree({ space: message.space })] };
    }

    case 'LoadedCopyTree': {
      if (!Predicate.isTagged(dialog, 'Copy') || dialog.space !== message.space) return { model };

      return { model: { ...model, dialog: { ...dialog, tree: message.tree ? { _tag: 'Ready', value: message.tree } : { _tag: 'Failed' } } } };
    }

    case 'ToggledInclude': return Predicate.isTagged(dialog, 'Copy') ? { model: { ...model, dialog: { ...dialog, include: message.value } } } : { model };
    case 'DialogSettled': {
      if (!dialog || !('pending' in dialog) || !dialog.pending) return { model };

      return message.ok ? closeDialog(model) : { model: { ...model, dialog: { ...dialog, pending: false } as Dialogs } };
    }

    case 'CopiedPage': return { ...closeDialog(model), outs: [Out.Navigate({ url: `/s/${message.space}/p/${message.id}` })] };
    case 'CreatedSpace': return { ...closeDialog(model), outs: [Out.RefreshSession(), Out.Navigate({ url: `/s/${message.slug}` })] };
    case 'DialogFailed': {
      if (Predicate.isTagged(dialog, 'ImageStorage')) return { model: { ...model, dialog: { ...dialog, pending: false, error: message.text } } };

      if (Predicate.isTagged(dialog, 'CreateSpace')) return { model: { ...model, dialog: { ...dialog, pending: false, error: message.text } } };

      return { model };
    }

    default: return null;
  }
};
