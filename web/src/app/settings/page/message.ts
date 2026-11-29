import * as Dialog from '@foldkit/ui/dialog';
import * as Tabs from '@foldkit/ui/tabs';
import { Schema } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import { Failure } from '../../fk/failure';
import { Appearance, AppearanceState, FileInfo, FileName, HomeState, PublicState, Role, SettingsFormPatch, SettingsTab, SettingsUiPatch, SpacesState, UploadTarget } from './model';

/** One changed file of a save, with the etag the editor started from. */
export const Change = Schema.Struct({ file: FileName, content: Schema.String, etag: Schema.NullOr(Schema.String) });

export type Change = typeof Change.Type;

export const Message = defineMessageUnion({
  RestoredUi: { space: Schema.String, patch: SettingsUiPatch },
  RestoredForm: { space: Schema.String, tab: SettingsTab, patch: SettingsFormPatch },
  /** Spike (malleable UI): the person keeps (`keep`) or reverts the agent's staged values of this tab. The root's agent host takes it. */
  ChoseStage: { keep: Schema.Boolean },
  ChangedLocale: { locale: Schema.String },
  ChangedRole: { role: Schema.NullOr(Role) },
  GotSpaces: { spaces: SpacesState },
  GotAppearance: { appearance: AppearanceState },
  GotPublication: { publication: PublicState },
  GotHome: { home: HomeState },
  GotTabs: { message: Tabs.Message },
  GotDialog: { message: Dialog.Message },
  PressedRetry: {},
  /** The editor's text of a file: a typed change, or a placeholder or logo inserted at the caret. */
  EditedFile: { file: FileName, content: Schema.String },
  EditedSite: { key: Schema.String, value: Schema.String },
  ChoseLanguage: { value: Schema.String },
  PressedInsert: { file: FileName, text: Schema.String },
  PressedSave: { tab: SettingsTab },
  PressedDiscard: { tab: SettingsTab },
  PressedTestPdf: {},
  SavedAppearance: { tab: SettingsTab, sent: Schema.Array(Change), next: Appearance, at: Schema.Number },
  FailedSave: { tab: SettingsTab, failure: Failure },
  Conflicted: { tab: SettingsTab, files: Schema.Array(FileName), theirs: Schema.Array(FileInfo) },
  ToggledDiff: {},
  PressedReload: {},
  PressedKeepMine: {},
  /** The repository's files, read again after a conflict that came without them. `keep` is Keep mine; otherwise Reload. */
  ReadCurrent: { keep: Schema.Boolean, files: Schema.NullOr(Schema.Array(FileInfo)) },
  PressedUpload: { target: UploadTarget },
  PickedAsset: { files: Schema.Array(Schema.instanceOf(File)) },
  AssetExists: { name: Schema.String, file: Schema.instanceOf(Blob) },
  UploadedAsset: { target: UploadTarget, name: Schema.String },
  FailedUpload: {},
  ConfirmedReplace: {},
  AskedDelete: { name: Schema.String },
  ConfirmedDelete: {},
  Deleted: {},
  FailedDelete: {},
  ChangedPublication: { patch: Schema.Struct({ indexing: Schema.optional(Schema.Boolean), primaryHost: Schema.optional(Schema.Literals(['auto', 'path', 'subdomain', 'domain'])) }) },
  SettledPublication: {},
  PressedChange: {},
  OpenedLink: { url: Schema.String },
  EffectFinished: {},
});

export type Message = typeof Message.Type;
