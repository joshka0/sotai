import type { ApiTokenInfo, OAuthConnectionInfo } from '@shared/contracts';
import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { track } from '../../../analytics';
import { api } from '../../api';
import { McpTab } from './accountSchemas';
import { toast } from './command';
import { errorMessage } from './createCommands';
import { Message } from './message';
import { QueryStore } from './store';
import { clearToken, heldToken, holdToken, mcpText } from './tokenReveal';
import { attempt } from '../../fk/attempt';

const TOKENS_KEY = ['api-tokens'] as const;

const CONNECTIONS_KEY = ['oauth-connections'] as const;

const COPIED_MS = 1500;

const scopesOf = (scopes: ReadonlyArray<string>): Array<'read' | 'write'> =>
  scopes.filter((scope): scope is 'read' | 'write' => scope === 'read' || scope === 'write');

const toToken = (token: ApiTokenInfo) => ({
  id: token.id,
  name: token.name,
  scopes: scopesOf(token.scopes),
  createdAt: token.createdAt,
  lastUsedAt: token.lastUsedAt,
});

const toConnection = (item: OAuthConnectionInfo) => ({
  id: item.id,
  clientName: item.clientName,
  redirectHost: item.redirectHost,
  scopes: scopesOf(item.scopes),
  createdAt: item.createdAt,
  lastUsedAt: item.lastUsedAt,
});

/** The tokens of the person, read again each time. Any failure, a 404 included, is the "not live" state: the answer is null. */
export const LoadTokens = Command.define('SidebarLoadTokens', {
  messages: [Message.LoadedTokens],
  execute: Effect.flatMap(QueryStore, (store) =>
    attempt(() => store.client().fetchQuery({ queryKey: [...TOKENS_KEY], queryFn: () => api.listApiTokens(), staleTime: 0, retry: false })).pipe(
      Effect.flatMap((answer) => Effect.try(() => answer.tokens.map(toToken))),
      Effect.map((tokens) => Message.LoadedTokens({ tokens })),
      Effect.catch(() => Effect.succeed(Message.LoadedTokens({ tokens: null }))),
    ),
  ),
});

/** The apps the person approved. A failure hides the section. `first` marks the open of the dialog, which is an analytics event. */
export const LoadConnections = Command.define('SidebarLoadConnections', {
  args: { first: Schema.Boolean },
  messages: [Message.LoadedConnections],
  execute: ({ first }) =>
    Effect.flatMap(QueryStore, (store) =>
      Effect.sync(() => {
        if (first) track('connected_apps_view');
      }).pipe(
        Effect.andThen(() =>
          attempt(() => store.client().fetchQuery({ queryKey: [...CONNECTIONS_KEY], queryFn: () => api.listOAuthConnections(), staleTime: 0, retry: false })),
        ),
        Effect.flatMap((answer) => Effect.try(() => answer.connections.map(toConnection))),
        Effect.map((connections) => Message.LoadedConnections({ connections })),
        Effect.catch(() => Effect.succeed(Message.LoadedConnections({ connections: null }))),
      ),
    ),
});

/**
 * Creates a token. The answer holds the token once: it goes to `tokenReveal` here and nowhere else, so the Message
 * that comes back says only whether it worked.
 */
export const CreateToken = Command.define('SidebarCreateToken', {
  args: { name: Schema.String, scopes: Schema.mutable(Schema.Array(Schema.Literals(['read', 'write']))), locale: Schema.String },
  messages: [Message.TokenCreated],
  execute: ({ name, scopes, locale }) =>
    attempt(() => api.createApiToken({ name, scopes: [...scopes] })).pipe(
      Effect.tap((created) => Effect.sync(() => holdToken(created.token))),
      Effect.as(Message.TokenCreated({ ok: true })),
      Effect.catch((error) => toast(errorMessage(locale, error, 'tokens.createFailed'), 'error').pipe(Effect.as(Message.TokenCreated({ ok: false })))),
    ),
});

export const RevokeToken = Command.define('SidebarRevokeToken', {
  args: { id: Schema.String, locale: Schema.String },
  messages: [Message.ConfirmSettled],
  execute: ({ id, locale }) =>
    attempt(() => api.revokeApiToken(id)).pipe(
      Effect.as(Message.ConfirmSettled({ kind: 'token', ok: true })),
      Effect.catch((error) =>
        toast(errorMessage(locale, error, 'tokens.revokeFailed'), 'error').pipe(Effect.as(Message.ConfirmSettled({ kind: 'token', ok: false }))),
      ),
    ),
});

export const DisconnectApp = Command.define('SidebarDisconnectApp', {
  args: { id: Schema.String, locale: Schema.String },
  messages: [Message.ConfirmSettled],
  execute: ({ id, locale }) =>
    attempt(() => api.revokeOAuthConnection(id)).pipe(
      Effect.as(Message.ConfirmSettled({ kind: 'app', ok: true })),
      Effect.catch((error) =>
        toast(errorMessage(locale, error, 'tokens.connected.failed'), 'error').pipe(Effect.as(Message.ConfirmSettled({ kind: 'app', ok: false }))),
      ),
    ),
});

/**
 * Puts the token or the connection snippet on the clipboard. The text is built here, from `tokenReveal`: an argument
 * of this command would carry the token into DevTools.
 */
export const CopyRevealed = Command.define('SidebarCopyRevealed', {
  args: { what: Schema.Literals(['token', 'snippet']), tab: McpTab, reveal: Schema.Boolean },
  messages: [Message.CopiedText, Message.EffectFinished],
  execute: ({ what, tab, reveal }) =>
    Effect.gen(function* () {
      const text = what === 'token' ? heldToken() : mcpText(tab, reveal);

      if (text === null) return Message.EffectFinished();
      yield* attempt(() => navigator.clipboard.writeText(text));

      return Message.CopiedText({ what });
    }).pipe(Effect.catch(() => Effect.succeed(Message.EffectFinished()))),
});

/** The check mark of a copy goes back to the copy icon. */
export const WaitCopiedClear = Command.define('SidebarWaitCopiedClear', {
  args: { what: Schema.Literals(['token', 'snippet']) },
  messages: [Message.CopiedCleared],
  execute: ({ what }) => Effect.sleep(`${COPIED_MS} millis`).pipe(Effect.as(Message.CopiedCleared({ what }))),
});

/** Lets go of the new token: when the reveal is dismissed, when the dialog opens and when it closes. */
export const ClearTokenReveal = Command.define('SidebarClearTokenReveal', {
  messages: [Message.EffectFinished],
  execute: Effect.sync(() => {
    clearToken();

    return Message.EffectFinished();
  }),
});
