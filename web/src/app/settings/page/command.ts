import { type QueryClient } from '@tanstack/react-query';
import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { api, ApiError } from '../../api';
import { attempt } from '../../fk/attempt';
import { failureOf } from '../../fk/failure';
import { exportUrl } from '../../export/pageExport';
import { type TrashEffects } from '../../fk/uiEffects';
import { captureSession, isCurrentSession } from '../../fk/session/unauthorized';
import { toast } from '../../sidebar/page/command';
import { errorMessage, translator } from '../../sidebar/page/createCommands';
import { publicSettingsKey } from '../../sidebar/page/publishCommand';
import { PublishSettings } from '../../sidebar/page/model';
import { QueryStore } from '../../sidebar/page/store';
import { filesFromConflictBody } from '../appearanceLogic';
import { Change, Message } from './message';
import { Appearance, Asset, FileInfo, SettingsTab, UploadTarget } from './model';

export const appearanceKey = (space: string) => ['space-appearance', space] as const;

const NOT_SHAPED = { status: null, message: '' } as const;

/** The settings answer is the full state; an answer that is not shaped so is read again once. */
const stateOf = (space: string, response: unknown) =>
  Schema.is(Appearance)(response) ? Effect.succeed(response) : attempt(() => api.getSpaceAppearance(space)).pipe(
    Effect.flatMap(next => Schema.is(Appearance)(next) ? Effect.succeed(next) : Effect.fail(new ApiError(0, ''))));

/** A 409 names the files that differ from the repository, or all changed files when its body held none. */
const failedSave = (tab: typeof SettingsTab.Type, changes: ReadonlyArray<Change>) => (error: unknown): Effect.Effect<typeof Message.FailedSave.Type | typeof Message.Conflicted.Type> => {
  if (!(error instanceof ApiError && error.status === 409)) return Effect.succeed(Message.FailedSave({ tab, failure: failureOf(error) }));
  const theirs = filesFromConflictBody(error.body).filter(Schema.is(FileInfo));
  const differing = changes.filter(change => theirs.length === 0 || theirs.find(file => file.file === change.file)?.etag !== change.etag).map(change => change.file);

  return Effect.succeed(Message.Conflicted({ tab, files: differing.length > 0 ? differing : changes.map(change => change.file), theirs }));
};

/** One commit for the tab's changed files. The answer replaces the cached state, so every reader sees it. */
const saveEffect = (space: string, tab: typeof SettingsTab.Type, changes: ReadonlyArray<Change>) => Effect.gen(function* () {
  const store = yield* QueryStore;
  const response = yield* attempt(() => api.putSpaceAppearance(space, { changes: [...changes] }));
  const next = yield* stateOf(space, response);
  store.client().setQueryData(appearanceKey(space), next);

  return Message.SavedAppearance({ tab, sent: changes, next, at: Date.now() });
}).pipe(Effect.catch(failedSave(tab, changes)));

export const SaveAppearance = Command.define('SettingsSaveAppearance', {
  args: { space: Schema.String, tab: SettingsTab, changes: Schema.Array(Change) },
  messages: [Message.SavedAppearance, Message.FailedSave, Message.Conflicted],
  execute: ({ space, tab, changes }) => saveEffect(space, tab, changes),
});

/**
 * "Test PDF": a tab opens inside the press, so a popup blocker lets it through. Unsaved edits are saved first, and the tab
 * is pointed at the PDF only when the save went through and the session is still the one that pressed.
 */
export const TestPdf = Command.define('SettingsTestPdf', {
  args: { space: Schema.String, homeId: Schema.String, changes: Schema.Array(Change) },
  messages: [Message.SavedAppearance, Message.FailedSave, Message.Conflicted, Message.EffectFinished],
  execute: ({ space, homeId, changes }) => {
    let popup: Window | null = null;

    return Effect.gen(function* () {
      const stamp = captureSession();

      if (!stamp) return Message.EffectFinished();
      popup = changes.length > 0 ? window.open('', '_blank') : null;
      const message = changes.length === 0 ? null : yield* saveEffect(space, 'pdf', changes);

      if ((message === null || message._tag === 'SavedAppearance') && isCurrentSession(stamp)) {
        const url = exportUrl(homeId, 'pdf');

        if (popup) popup.location.href = url; else window.open(url, '_blank');
      } else popup?.close();

      return message ?? Message.EffectFinished();
    }).pipe(Effect.onInterrupt(() => Effect.sync(() => popup?.close())));
  },
});

/** The repository's files after a conflict that came without them: read them, and keep them for the cache too. */
export const ReadCurrent = Command.define('SettingsReadCurrent', {
  args: { space: Schema.String, keep: Schema.Boolean, locale: Schema.String },
  messages: [Message.ReadCurrent, Message.EffectFinished],
  execute: ({ space, keep, locale }) => Effect.flatMap(QueryStore, store => attempt(() => api.getSpaceAppearance(space)).pipe(
    Effect.flatMap(fresh => Schema.is(Appearance)(fresh) ? Effect.succeed(fresh) : Effect.fail(new ApiError(0, ''))),
    Effect.tap(fresh => Effect.sync(() => store.client().setQueryData(appearanceKey(space), fresh))),
    Effect.map(fresh => Message.ReadCurrent({ keep, files: fresh.files })),
    Effect.catch(error => toast(errorMessage(locale, error, 'spaceSettings.loadFailed'), 'error').pipe(Effect.as(Message.EffectFinished()))),
  )),
});

/** Reads the appearance state again; the observer reports it. */
export const RefetchAppearance = Command.define('SettingsRefetchAppearance', {
  args: { space: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ space }) => Effect.flatMap(QueryStore, store => attempt(() => store.client().invalidateQueries({ queryKey: appearanceKey(space) }))).pipe(
    Effect.catch(() => Effect.void), Effect.as(Message.EffectFinished())),
});

const withAssets = (client: QueryClient, space: string, change: (assets: ReadonlyArray<Asset>) => Asset[]) =>
  client.setQueryData<Appearance>(appearanceKey(space), previous => previous ? { ...previous, assets: change(previous.assets) } : previous);

/** Uploads the file as the raw body. A name that exists answers 409, and the screen asks before it replaces. */
export const UploadAsset = Command.define('SettingsUploadAsset', {
  args: { space: Schema.String, name: Schema.String, file: Schema.instanceOf(Blob), replace: Schema.Boolean, target: UploadTarget, locale: Schema.String },
  messages: [Message.UploadedAsset, Message.AssetExists, Message.FailedUpload],
  execute: ({ space, name, file, replace, target, locale }) => Effect.flatMap(QueryStore, store => attempt(() => api.uploadSpaceAsset(space, file, { name, replace })).pipe(
    Effect.tap(info => Effect.sync(() => withAssets(store.client(), space, assets =>
      [...assets.filter(asset => asset.name !== info.name), info].sort((a, b) => a.name.localeCompare(b.name))))),
    Effect.tap(info => toast(translator(locale)('spaceSettings.assets.uploaded', { name: info.name }), 'info')),
    Effect.map(info => Message.UploadedAsset({ target, name: info.name })),
    Effect.catch((error): Effect.Effect<typeof Message.FailedUpload.Type | typeof Message.AssetExists.Type, never, TrashEffects> => !replace && error instanceof ApiError && error.status === 409
      ? Effect.succeed(Message.AssetExists({ name, file }))
      : toast(errorMessage(locale, error, 'spaceSettings.assets.uploadFailed'), 'error').pipe(Effect.as(Message.FailedUpload()))),
  )),
});

export const DeleteAsset = Command.define('SettingsDeleteAsset', {
  args: { space: Schema.String, name: Schema.String, locale: Schema.String },
  messages: [Message.Deleted, Message.FailedDelete],
  execute: ({ space, name, locale }) => Effect.flatMap(QueryStore, store => attempt(() => api.deleteSpaceAsset(space, name)).pipe(
    Effect.tap(() => Effect.sync(() => withAssets(store.client(), space, assets => assets.filter(asset => asset.name !== name)))),
    Effect.tap(() => toast(translator(locale)('spaceSettings.assets.deleted', { name }), 'info')),
    Effect.as(Message.Deleted()),
    Effect.catch(error => toast(errorMessage(locale, error, 'spaceSettings.assets.deleteFailed'), 'error').pipe(Effect.as(Message.FailedDelete()))),
  )),
});

/** Indexing and the primary address apply at once, as one save of the site options. */
export const SavePublication = Command.define('SettingsSavePublication', {
  args: { space: Schema.String, settings: PublishSettings, locale: Schema.String },
  messages: [Message.SettledPublication],
  execute: ({ space, settings, locale }) => Effect.flatMap(QueryStore, store => attempt(() => api.updateSpacePublicSettings(space, settings)).pipe(
    Effect.tap(saved => Effect.sync(() => store.client().setQueryData([...publicSettingsKey(space)], saved))),
    Effect.tap(() => toast(translator(locale)('publish.saved'), 'info')),
    Effect.catch(error => toast(errorMessage(locale, error, 'publish.saveFailed'), 'error')),
    Effect.as(Message.SettledPublication()),
  )),
});

/** A refused file shows its reason; nothing is sent. */
export const Notify = Command.define('SettingsNotify', {
  args: { text: Schema.String, tone: Schema.Literals(['error', 'info']) },
  messages: [Message.EffectFinished],
  execute: ({ text, tone }) => toast(text, tone).pipe(Effect.as(Message.EffectFinished())),
});

/** Opens the file picker of the page. The input is emptied first, so the same file can be picked again. */
export const OpenAssetPicker = Command.define('SettingsOpenAssetPicker', {
  messages: [Message.EffectFinished],
  execute: Effect.sync(() => {
    const input = document.getElementById(ASSET_INPUT);

    if (input instanceof HTMLInputElement) { input.value = ''; input.click(); }

    return Message.EffectFinished();
  }),
});

export const ASSET_INPUT = 'settings-asset-input';
