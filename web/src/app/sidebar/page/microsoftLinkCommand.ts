import { Effect } from 'effect';
import { Command } from 'foldkit';
import { ApiError } from '../../api';
import { attempt } from '../../fk/attempt';
import { Message } from './message';
import { linkReturnAddresses, readLinkReturn } from './microsoftLink';

/**
 * The Better Auth client, loaded on first use: it reads `window` when its module loads, and the sidebar's update code
 * also runs where there is none (the node tests of the tree).
 */
const auth = () => import('../../auth/authClient');

/** Whether the person has a Microsoft account. Any failure hides the row: the dialog cannot tell. */
export const LoadMicrosoftLink = Command.define('SidebarLoadMicrosoftLink', {
  messages: [Message.LoadedMicrosoftLink],
  execute: attempt(async () => {
    const { authCall, authClient, MICROSOFT_PROVIDER_ID } = await auth();
    const accounts = await authCall(authClient.listAccounts());

    return accounts.some(account => account.providerId === MICROSOFT_PROVIDER_ID);
  }).pipe(
    Effect.map(linked => Message.LoadedMicrosoftLink({ linked })),
    Effect.catch(() => Effect.succeed(Message.LoadedMicrosoftLink({ linked: null }))),
  ),
});

/**
 * Sends the browser to Microsoft to link the account it signs in with. The auth client opens Microsoft's page itself,
 * so a success changes nothing here; a refusal before the redirect comes back as `MicrosoftLinkFailed`.
 */
export const StartMicrosoftLink = Command.define('SidebarStartMicrosoftLink', {
  messages: [Message.MicrosoftLinkFailed, Message.EffectFinished],
  execute: attempt(async () => {
    const { authCall, authClient, MICROSOFT_PROVIDER_ID } = await auth();

    return authCall(authClient.linkSocial({ provider: MICROSOFT_PROVIDER_ID, ...linkReturnAddresses(window.location) }));
  }).pipe(
    Effect.as(Message.EffectFinished()),
    Effect.catch(error => {
      const body = error instanceof ApiError ? error.body as { code?: unknown } | undefined : undefined;

      return Effect.succeed(Message.MicrosoftLinkFailed({ code: typeof body?.code === 'string' && body.code ? body.code : 'unknown' }));
    }),
  ),
});

/** On start: tells the sidebar that the browser came back from a link, if it did. */
export const ReadMicrosoftLinkReturn = Command.define('SidebarReadMicrosoftLinkReturn', {
  messages: [Message.MicrosoftLinkReturned, Message.EffectFinished],
  execute: Effect.sync(() => {
    const returned = readLinkReturn(window.location);

    return returned ? Message.MicrosoftLinkReturned(returned) : Message.EffectFinished();
  }),
});
