import { spaceRoleSchema } from '@shared/contracts';
import * as Dialog from '@foldkit/ui/dialog';
import * as Tabs from '@foldkit/ui/tabs';
import { Schema } from 'effect';
import { Failure } from '../../fk/failure';
import { PublishResponse } from '../../sidebar/page/model';

export const Role = Schema.Literals(spaceRoleSchema.options);

export type Role = typeof Role.Type;

export const SettingsTab = Schema.Literals(['site', 'appearance', 'pdf']);

export const FileName = Schema.Literals(['site.json', 'site.css', 'export.css', 'pdf-header.html', 'pdf-footer.html']);

/** One file of `.folio/` as the server states it. */
export const FileInfo = Schema.Struct({
  file: FileName, path: Schema.String, exists: Schema.Boolean, etag: Schema.NullOr(Schema.String), content: Schema.String,
  source: Schema.Literals(['sotai', 'none']), warnings: Schema.mutable(Schema.Array(Schema.String)),
});

export type FileInfo = typeof FileInfo.Type;

export const Asset = Schema.Struct({ name: Schema.String, size: Schema.Number, url: Schema.NullOr(Schema.String) });

export type Asset = typeof Asset.Type;

export const Appearance = Schema.Struct({
  files: Schema.mutable(Schema.Array(FileInfo)), assets: Schema.mutable(Schema.Array(Asset)), isPublic: Schema.Boolean,
});

export type Appearance = typeof Appearance.Type;

/** A 403 on the appearance read is the files forbidden text, not a failure to retry. */
export const AppearanceState = Schema.Union([
  Schema.TaggedStruct('Loading', {}),
  Schema.TaggedStruct('Forbidden', {}),
  Schema.TaggedStruct('Failed', { failure: Failure }),
  Schema.TaggedStruct('Ready', { data: Appearance }),
]);

export type AppearanceState = typeof AppearanceState.Type;

export const PublicState = Schema.Union([
  Schema.TaggedStruct('Loading', {}),
  Schema.TaggedStruct('Failed', {}),
  Schema.TaggedStruct('Ready', { response: PublishResponse }),
]);

export type PublicState = typeof PublicState.Type;

/** What the space list says about this space; `info` is null when the list does not name it. */
export const SpacesState = Schema.Union([
  Schema.TaggedStruct('Loading', {}),
  Schema.TaggedStruct('Failed', {}),
  Schema.TaggedStruct('Ready', { info: Schema.NullOr(Schema.Struct({ name: Schema.String, role: Schema.NullOr(Role) })) }),
]);

export type SpacesState = typeof SpacesState.Type;

/** The page "Test PDF" prints: the space's home page, else the first document. `id` is null for a space with no page. */
export const HomeState = Schema.Union([
  Schema.TaggedStruct('Loading', {}),
  Schema.TaggedStruct('Failed', {}),
  Schema.TaggedStruct('Ready', { id: Schema.NullOr(Schema.String) }),
]);

export type HomeState = typeof HomeState.Type;

const Base = Schema.Struct({ content: Schema.String, etag: Schema.NullOr(Schema.String) });

export const Entry = Schema.Struct({ base: Base, draft: Schema.NullOr(Schema.String) });

/** The editor's text per file. `base` keeps the etag the editor started from; `draft` is null while the editor shows the stored text. */
export const Drafts = Schema.Struct({
  'site.json': Schema.optional(Entry), 'site.css': Schema.optional(Entry), 'export.css': Schema.optional(Entry),
  'pdf-header.html': Schema.optional(Entry), 'pdf-footer.html': Schema.optional(Entry),
});

/** A save that lost the race with a commit in the repository: nothing was written. `theirs` is empty when the 409 body held no files. */
export const Conflict = Schema.Struct({
  tab: SettingsTab, files: Schema.Array(FileName), theirs: Schema.mutable(Schema.Array(FileInfo)), diffOpen: Schema.Boolean,
});

/** The last save of a tab: when it went through, or why it failed. */
export const Outcome = Schema.Struct({ tab: SettingsTab, savedAt: Schema.NullOr(Schema.Number), failure: Schema.NullOr(Failure) });

/** Which control asked for the file that is being picked: an image field of `site.json`, the asset list, or the logo of a PDF editor. */
export const UploadTarget = Schema.Literals(['ogImage', 'favicon', 'logo', 'assets', 'pdf-header.html', 'pdf-footer.html']);

export type UploadTarget = typeof UploadTarget.Type;

export const Pending = Schema.Struct({ name: Schema.String, file: Schema.instanceOf(Blob) });

export const Model = Schema.Struct({
  space: Schema.String,
  locale: Schema.String,
  /** The viewer's role from the session. The space list fills in when the session has none. */
  role: Schema.NullOr(Role),
  spaces: SpacesState,
  appearance: AppearanceState,
  publication: PublicState,
  home: HomeState,
  drafts: Drafts,
  saving: Schema.NullOr(SettingsTab),
  conflict: Schema.NullOr(Conflict),
  outcome: Schema.NullOr(Outcome),
  publicSaving: Schema.Boolean,
  otherLanguage: Schema.Boolean,
  /** The file picker is open for this control. */
  uploadTarget: Schema.NullOr(UploadTarget),
  uploading: Schema.Boolean,
  /** A name that exists already: waiting for the answer to Replace. */
  replacing: Schema.NullOr(Pending),
  deleting: Schema.NullOr(Schema.String),
  deleteBusy: Schema.Boolean,
  tabs: Tabs.Model,
  dialog: Dialog.Model,
});

export type Model = typeof Model.Type;

export const SettingsUiPatch = Schema.Struct({ diffOpen: Schema.optional(Schema.Boolean) });

export const SettingsFormPatch = Schema.Struct({
  title: Schema.optional(Schema.String), tagline: Schema.optional(Schema.String), description: Schema.optional(Schema.String),
  lang: Schema.optional(Schema.String), ogImage: Schema.optional(Schema.String), favicon: Schema.optional(Schema.String), logo: Schema.optional(Schema.String),
  otherLanguage: Schema.optional(Schema.Boolean),
  'site.css': Schema.optional(Schema.String), 'export.css': Schema.optional(Schema.String),
  'pdf-header.html': Schema.optional(Schema.String), 'pdf-footer.html': Schema.optional(Schema.String),
});

export const SettingsTabs = Tabs.create<typeof SettingsTab.Type>();
