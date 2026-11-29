import { Match, Predicate } from 'effect';
import * as Dialog from '@foldkit/ui/dialog';
import * as FoldkitTabs from '@foldkit/ui/tabs';
import { Command as FoldkitCommand } from 'foldkit';
import { type TrashEffects } from '../../fk/uiEffects';
import { type QueryStore } from '../../sidebar/page/store';
import { translator } from '../../sidebar/page/createCommands';
import {
  adoptServerFiles,
  applySaved,
  checkAssetFile,
  isDraftDirty,
  mergeServerFiles,
  parseSiteJson,
  setDraft,
  TAB_FILES,
  withSiteField,
  type SettingsTab,
} from '../appearanceLogic';
import { sanitizeDraftCss } from '../sanitizeDraft';
import { DeleteAsset, Notify, OpenAssetPicker, ReadCurrent, RefetchAppearance, SaveAppearance, SavePublication, TestPdf, UploadAsset } from './command';
import { InsertAtCursor, SyncEditor } from './codeEditor';
import { Message } from './message';
import { SettingsTabs, type FileInfo, type Model, type Role } from './model';
import { ShowPreview } from './previewMount';
import { canSave, pendingChanges, screenOf, valueOf } from './rules';

/** What this screen asks of the root: the tab in the address, a link, and the sidebar's publish dialog. The shell owns that dialog, so two modals never stack. */
export type Out = Readonly<{ _tag: 'SelectTab'; tab: SettingsTab }> | Readonly<{ _tag: 'OpenPublish' }> | Readonly<{ _tag: 'Open'; url: string }>;

export type Commands = ReadonlyArray<FoldkitCommand.Command<Message, never, QueryStore | TrashEffects>>;

export type Result = Readonly<{ model: Model; commands?: Commands; outs?: ReadonlyArray<Out> }>;

export const OTHER_LANGUAGE = '__other__';

const FILES = ['site.json', 'site.css', 'export.css', 'pdf-header.html', 'pdf-footer.html'] as const;

/** The files an editor shows. `site.json` has form fields, not an editor. */
const EDITED = ['site.css', 'export.css', 'pdf-header.html', 'pdf-footer.html'] as const;

export const init = (flags: { space: string; locale: string; role: Role | null; dialogId: string; tabsId: string }): Result => ({
  model: {
    space: flags.space,
    locale: flags.locale,
    role: flags.role,
    spaces: { _tag: 'Loading' },
    appearance: { _tag: 'Loading' },
    publication: { _tag: 'Loading' },
    home: { _tag: 'Loading' },
    drafts: {},
    saving: null,
    conflict: null,
    outcome: null,
    publicSaving: false,
    otherLanguage: false,
    uploadTarget: null,
    uploading: false,
    replacing: null,
    deleting: null,
    deleteBusy: false,
    tabs: FoldkitTabs.init({ id: flags.tabsId, activationMode: 'Automatic' }),
    dialog: Dialog.init({ id: flags.dialogId, focusSelector: '[autofocus]' }),
  },
});

const liftDialog = (result: ReturnType<typeof Dialog.update>): Commands =>
  FoldkitCommand.mapMessages(result.commands, (message): Message => Message.GotDialog({ message }));

const openDialog = (model: Model): Result => {
  const opened = Dialog.open(model.dialog);

  return { model: { ...model, dialog: opened.model }, commands: liftDialog(opened) };
};

const closeDialog = (model: Model): Result => {
  if (!model.dialog.isOpen) return { model };
  const closed = Dialog.close(model.dialog);

  return { model: { ...model, dialog: closed.model }, commands: liftDialog(closed) };
};

/** The stored state a file's draft starts from. */
const storedOf = (model: Model, file: FileInfo['file']) => {
  const stored = Predicate.isTagged(model.appearance, 'Ready') ? model.appearance.data.files.find((item) => item.file === file) : undefined;

  return { content: stored?.content ?? '', etag: stored?.etag ?? null };
};

const edited = (model: Model, file: FileInfo['file'], content: string): Result =>
  !Predicate.isTagged(model.appearance, 'Ready') ? { model } : { model: { ...model, drafts: setDraft(model.drafts, file, content, storedOf(model, file)) } };

const editedSite = (model: Model, key: string, value: string): Result => {
  const current = valueOf(model, 'site.json');

  return parseSiteJson(current).ok ? edited(model, 'site.json', withSiteField(current, key, value)) : { model };
};

const dirtyFiles = (model: Model) => FILES.filter((file) => isDraftDirty(model.drafts[file]));

/** Takes the repository's files; the drafts of `keep` stay on top of them. */
const adopted = (model: Model, theirs: ReadonlyArray<FileInfo>, keep: ReadonlyArray<FileInfo['file']>): Model => ({
  ...model,
  drafts: adoptServerFiles(model.drafts, theirs, keep),
  conflict: null,
});

const resolve = (model: Model, keep: boolean, theirs: ReadonlyArray<FileInfo>): Result => {
  const conflict = model.conflict;

  if (!conflict) return { model };
  const kept = keep ? dirtyFiles(model) : dirtyFiles(model).filter((file) => !conflict.files.includes(file));

  return { model: adopted(model, theirs, kept), commands: keep ? [] : [RefetchAppearance({ space: model.space })] };
};

const uploaded = (model: Model, target: NonNullable<Model['uploadTarget']>, name: string): Result => {
  const closed = closeDialog({ ...model, uploading: false, replacing: null, uploadTarget: null });

  if (target === 'assets') return closed;

  if (target === 'pdf-header.html' || target === 'pdf-footer.html') {
    return { ...closed, commands: [...(closed.commands ?? []), InsertAtCursor({ file: target, text: `<img src="${name}" style="height:24px">` })] };
  }

  const site = editedSite(closed.model, target, name);

  return { model: site.model, commands: closed.commands };
};

const picked = (model: Model, file: File): Result => {
  const check = checkAssetFile(file);
  const t = translator(model.locale);

  if (!check.ok)
    return { model, commands: [Notify({ text: t(check.reason === 'size' ? 'spaceSettings.assets.tooBig' : 'spaceSettings.assets.badName'), tone: 'error' })] };
  const blob = file.slice(0, file.size, check.type);

  if (Predicate.isTagged(model.appearance, 'Ready') && model.appearance.data.assets.some((asset) => asset.name === check.name)) {
    return openDialog({ ...model, replacing: { name: check.name, file: blob } });
  }

  return { model: { ...model, uploading: true }, commands: [upload(model, check.name, blob, false)] };
};

const upload = (model: Model, name: string, file: Blob, replace: boolean) =>
  UploadAsset({ space: model.space, name, file, replace, target: model.uploadTarget ?? 'assets', locale: model.locale });

const testPdf = (model: Model): Result => {
  if (model.saving !== null) return { model };
  const noPages = (): Result => ({ model, commands: [Notify({ text: translator(model.locale)('spaceSettings.pdf.noPages'), tone: 'error' })] });

  return Match.value(model.home).pipe(Match.tagsExhaustive({
    Loading: () => ({ model }),
    Failed: noPages,
    Ready: (home): Result => {
      if (home.id === null) return noPages();
      const changes = pendingChanges(model, 'pdf');

      return {
        model: changes.length > 0 ? { ...model, saving: 'pdf', conflict: null, outcome: null } : model,
        commands: [TestPdf({ space: model.space, homeId: home.id, changes })],
      };
    },
  }));
};

const changePublication = (model: Model, patch: (typeof Message.ChangedPublication.Type)['patch']): Result => {
  const publication = model.publication;

  if (!Predicate.isTagged(publication, 'Ready') || publication.response.visibility !== 'public' || model.publicSaving) return { model };

  return {
    model: { ...model, publicSaving: true },
    commands: [SavePublication({ space: model.space, settings: { ...publication.response.settings, ...patch }, locale: model.locale })],
  };
};

const step = (model: Model, message: Message): Result =>
  Message.match<Result>(message, {
    RestoredUi: ({ space, patch }) =>
      space !== model.space || !model.conflict || patch.diffOpen === undefined
        ? { model }
        : { model: { ...model, conflict: { ...model.conflict, diffOpen: patch.diffOpen } } },
    RestoredForm: ({ space, tab, patch }) => {
      if (space !== model.space || screenOf(model) !== 'Page' || !Predicate.isTagged(model.appearance, 'Ready')) return { model };
      let next = model;

      if (tab === 'site') {
        for (const key of ['title', 'tagline', 'description', 'lang', 'ogImage', 'favicon', 'logo'] as const) {
          const value = patch[key];

          if (value !== undefined) next = editedSite(next, key, value).model;
        }

        if (patch.otherLanguage !== undefined) next = { ...next, otherLanguage: patch.otherLanguage };
      } else {
        for (const file of TAB_FILES[tab]) {
          if (file === 'site.json') continue;
          const value = patch[file];

          if (value !== undefined) next = edited(next, file, value).model;
        }
      }

      return { model: next };
    },
    ChangedLocale: ({ locale }) => ({ model: { ...model, locale } }),
    ChangedRole: ({ role }) => ({ model: { ...model, role } }),
    GotSpaces: ({ spaces }) => ({ model: { ...model, spaces } }),
    GotAppearance: ({ appearance }) => {
      if (!Predicate.isTagged(appearance, 'Ready')) return { model: Predicate.isTagged(model.appearance, 'Ready') ? model : { ...model, appearance } };

      return { model: { ...model, appearance, drafts: mergeServerFiles(model.drafts, appearance.data.files) } };
    },
    GotPublication: ({ publication }) => ({ model: Predicate.isTagged(model.publication, 'Ready') && !Predicate.isTagged(publication, 'Ready') ? model : { ...model, publication } }),
    GotHome: ({ home }) => ({ model: { ...model, home } }),
    GotTabs: ({ message: inner }) => {
      const result = SettingsTabs.update(model.tabs, inner);
      const selected = Predicate.isTagged(result.outMessage, 'Selected') ? result.outMessage.value : null;

      return {
        model: { ...model, tabs: result.model },
        commands: FoldkitCommand.mapMessages(result.commands ?? [], (value): Message => Message.GotTabs({ message: value })),
        outs: selected === null ? [] : [{ _tag: 'SelectTab', tab: selected }],
      };
    },
    GotDialog: ({ message: inner }) => {
      const result = Dialog.update(model.dialog, inner);
      const closed = Predicate.isTagged(result.outMessage, 'Closed');

      return {
        model: { ...model, dialog: result.model, replacing: closed ? null : model.replacing, deleting: closed ? null : model.deleting },
        commands: liftDialog(result),
      };
    },
    PressedRetry: () =>
      Predicate.isTagged(model.appearance, 'Failed')
        ? { model: { ...model, appearance: { _tag: 'Loading' } }, commands: [RefetchAppearance({ space: model.space })] }
        : { model },
    EditedFile: ({ file, content }) => edited(model, file, content),
    EditedSite: ({ key, value }) => editedSite(model, key, value),
    ChoseLanguage: ({ value }) =>
      value === OTHER_LANGUAGE ? { model: { ...model, otherLanguage: true } } : editedSite({ ...model, otherLanguage: false }, 'lang', value),
    PressedInsert: ({ file, text }) => ({ model, commands: [InsertAtCursor({ file, text })] }),
    PressedSave: ({ tab }) =>
      !canSave(model, tab)
        ? { model }
        : {
            model: { ...model, saving: tab, conflict: null, outcome: null },
            commands: [SaveAppearance({ space: model.space, tab, changes: pendingChanges(model, tab) })],
          },
    PressedDiscard: ({ tab }) => {
      const drafts = { ...model.drafts };

      for (const file of TAB_FILES[tab]) {
        const entry = drafts[file];

        if (entry) drafts[file] = { ...entry, draft: null };
      }

      return { model: { ...model, drafts, outcome: null } };
    },
    PressedTestPdf: () => testPdf(model),
    SavedAppearance: ({ tab, sent, next, at }) => ({
      model: {
        ...model,
        saving: null,
        appearance: { _tag: 'Ready', data: next },
        drafts: applySaved(model.drafts, [...sent], next.files),
        outcome: { tab, savedAt: at, failure: null },
      },
    }),
    FailedSave: ({ tab, failure }) => ({ model: { ...model, saving: null, outcome: { tab, savedAt: null, failure } } }),
    Conflicted: ({ tab, files, theirs }) => ({
      model: { ...model, saving: null, outcome: null, conflict: { tab, files, theirs: [...theirs], diffOpen: false } },
    }),
    ToggledDiff: () => (model.conflict ? { model: { ...model, conflict: { ...model.conflict, diffOpen: !model.conflict.diffOpen } } } : { model }),
    PressedReload: () =>
      model.conflict && model.conflict.theirs.length === 0
        ? { model, commands: [ReadCurrent({ space: model.space, keep: false, locale: model.locale })] }
        : resolve(model, false, model.conflict?.theirs ?? []),
    PressedKeepMine: () =>
      model.conflict && model.conflict.theirs.length === 0
        ? { model, commands: [ReadCurrent({ space: model.space, keep: true, locale: model.locale })] }
        : resolve(model, true, model.conflict?.theirs ?? []),
    ReadCurrent: ({ keep, files }) => (files === null ? { model } : resolve(model, keep, files)),
    PressedUpload: ({ target }) =>
      model.uploading || !Predicate.isTagged(model.appearance, 'Ready') ? { model } : { model: { ...model, uploadTarget: target }, commands: [OpenAssetPicker()] },
    PickedAsset: ({ files }) => (files[0] === undefined || model.uploadTarget === null || model.uploading ? { model } : picked(model, files[0])),
    AssetExists: ({ name, file }) => openDialog({ ...model, uploading: false, replacing: { name, file } }),
    UploadedAsset: ({ target, name }) => uploaded(model, target, name),
    FailedUpload: () => closeDialog({ ...model, uploading: false, replacing: null, uploadTarget: null }),
    ConfirmedReplace: () =>
      model.replacing === null || model.uploading
        ? { model }
        : { model: { ...model, uploading: true }, commands: [upload(model, model.replacing.name, model.replacing.file, true)] },
    AskedDelete: ({ name }) => (model.deleting === null ? openDialog({ ...model, deleting: name }) : { model }),
    ConfirmedDelete: () =>
      model.deleting === null || model.deleteBusy
        ? { model }
        : { model: { ...model, deleteBusy: true }, commands: [DeleteAsset({ space: model.space, name: model.deleting, locale: model.locale })] },
    Deleted: () => closeDialog({ ...model, deleting: null, deleteBusy: false }),
    FailedDelete: () => ({ model: { ...model, deleteBusy: false } }),
    ChangedPublication: ({ patch }) => changePublication(model, patch),
    SettledPublication: () => ({ model: { ...model, publicSaving: false } }),
    PressedChange: () => ({ model, outs: [{ _tag: 'OpenPublish' }] }),
    OpenedLink: ({ url }) => ({ model, outs: [{ _tag: 'Open', url }] }),
    // Spike (malleable UI): the root's agent host takes it before this update.
    ChoseStage: () => ({ model }),
    EffectFinished: () => ({ model }),
  });

/**
 * The editors and the preview frame are DOM objects: whatever text the Model gives a file that a typed change did not make,
 * they are told. A screen that cannot show the editors (no access, loading, forbidden) has none to tell.
 */
export const update = (model: Model, message: Message): Result => {
  const result = step(model, message);

  if (screenOf(result.model) !== 'Page') return result;

  const sync =
    Predicate.isTagged(message, 'EditedFile')
      ? []
      : EDITED.filter((file) => valueOf(model, file) !== valueOf(result.model, file)).map((file) => SyncEditor({ file, text: valueOf(result.model, file) }));

  const css = valueOf(result.model, 'site.css');
  const preview = valueOf(model, 'site.css') !== css ? [ShowPreview({ css: sanitizeDraftCss(css, model.space).css })] : [];

  return sync.length + preview.length === 0 ? result : { ...result, commands: [...(result.commands ?? []), ...sync, ...preview] };
};
