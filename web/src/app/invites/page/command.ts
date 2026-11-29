import { userSchema } from '@shared/contracts';
import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { attempt } from '../../fk/attempt';
import { failureOf } from '../../fk/failure';
import { setTheme } from '../../settingsStore';
import { invitesApi } from '../api';
import { Message } from './message';
import { InviteSpace, PASSWORD_INPUT, SessionRef } from './model';
import { destinationOf, normalizedUsername } from './rules';

const Answer = Schema.Union([
  Schema.Struct({ valid: Schema.Literal(false), reason: Schema.optional(Schema.NullOr(Schema.String)) }),
  Schema.Struct({ valid: Schema.Literal(true), email: Schema.NullOr(Schema.String), spaces: Schema.Array(InviteSpace), invitedBy: Schema.String }),
]);

/** Reads the invite. The address needs no session, so a 401 here is a failed read, not a sign out. */
export const LoadInvite = Command.define('LoadInvite', {
  args: { token: Schema.String },
  messages: [Message.LoadedInvite],
  execute: ({ token }) =>
    attempt(() => invitesApi.getInvite(token)).pipe(
      Effect.map((answer) =>
        Schema.is(Answer)(answer)
          ? Message.LoadedInvite({
              invite: answer.valid
                ? { _tag: 'Ready', invitedBy: answer.invitedBy, email: answer.email, spaces: answer.spaces }
                : { _tag: 'Invalid', reason: answer.reason ?? null },
            })
          : Message.LoadedInvite({ invite: { _tag: 'Failed', failure: { status: null, message: '' } } }),
      ),
      Effect.catch((error) => Effect.succeed(Message.LoadedInvite({ invite: { _tag: 'Failed', failure: failureOf(error) } }))),
    ),
});

/** The typed password is read from its input here, so no Message or Command argument holds it. */
const typedPassword = (): string => {
  const input = document.getElementById(PASSWORD_INPUT);

  if (!(input instanceof HTMLInputElement)) throw new Error('The password field is missing.');

  return input.value;
};

const accepted = (session: SessionRef, authData: { user?: unknown; memberships?: Record<string, unknown> }) => {
  const user = userSchema.safeParse(authData.user);

  return Message.Accepted({
    session,
    userId: user.success ? user.data.id : null,
    url: destinationOf(null, authData.memberships ?? {}),
  });
};

const failed = (error: unknown) => Effect.succeed(Message.FailedAccept({ failure: failureOf(error) }));

export const Accept = Command.define('AcceptInvite', {
  args: { token: Schema.String, name: Schema.String, email: Schema.String, username: Schema.String, session: SessionRef },
  messages: [Message.Accepted, Message.FailedAccept],
  execute: ({ token, name, email, username, session }) =>
    attempt(() =>
      invitesApi.acceptInvite(token, {
        name: name.trim(),
        email: email.trim(),
        password: typedPassword(),
        username: normalizedUsername(username),
      }),
    ).pipe(
      Effect.map((authData) => accepted(session, authData)),
      Effect.catch(failed),
    ),
});

/** A new account starts on the system theme, as the React screen did. The root sends this only when the navigation goes ahead. */
export const ResetTheme = Command.define('ResetInviteTheme', {
  messages: [Message.EffectFinished],
  execute: Effect.sync(() => {
    setTheme('system');

    return Message.EffectFinished();
  }),
});
