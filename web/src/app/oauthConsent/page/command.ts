import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { attempt } from '../../fk/attempt';
import { authCall, authClient } from '../../auth/authClient';
import { failureOf } from '../../fk/failure';
import { Message } from './message';

/**
 * Reads the client id and scopes from the address bar and asks who the client is. The address stays here: the
 * query carries the signature, and Messages and Command arguments are recorded.
 */
export const LoadClient = Command.define('LoadOAuthClient', {
  messages: [Message.InvalidRequest, Message.LoadedClient, Message.FailedClient],
  execute: Effect.gen(function* () {
    const params = new URLSearchParams(window.location.search);
    const clientId = params.get('client_id') ?? '';

    if (!clientId || !params.has('sig')) return Message.InvalidRequest();
    const scopes = (params.get('scope') ?? '').split(' ').filter(Boolean);
    const client = yield* attempt(() => authCall(authClient.oauth2.publicClient({ query: { client_id: clientId } })));

    return Message.LoadedClient({ clientId, name: client?.client_name ?? '', scopes });
  }).pipe(Effect.catch(error => Effect.succeed(Message.FailedClient({ failure: failureOf(error) })))),
});

/** The auth client adds the signed query itself and opens the address in the response, so neither passes through here. */
export const SendAnswer = Command.define('SendOAuthAnswer', {
  args: { accept: Schema.Boolean },
  messages: [Message.Answered, Message.FailedAnswer],
  execute: ({ accept }) => attempt(() => authCall(authClient.oauth2.consent({ accept }))).pipe(
    Effect.as(Message.Answered()),
    Effect.catch(error => Effect.succeed(Message.FailedAnswer({ failure: failureOf(error) }))),
  ),
});
