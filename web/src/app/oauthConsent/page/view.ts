import { type Html, type HtmlBuilder } from 'foldkit/html';
import { defineView } from 'foldkit/submodel';
import { failureText } from '../../fk/failure';
import { Message } from './message';
import { leaving, type Model } from './model';
import { type ViewInputs } from './viewTypes';

/** The scopes Sotai's authorization server knows (server/auth/betterAuth.ts MCP_SCOPES); anything else is shown as it is. */
const SCOPE_KEYS: Readonly<Record<string, string>> = {
  read: 'oauth.consent.scope.read',
  write: 'oauth.consent.scope.write',
  offline_access: 'oauth.consent.scope.offlineAccess',
};

const frame = (h: HtmlBuilder<Message>, children: ReadonlyArray<Html | string | null>): Html =>
  h.div([h.Class('flex h-full overflow-y-auto bg-surface p-4 dark:bg-background')], [
    h.div([h.Class('m-auto w-full max-w-sm text-sm text-muted dark:text-muted')], children),
  ]);

/**
 * `/oauth/consent`: an app (an MCP client such as Claude or ChatGPT) asks to act as the signed-in user.
 * Allow and Deny send the answer. The auth client then opens the address in the response: the app's callback,
 * with a code on Allow and an error on Deny.
 */
export const view = defineView<Model, Message, ViewInputs>((model, { t, user }, h: HtmlBuilder<Message>) => {
  const client = model.client;

  if (client._tag === 'Invalid') return frame(h, [t('oauth.consent.invalid')]);

  if (client._tag === 'Loading') return frame(h, [t('ui.loading')]);

  if (client._tag === 'Failed') return frame(h, [failureText(t, client.failure, 'oauth.consent.invalid')]);
  const off = leaving(model);

  const answer = (accept: boolean, className: string) => h.button([
    h.Type('button'), h.Disabled(off), h.OnClick(Message.Answer({ accept })), h.Class(className),
  ], [t(accept ? 'oauth.consent.allow' : 'oauth.consent.deny')]);

  return frame(h, [
    h.h1([h.Class('mb-1 break-words text-xl font-semibold text-foreground dark:text-foreground')], [t('oauth.consent.heading', { app: client.name || client.clientId })]),
    h.p([h.Class('mb-4 break-words text-sm text-muted dark:text-muted')], [t('oauth.consent.signedInAs', { name: user.name, email: user.email })]),
    h.p([h.Class('mb-2 text-sm text-foreground dark:text-muted')], [t('oauth.consent.scopesIntro')]),
    h.ul([h.Class('mb-4 list-disc pl-5 text-sm text-foreground dark:text-muted')],
      client.scopes.map((scope, index) => h.li([h.Key(`${index}:${scope}`), h.Class('break-words')], [SCOPE_KEYS[scope] ? t(SCOPE_KEYS[scope]) : scope]))),
    h.p([h.Class('mb-6 text-xs text-muted dark:text-muted')], [t('oauth.consent.revokeHint')]),
    model.answer._tag === 'Failed'
      ? h.p([h.Role('alert'), h.Class('mb-4 text-sm text-danger dark:text-danger')], [failureText(t, model.answer.failure, 'oauth.consent.failed')])
      : null,
    h.div([h.Class('flex gap-2')], [
      answer(true, 'flex-1 rounded-md bg-accent px-3 py-2 text-sm font-medium text-accent-foreground disabled:opacity-50 dark:bg-accent dark:text-accent-foreground'),
      answer(false, 'flex-1 rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground disabled:opacity-50 dark:border-border dark:text-foreground'),
    ]),
  ]);
});
