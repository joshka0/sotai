import * as Dialog from '@foldkit/ui/dialog';
import { Schema } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import { Context, ImportInput, SidebarUiPatch, ConfluenceFormPatch, KeyInfo, Popup, PublishResponse, LanguageChoice, ReportError, Scope, Stored, ThemeChoice, WidthChoice } from './model';
import { LocalPage, PageChange, Space, SpaceTag, Stars, StarredPage, Template, TreeResult } from './schemas';
import { PageKindChoice } from './createSchemas';
import { Density, SectionId } from './layout.pure';
import { GuestEntry } from '../../guestAccess';
import { ApiToken, AssistantSettingsValue, ConfluenceCredential, Connection, ImportJobValue, McpTab, ModelsValue } from './accountSchemas';

const Status = Schema.Literals(['loading', 'error', 'ready']);

const Zone = Schema.Literals(['before', 'into', 'after']);

const Created = { id: Schema.String, path: Schema.String };

export const Message = defineMessageUnion({
  // Where the sidebar is: sent by the root whenever the route, session or language changes.
  Synced: { context: Context },
  // Data that arrives from the shared query cache.
  GotTree: { space: Schema.String, status: Status, tree: Schema.NullOr(TreeResult) },
  GotLocalPages: { pages: Schema.mutable(Schema.Array(LocalPage)) },
  GotSpaces: { spaces: Schema.NullOr(Schema.mutable(Schema.Array(Space))) },
  GotAssistantAccess: { allowed: Schema.Boolean },
  /** A guest's entries of `space` (my-access); null when the answer failed or is not shaped. */
  GotMyAccess: { space: Schema.String, entries: Schema.NullOr(Schema.mutable(Schema.Array(GuestEntry))) },
  GotStars: { stars: Schema.NullOr(Stars) },
  GotTags: { tags: Schema.NullOr(Schema.mutable(Schema.Array(SpaceTag))) },
  GotChanges: { changes: Schema.NullOr(Schema.mutable(Schema.Array(PageChange))) },
  GotTemplates: { templates: Schema.NullOr(Schema.mutable(Schema.Array(Template))) },
  GotReveal: { reveal: Schema.NullOr(Schema.Struct({ space: Schema.String, pageId: Schema.String })) },
  LoadedStored: { stored: Stored },
  LoadedStarredPage: { id: Schema.String, page: StarredPage },
  // The tree.
  RetriedTree: {},
  RowClicked: { id: Schema.String },
  RowToggled: { id: Schema.String },
  OpenedPage: { space: Schema.String, id: Schema.String },
  RowContextMenu: { id: Schema.String },
  RowActionClicked: { id: Schema.String, action: Schema.Literals(['add', 'more']) },
  FolderClicked: { id: Schema.String, path: Schema.String },
  // Popups: menus, the space switcher and the change list.
  OpenedPopup: { popup: Popup },
  ClosedPopup: { restoreFocus: Schema.Boolean },
  PickedItem: { item: Schema.String },
  ChangedSpaceSearch: { value: Schema.String },
  ToggledStar: { kind: Schema.Literals(['space', 'page']), id: Schema.String },
  // Rename in place.
  EditedRename: { draft: Schema.String },
  CommittedRename: {},
  CancelledRename: {},
  // Files chosen from the pickers.
  PickedUpload: { files: Schema.Array(Schema.instanceOf(File)) },
  PickedReplacement: { files: Schema.Array(Schema.instanceOf(File)) },
  // Results of commands.
  CreatedPage: { page: Schema.Struct(Created), local: Schema.Boolean, rowId: Schema.NullOr(Schema.String), scope: Scope },
  CreateFailed: {},
  RenameSettled: { id: Schema.String, ok: Schema.Boolean },
  DeleteSettled: { id: Schema.String, ok: Schema.Boolean },
  DiscardSettled: { id: Schema.String, ok: Schema.Boolean },
  ReorderSettled: {},
  DuplicateSettled: { id: Schema.NullOr(Schema.String) },
  ReplaceSettled: {},
  DropSettled: {},
  UndoSettled: { pageId: Schema.NullOr(Schema.String), goHome: Schema.Boolean },
  // Drag and drop, from the tree root's delegated listeners.
  DragStarted: { id: Schema.String },
  DragOver: { id: Schema.String, zone: Zone },
  DragLeft: { id: Schema.String },
  DragEnded: {},
  Dropped: { id: Schema.String, zone: Zone },
  SpringOpenDue: { id: Schema.String, sequence: Schema.Number },
  // The undo list.
  ChangesHovered: { open: Schema.Boolean },
  ChangesCloseDue: { sequence: Schema.Number },
  UndoRequested: { id: Schema.NullOr(Schema.String) },
  // Sections.
  ToggledTags: {},
  ToggledTagNode: { tag: Schema.String },
  PickedTag: { tag: Schema.String },
  ToggledAgent: {},
  GraphClicked: {},
  HomeClicked: {},
  // Dialogs.
  GotDialog: { message: Dialog.Message },
  ClosedDialog: {},
  ChangedValue: { value: Schema.String },
  PickedTarget: { value: Schema.String },
  PickedCopySpace: { space: Schema.String },
  LoadedCopyTree: { space: Schema.String, tree: Schema.NullOr(TreeResult) },
  ToggledInclude: { value: Schema.Boolean },
  SubmittedDialog: {},
  DialogSettled: { ok: Schema.Boolean },
  CopiedPage: { space: Schema.String, id: Schema.String },
  CreatedSpace: { slug: Schema.String },
  DialogFailed: { text: Schema.String },
  PickedImportTarget: { space: Schema.String },
  PickedImportFolder: { path: Schema.String },
  PickedInput: { kind: Schema.Literals(['folder', 'zip']), files: Schema.Array(Schema.instanceOf(File)) },
  DroppedInput: { input: Schema.NullOr(ImportInput) },
  InputDragged: { over: Schema.Boolean },
  RetryKeyMade: { key: Schema.String },
  LoadedDestinations: { space: Schema.String, destinations: Schema.NullOr(Schema.Array(Schema.Struct({ path: Schema.String, name: Schema.String }))) },
  ImportSettled: { id: Schema.NullOr(Schema.String), text: Schema.NullOr(Schema.String) },
  LoadedPublish: { response: Schema.NullOr(PublishResponse), error: Schema.NullOr(Schema.String) },
  RetriedPublish: {},
  ChangedPublishField: { field: Schema.Literals(['subdomain', 'domain']), value: Schema.String },
  ToggledPublishFlag: { flag: Schema.Literals(['allowDownload', 'allowAssistant', 'indexing']), value: Schema.Boolean },
  PickedPrimaryHost: { host: Schema.String },
  AskedVisibility: { publish: Schema.Boolean },
  CancelledVisibility: {},
  ConfirmedVisibility: {},
  VisibilitySettled: { text: Schema.NullOr(Schema.String) },
  SavedPublish: { response: Schema.NullOr(PublishResponse), text: Schema.NullOr(Schema.String) },
  SavedPublishRequested: {},
  CopiedUrl: { url: Schema.String },
  LoadedKey: { info: Schema.NullOr(KeyInfo), error: Schema.NullOr(Schema.String) },
  TypedKey: { filled: Schema.Boolean },
  SavedKey: { ok: Schema.Boolean },
  AskedRemoveKey: {},
  CancelledRemoveKey: {},
  ConfirmedRemoveKey: {},
  RemovedKey: { ok: Schema.Boolean },
  // The Help, Report a problem and Settings dialogs.
  OpenedHelp: {},
  OpenedReport: {},
  EditedReport: { value: Schema.String },
  AttachedScreenshot: { name: Schema.String, previewUrl: Schema.String },
  RefusedScreenshot: { error: ReportError },
  OpenedScreenshotPicker: {},
  RemovedScreenshot: {},
  ToggledReplay: { value: Schema.Boolean },
  ToggledReplayInfo: {},
  ReportSettled: { ok: Schema.Boolean },
  EditedName: { value: Schema.String },
  CommittedName: {},
  RevertedName: {},
  NameSettled: { ok: Schema.Boolean, previous: Schema.String },
  EditedUsername: { value: Schema.String },
  CommittedUsername: {},
  RevertedUsername: {},
  UsernameSettled: { ok: Schema.Boolean, previous: Schema.String },
  ChoseTheme: { theme: ThemeChoice },
  ChoseWidth: { width: WidthChoice },
  ChoseLanguage: { language: LanguageChoice },
  OpenedSharedLinks: {},
  SettingsChanged: { theme: ThemeChoice, width: WidthChoice },
  /** Whether the person has a Microsoft account; null when the list did not load. */
  LoadedMicrosoftLink: { linked: Schema.NullOr(Schema.Boolean) },
  RequestedMicrosoftLink: {},
  MicrosoftLinkFailed: { code: Schema.String },
  /** The browser came back from a link: `error` is null when it worked; `url` is the address without the link parameters. */
  MicrosoftLinkReturned: { error: Schema.NullOr(Schema.String), url: Schema.String },
  // The API tokens dialog.
  LoadedTokens: { tokens: Schema.NullOr(Schema.mutable(Schema.Array(ApiToken))) },
  LoadedConnections: { connections: Schema.NullOr(Schema.mutable(Schema.Array(Connection))) },
  OpenedCreateToken: {},
  CancelledCreateToken: {},
  EditedTokenName: { value: Schema.String },
  ToggledTokenScope: { scope: Schema.Literals(['read', 'write']) },
  SubmittedToken: {},
  TokenCreated: { ok: Schema.Boolean },
  DismissedReveal: {},
  PickedMcpTab: { tab: McpTab },
  CopyRequested: { what: Schema.Literals(['token', 'snippet']) },
  CopiedText: { what: Schema.Literals(['token', 'snippet']) },
  CopiedCleared: { what: Schema.Literals(['token', 'snippet']) },
  // The inline confirmation that API tokens, connected apps, Confluence credentials and the assistant key share.
  AskedConfirm: { kind: Schema.Literals(['token', 'app', 'credential', 'forget']), id: Schema.String },
  CancelledConfirm: {},
  ConfirmedConfirm: {},
  ConfirmSettled: { kind: Schema.Literals(['token', 'app', 'credential', 'forget']), ok: Schema.Boolean },
  // The assistant settings dialog.
  LoadedAssistantSettings: { settings: Schema.NullOr(AssistantSettingsValue) },
  LoadedAssistantModels: { models: Schema.NullOr(ModelsValue) },
  TypedAssistantKey: { filled: Schema.Boolean },
  SubmittedAssistantKey: {},
  RequestedKeyCheck: {},
  ChoseAssistantModel: { model: Schema.String },
  AssistantWorkSettled: { work: Schema.Literals(['save', 'check', 'model']), ok: Schema.Boolean },
  // The Confluence credentials and Confluence import dialogs.
  LoadedConfluenceCredentials: { credentials: Schema.NullOr(Schema.mutable(Schema.Array(ConfluenceCredential))) },
  EditedConfluenceField: { field: Schema.Literals(['pageUrl', 'email', 'newSpaceName']), value: Schema.String },
  TypedConfluenceToken: { filled: Schema.Boolean },
  PickedAuthKind: { kind: Schema.Literals(['pat', 'basic']) },
  ToggledConfluenceFlag: { flag: Schema.Literals(['saveForNextTime', 'includeChildren']) },
  UsedManualCredential: {},
  PickedConfluenceTarget: { target: Schema.Literals(['new', 'existing']) },
  PickedConfluenceSpace: { space: Schema.String },
  PickedConfluencePath: { path: Schema.String },
  SubmittedConfluenceImport: {},
  ConfluenceImportStarted: { id: Schema.NullOr(Schema.String), text: Schema.NullOr(Schema.String) },
  PolledImportJob: { id: Schema.String, job: Schema.NullOr(ImportJobValue) },
  OpenedImportedSpace: {},
  // The New page (task board), New base and Save as base dialogs.
  OpenedTaskBoard: {},
  OpenedNewPage: { path: Schema.String },
  /** The publish dialog, asked for by a screen that shows the publication (the settings page). */
  OpenedPublish: {},
  OpenedNewBase: { dir: Schema.String },
  OpenedSaveBase: { query: Schema.String },
  EditedPageName: { value: Schema.String },
  ChosePageKind: { kind: PageKindChoice, viaKey: Schema.Boolean },
  ChosePagePlace: { path: Schema.String },
  ToggledPageFold: {},
  OpenedExistingPage: { id: Schema.String },
  PageMade: { space: Schema.String, id: Schema.String, taskBoard: Schema.Boolean },
  PageMakeFailed: { text: Schema.String },
  EditedBaseField: { field: Schema.Literals(['name', 'filter', 'folder']), value: Schema.String },
  ToggledBasePicker: {},
  PickedBaseDir: { dir: Schema.String },
  ChoseBaseScope: { scoped: Schema.Boolean },
  BaseCreated: { space: Schema.String, id: Schema.String, configure: Schema.Boolean },
  BaseFailed: { text: Schema.String },
  // The layout (spike: malleable UI). The person and the agent surface send the same messages.
  /** What the browser kept for this person; decoded by `normalizeLayout`, whatever it holds. */
  LoadedLayout: { subject: Schema.String, layout: Schema.Json },
  ToggledLayoutEditor: {},
  MovedSection: { section: SectionId, direction: Schema.Literals(['up', 'down']) },
  /** The whole order at once: a drag in the editor, or an agent that knows the result it wants. */
  ArrangedSections: { order: Schema.Array(SectionId) },
  ShowedSection: { section: SectionId, visible: Schema.Boolean },
  ChoseDensity: { density: Density },
  ResetLayout: {},
  /** Spike (malleable UI): Cmd-Z or Cmd-Shift-Z puts back UI state of the open space. Sent by the host, never by the agent. */
  RestoredUi: { space: Schema.String, patch: SidebarUiPatch },
  /** Spike (malleable UI): the person reverted the agent's staged form values. Sent by the host, never by the agent. */
  RestoredForm: { form: Schema.Literal('ConfluenceImport'), patch: ConfluenceFormPatch },
  /** Spike (malleable UI): the person keeps (`keep`) or reverts the agent's staged form values. The root's agent host takes it before the sidebar's update. */
  ChoseStage: { keep: Schema.Boolean },
  EffectFinished: {},
});

export type Message = typeof Message.Type;
