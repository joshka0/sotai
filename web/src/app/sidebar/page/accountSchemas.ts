import { Schema } from 'effect';
import { Remote, TreeResult } from './schemas';

/**
 * The dialogs of the user menu that hold account data: API tokens, the assistant settings and Confluence. None of them
 * puts a secret in a Model: DevTools records every Model. A new API token, a typed assistant key and a typed Confluence
 * token live in `tokenReveal` and in uncontrolled inputs, and a Model keeps only a flag such as `reveal` or `hasKey`.
 */

const ScopeName = Schema.Literals(['read', 'write']);

const Scopes = Schema.mutable(Schema.Array(ScopeName));

export const ApiToken = Schema.Struct({ id: Schema.String, name: Schema.String, scopes: Scopes, createdAt: Schema.String, lastUsedAt: Schema.NullOr(Schema.String) });

export const Connection = Schema.Struct({
  id: Schema.String, clientName: Schema.String, redirectHost: Schema.String, scopes: Scopes, createdAt: Schema.String, lastUsedAt: Schema.NullOr(Schema.String),
});

export const ConfluenceCredential = Schema.Struct({
  id: Schema.String, host: Schema.String, kind: Schema.Literals(['pat', 'cloud']), label: Schema.String, email: Schema.optional(Schema.String), createdAt: Schema.String,
});

/** What an inline confirmation is about. One confirmation at a time: a native modal does not stack. */
export const ConfirmState = Schema.Struct({ kind: Schema.Literals(['token', 'app', 'credential', 'forget']), id: Schema.String, pending: Schema.Boolean });

export type ConfirmState = typeof ConfirmState.Type;

export const McpTab = Schema.Literals(['claude-code', 'cursor', 'other']);

export type McpTab = typeof McpTab.Type;

export const TokensDialog = Schema.TaggedStruct('Tokens', {
  /** Failed is the "not live" state: the server has no token list. */
  list: Remote(Schema.mutable(Schema.Array(ApiToken))),
  /** Null hides the section: the server has no list of connected apps, or it has not arrived yet. */
  connections: Schema.NullOr(Schema.mutable(Schema.Array(Connection))),
  creating: Schema.NullOr(Schema.Struct({ name: Schema.String, read: Schema.Boolean, write: Schema.Boolean, busy: Schema.Boolean })),
  /** A new token is on screen. The token is in `tokenReveal`, never in the Model. */
  reveal: Schema.Boolean,
  tab: McpTab,
  copied: Schema.NullOr(Schema.Literals(['token', 'snippet'])),
  confirm: Schema.NullOr(ConfirmState),
});

const AssistantKeySource = Schema.Literals(['personal', 'space', 'instance', 'environment', 'none']);

export const AssistantSettingsValue = Schema.Union([
  Schema.Struct({ runtime: Schema.Literal('off') }),
  Schema.Struct({
    runtime: Schema.Literal('cursor'), model: Schema.String, apiKeyConfigured: Schema.Boolean, apiKeySource: AssistantKeySource, apiKeyName: Schema.NullOr(Schema.String),
    personalKeysAllowed: Schema.Boolean, encryptionAvailable: Schema.Boolean, runtimeAvailable: Schema.Boolean,
  }),
  Schema.Struct({ runtime: Schema.Literals(['bedrock', 'agent']), model: Schema.String, credentialSource: Schema.String, credentialReadiness: Schema.Literals(['unchecked', 'ready', 'unavailable']) }),
]);

export type AssistantSettingsValue = typeof AssistantSettingsValue.Type;

export const ModelsValue = Schema.Struct({
  items: Schema.mutable(Schema.Array(Schema.Struct({ id: Schema.String, label: Schema.String, description: Schema.NullOr(Schema.String) }))),
  error: Schema.optional(Schema.NullOr(Schema.String)),
});

export const AssistantSettingsDialog = Schema.TaggedStruct('AssistantSettings', {
  /** Failed shows the key form with no settings, as the React dialog did. */
  settings: Remote(AssistantSettingsValue),
  models: Remote(ModelsValue),
  /** The key field has text. The text itself stays in the input: see the note at the top. */
  hasKey: Schema.Boolean,
  working: Schema.Literals(['none', 'save', 'check', 'forget', 'model']),
  confirm: Schema.NullOr(ConfirmState),
});

export const ConfluenceCredentialsDialog = Schema.TaggedStruct('ConfluenceCredentials', {
  list: Remote(Schema.mutable(Schema.Array(ConfluenceCredential))),
  confirm: Schema.NullOr(ConfirmState),
});

export const ImportJobValue = Schema.Struct({
  id: Schema.String, status: Schema.Literals(['queued', 'running', 'done', 'error']), total: Schema.Number, done: Schema.Number,
  currentTitle: Schema.NullOr(Schema.String), error: Schema.NullOr(Schema.String), targetSpace: Schema.NullOr(Schema.String),
  errorCode: Schema.optional(Schema.Literals(['unauthorized', 'forbidden', 'notFound', 'rateLimited', 'unavailable'])),
});

export type ImportJobValue = typeof ImportJobValue.Type;

export const ConfluenceImportDialog = Schema.TaggedStruct('ConfluenceImport', {
  pageUrl: Schema.String,
  authKind: Schema.Literals(['pat', 'basic']),
  email: Schema.String,
  /** The token field has text. The token stays in the input and goes to the server from there. */
  hasToken: Schema.Boolean,
  saveForNextTime: Schema.Boolean,
  /** The person chose "Enter another" for the saved credential that matches the host. */
  manualOverride: Schema.Boolean,
  target: Schema.Literals(['new', 'existing']),
  existingSpace: Schema.String,
  newSpaceName: Schema.String,
  targetPath: Schema.String,
  includeChildren: Schema.Boolean,
  credentials: Remote(Schema.mutable(Schema.Array(ConfluenceCredential))),
  tree: Remote(TreeResult),
  error: Schema.NullOr(Schema.String),
  /** The import request is on its way. */
  pending: Schema.Boolean,
  jobId: Schema.NullOr(Schema.String),
  job: Schema.NullOr(ImportJobValue),
});
