import * as Dialog from '@foldkit/ui/dialog';
import { Schema } from 'effect';
import { uiLanguageSchema } from '@shared/uiLanguage';
import { Tree, Space, Stars, SpaceTag, PageChange, LocalPage, Remote, Template, StarredPage, TreeResult } from './schemas';
import { AssistantSettingsDialog, ConfluenceCredentialsDialog, ConfluenceImportDialog, TokensDialog } from './accountSchemas';
import { CreatePageDialog, NewBaseDialog, SaveBaseDialog } from './createSchemas';
import { GuestEntry } from '../../guestAccess';
import { SidebarLayout } from './layout.pure';

export const Context = Schema.Struct({
  generation: Schema.Number,
  lifetime: Schema.Number,
  space: Schema.String,
  subject: Schema.String,
  userName: Schema.String,
  /** The @handle without the `@`; empty when the person has none. */
  username: Schema.String,
  isAdmin: Schema.Boolean,
  /** Error reporting is on: the user menu offers Report a problem. */
  errorReporting: Schema.Boolean,
  /** A recording of recent actions can go with a report. */
  replayAvailable: Schema.Boolean,
  demo: Schema.Boolean,
  /** Microsoft sign-in is on: Settings offers to link a Microsoft account. */
  microsoftSignIn: Schema.Boolean,
  locale: Schema.String,
  memberships: Schema.Record(Schema.String, Schema.String),
  activeId: Schema.NullOr(Schema.String),
  folderPath: Schema.NullOr(Schema.String),
  graphActive: Schema.Boolean,
});

export type Context = typeof Context.Type;

/** What the browser keeps per space: open nodes and open sections. */
export const Stored = Schema.Struct({
  space: Schema.String,
  expanded: Schema.mutable(Schema.Array(Schema.String)),
  tagsOpen: Schema.Boolean,
  tagsExpanded: Schema.mutable(Schema.Array(Schema.String)),
  agentOpen: Schema.Boolean,
  agentExpanded: Schema.mutable(Schema.Array(Schema.String)),
});

export type Stored = typeof Stored.Type;

export const Scope = Schema.Literals(['tree', 'agent']);

export type Scope = typeof Scope.Type;

/** A row's add menu and its more menu: named so the views build them with `.make`. */
export const RowAddPopup = Schema.TaggedStruct('RowAdd', { id: Schema.String, scope: Scope });

export const RowMorePopup = Schema.TaggedStruct('RowMore', { id: Schema.String, scope: Scope });

export const Popup = Schema.Union([
  Schema.TaggedStruct('Switcher', {}),
  Schema.TaggedStruct('SpaceMenu', {}),
  Schema.TaggedStruct('NewPage', {}),
  Schema.TaggedStruct('AgentAdd', {}),
  RowAddPopup,
  RowMorePopup,
  Schema.TaggedStruct('TagMenu', { tag: Schema.String }),
  Schema.TaggedStruct('Changes', {}),
  Schema.TaggedStruct('UserMenu', {}),
]);

export type Popup = typeof Popup.Type;

export { Remote };

/** What a Markdown import takes: one folder, or one zip file. */
export const ImportInput = Schema.Struct({
  kind: Schema.Literals(['folder', 'zip']), name: Schema.String, size: Schema.Number,
  files: Schema.Array(Schema.Struct({ path: Schema.String, file: Schema.instanceOf(File) })),
});

export type ImportInput = typeof ImportInput.Type;

export const ImportDestination = Schema.Struct({ path: Schema.String, name: Schema.String });

export const PublishSettings = Schema.Struct({
  subdomain: Schema.NullOr(Schema.String), domain: Schema.NullOr(Schema.String), allowDownload: Schema.Boolean, allowAssistant: Schema.Boolean,
  indexing: Schema.Boolean, primaryHost: Schema.Literals(['auto', 'path', 'subdomain', 'domain']),
});

export type PublishSettings = typeof PublishSettings.Type;

export const PublishResponse = Schema.Struct({
  visibility: Schema.Literals(['private', 'instance', 'public']), settings: PublishSettings,
  urls: Schema.Struct({ path: Schema.String, subdomain: Schema.NullOr(Schema.String), domain: Schema.NullOr(Schema.String) }),
  sitesDomain: Schema.NullOr(Schema.String), mainHost: Schema.String,
});

export type PublishResponse = typeof PublishResponse.Type;

export const KeyInfo = Schema.Struct({
  configured: Schema.Boolean, apiKeyName: Schema.NullOr(Schema.String), email: Schema.NullOr(Schema.String), updatedAt: Schema.NullOr(Schema.String),
  updatedBy: Schema.NullOr(Schema.Struct({ id: Schema.String, name: Schema.String })), encryptionAvailable: Schema.Boolean, runtimeAvailable: Schema.Boolean,
});

export type KeyInfo = typeof KeyInfo.Type;

/** The settings of the browser the Settings dialog sets. */
export const ThemeChoice = Schema.Literals(['light', 'dark', 'system']);

export const WidthChoice = Schema.Literals(['narrow', 'wide']);

/** The interface languages: exactly `UiLanguage`. */
export const LanguageChoice = Schema.Literals(uiLanguageSchema.options);

/** The screenshot of a report. The file itself stays in `reportAttachment`: a Model is recorded by DevTools. */
export const Screenshot = Schema.Struct({ name: Schema.String, previewUrl: Schema.String });

export const ReportError = Schema.Literals(['feedback.tooLarge', 'feedback.failed']);

export const MicrosoftLinkState = Schema.Literals(['hidden', 'loading', 'unlinked', 'starting', 'linked']);

export const Dialogs = Schema.Union([
  Schema.TaggedStruct('AssistantKey', { info: Remote(KeyInfo), hasKey: Schema.Boolean, confirmRemove: Schema.Boolean, saving: Schema.Boolean, removing: Schema.Boolean,
    error: Schema.NullOr(Schema.String), pending: Schema.Boolean,
  }),
  Schema.TaggedStruct('Publish', { response: Remote(PublishResponse),
    subdomain: Schema.String, domain: Schema.String, allowDownload: Schema.Boolean, allowAssistant: Schema.Boolean, indexing: Schema.Boolean,
    primaryHost: Schema.Literals(['auto', 'path', 'subdomain', 'domain']),
    /** Waiting for the answer to "Publish this space?" (true) or "Unpublish this space?" (false). */
    confirm: Schema.NullOr(Schema.Boolean), publishing: Schema.Boolean, saving: Schema.Boolean,
    saveError: Schema.NullOr(Schema.String), visibilityError: Schema.NullOr(Schema.String), pending: Schema.Boolean,
  }),
  Schema.TaggedStruct('MarkdownImport', { target: Schema.String, folder: Schema.String, input: Schema.NullOr(ImportInput), retryKey: Schema.String,
    destinations: Remote(Schema.Array(ImportDestination)), over: Schema.Boolean, error: Schema.NullOr(Schema.String), pending: Schema.Boolean,
  }),
  Schema.TaggedStruct('Delete', { id: Schema.String, scope: Scope, pending: Schema.Boolean }),
  Schema.TaggedStruct('Discard', { id: Schema.String, pending: Schema.Boolean }),
  Schema.TaggedStruct('Move', { id: Schema.String, selected: Schema.String, pending: Schema.Boolean }),
  Schema.TaggedStruct('Copy', { id: Schema.String, space: Schema.String, dir: Schema.String, include: Schema.Boolean,
    tree: Remote(TreeResult), pending: Schema.Boolean,
  }),
  Schema.TaggedStruct('Slug', { id: Schema.String, value: Schema.String, pending: Schema.Boolean }),
  Schema.TaggedStruct('CreateSpace', { name: Schema.String, pending: Schema.Boolean, error: Schema.NullOr(Schema.String) }),
  Schema.TaggedStruct('ImageStorage', { value: Schema.Literals(['store', 'repo']), pending: Schema.Boolean, error: Schema.NullOr(Schema.String) }),
  Schema.TaggedStruct('RenameTag', { tag: Schema.String, value: Schema.String, pending: Schema.Boolean }),
  Schema.TaggedStruct('Help', {}),
  Schema.TaggedStruct('Report', { message: Schema.String, screenshot: Schema.NullOr(Screenshot), error: Schema.NullOr(ReportError),
    attachReplay: Schema.Boolean, replayInfo: Schema.Boolean, pending: Schema.Boolean,
  }),
  Schema.TaggedStruct('Settings', { /** What the field shows, and what the server has (or is about to have: a save moves it at once and a failure moves it back). */
    name: Schema.String, savedName: Schema.String, username: Schema.String, savedUsername: Schema.String,
    /** Mirrors the browser's settings, which `settingsStore` owns; null until the first read. */
    theme: Schema.NullOr(ThemeChoice), width: Schema.NullOr(WidthChoice),
    /** The person's Microsoft account: hidden when Microsoft sign-in is off or the list of accounts did not load. */
    microsoft: MicrosoftLinkState,
    /** The code the last link attempt ended with (`microsoftLink.ts`); null when none failed. */
    microsoftError: Schema.NullOr(Schema.String),
  }),
  TokensDialog, AssistantSettingsDialog, ConfluenceCredentialsDialog, ConfluenceImportDialog,
  CreatePageDialog, NewBaseDialog, SaveBaseDialog,
]);

export type Dialogs = typeof Dialogs.Type;

/** The row being dragged. `legal` names, for each row id, the drop zones that row accepts: computed once when the drag starts. */
export const Drag = Schema.Struct({ id: Schema.String, parentPath: Schema.String, scope: Scope, legal: Schema.Record(Schema.String, Schema.String) });

export const Drop = Schema.Struct({ id: Schema.String, zone: Schema.Literals(['before', 'into', 'after']) });

export type Drop = typeof Drop.Type;

export const Model = Schema.Struct({
  context: Context,
  stored: Schema.NullOr(Stored),
  tree: Schema.NullOr(TreeResult),
  treeStatus: Schema.Literals(['loading', 'error', 'ready']),
  localPages: Schema.mutable(Schema.Array(LocalPage)),
  /** The server tree with the pages made on this device laid in. Derived: `withTree` is its only writer. */
  shown: Schema.NullOr(TreeResult),
  reveal: Schema.NullOr(Schema.Struct({ space: Schema.String, pageId: Schema.String })),
  spaces: Schema.NullOr(Schema.mutable(Schema.Array(Space))),
  /** A guest's top-level entries with their role and create (my-access); null for a member or before the answer. */
  guestEntries: Schema.NullOr(Schema.mutable(Schema.Array(GuestEntry))),
  /** A space admin who is not an instance admin may open the assistant analytics. */
  assistantAccess: Schema.Boolean,
  stars: Schema.NullOr(Stars),
  starredPages: Schema.Record(Schema.String, StarredPage),
  tags: Schema.NullOr(Schema.mutable(Schema.Array(SpaceTag))),
  changes: Schema.NullOr(Schema.mutable(Schema.Array(PageChange))),
  templates: Schema.mutable(Schema.Array(Template)),
  templatesFromEndpoint: Schema.NullOr(Schema.mutable(Schema.Array(Template))),
  popup: Schema.NullOr(Popup),
  spaceSearch: Schema.String,
  rename: Schema.NullOr(Schema.Struct({ id: Schema.String, draft: Schema.String, committing: Schema.Boolean })),
  /** What the next file from the shared file input is for. */
  pick: Schema.NullOr(Schema.Struct({ purpose: Schema.Literals(['upload', 'replace']), rowId: Schema.NullOr(Schema.String) })),
  reordering: Schema.Boolean,
  duplicating: Schema.Boolean,
  replacing: Schema.Boolean,
  undoing: Schema.Boolean,
  changesSequence: Schema.Number,
  drag: Schema.NullOr(Drag),
  drop: Schema.NullOr(Drop),
  springSequence: Schema.Number,
  dialog: Schema.NullOr(Dialogs),
  dialogModel: Dialog.Model,
  /** Which sections show, in what order, how dense (spike: malleable UI). Stored per person. */
  layout: SidebarLayout,
  layoutEditor: Schema.Boolean,
  /** settingsStore owns these values; the sidebar watches them for its full lifetime. */
  browser: Schema.NullOr(Schema.Struct({ theme: ThemeChoice, width: WidthChoice })),
});

export type Model = typeof Model.Type;

/**
 * Spike (malleable UI): the sidebar's UI state, the fields Cmd-Z puts back (operator, 2026-11-14: UI state
 * only at first). Open rows and sections, the open menu and the layout. `space` is never restored: an undo
 * step whose space differs from the open space is a conflict.
 */
export const SidebarUi = Schema.Struct({
  space: Schema.String,
  expanded: Schema.Array(Schema.String),
  tagsOpen: Schema.Boolean,
  tagsExpanded: Schema.Array(Schema.String),
  agentOpen: Schema.Boolean,
  agentExpanded: Schema.Array(Schema.String),
  popup: Schema.NullOr(Popup),
  layout: SidebarLayout,
  layoutEditor: Schema.Boolean,
  theme: Schema.NullOr(ThemeChoice),
  width: Schema.NullOr(WidthChoice),
});

export type SidebarUi = typeof SidebarUi.Type;

/** Some fields of `SidebarUi`, without `space`: what one undo or redo step puts back. */
export const SidebarUiPatch = Schema.Struct({
  expanded: Schema.optional(Schema.Array(Schema.String)),
  tagsOpen: Schema.optional(Schema.Boolean),
  tagsExpanded: Schema.optional(Schema.Array(Schema.String)),
  agentOpen: Schema.optional(Schema.Boolean),
  agentExpanded: Schema.optional(Schema.Array(Schema.String)),
  popup: Schema.optional(Schema.NullOr(Popup)),
  layout: Schema.optional(SidebarLayout),
  layoutEditor: Schema.optional(Schema.Boolean),
  theme: Schema.optional(Schema.NullOr(ThemeChoice)),
  width: Schema.optional(Schema.NullOr(WidthChoice)),
});

export type SidebarUiPatch = typeof SidebarUiPatch.Type;

/**
 * Spike (malleable UI): fields of the Confluence import form that the agent may fill and the person may revert
 * (`RestoredForm`). The token is not here: it lives only in its input.
 */
export const ConfluenceFormPatch = Schema.Struct({
  pageUrl: Schema.optional(Schema.String),
  authKind: Schema.optional(Schema.Literals(['pat', 'basic'])),
  email: Schema.optional(Schema.String),
  saveForNextTime: Schema.optional(Schema.Boolean),
  target: Schema.optional(Schema.Literals(['new', 'existing'])),
  existingSpace: Schema.optional(Schema.String),
  newSpaceName: Schema.optional(Schema.String),
  targetPath: Schema.optional(Schema.String),
  includeChildren: Schema.optional(Schema.Boolean),
});

export type ConfluenceFormPatch = typeof ConfluenceFormPatch.Type;

export type TreeResponseModel = typeof TreeResult.Type;

export type TreeNodeValue = typeof Tree.Type;
