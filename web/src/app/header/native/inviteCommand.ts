import { INVITE_MAX_LIFETIME_DAYS } from '@shared/invites';
import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { invitesApi } from '../../invites/api';
import { toast } from '../../sidebar/page/command';
import { QueryStore } from '../../sidebar/page/store';
import { Role } from './accessModel';
import { clearInviteLink, heldInviteLink, holdInviteLink } from './inviteLink';
import { Message } from './message';
import { errorText, textOf } from './text';
import { attempt } from '../../fk/attempt';

const DAY_MS = 24 * 60 * 60 * 1000;

const COPIED_MS = 1500;

const INVITES_KEY = ['invites'] as const;

/** The days as typed are valid when they are a whole number from 1 to the longest an invitation lasts. */
export const validDays = (text: string): number | null => {
  const days = /^\d+$/.test(text.trim()) ? Number(text.trim()) : NaN;

  return days >= 1 && days <= INVITE_MAX_LIFETIME_DAYS ? days : null;
};

const invalidate = Effect.flatMap(QueryStore, (store) => Effect.promise(() => store.client().invalidateQueries({ queryKey: [...INVITES_KEY] })));

/** The invitations, read again each time. The link of each holds a token and is left out. Any failure is the "not live" state. */
export const LoadInvites = Command.define('HeaderLoadInvites', {
  messages: [Message.InvitesLoaded],
  execute: attempt(() => invitesApi.listInvites()).pipe(
    Effect.map((answer) =>
      Message.InvitesLoaded({
        ok: true,
        rows: answer.invites.map((invite) => ({
          id: invite.id,
          email: invite.email,
          isAdmin: invite.isAdmin,
          expiresAt: invite.expiresAt,
          acceptedAt: invite.acceptedAt,
          grants: invite.grants.map((grant) => ({ node: grant.node, role: grant.role })),
        })),
      }),
    ),
    Effect.catch(() => Effect.succeed(Message.InvitesLoaded({ ok: false, rows: [] }))),
  ),
});

/**
 * Makes an invitation for one email address in the space and copies its link. The link goes to `inviteLink` here and
 * nowhere else: the Message that comes back says only whether it worked.
 */
export const CreateInvite = Command.define('HeaderCreateInvite', {
  args: { space: Schema.String, role: Role, email: Schema.String, days: Schema.Number, locale: Schema.String },
  messages: [Message.InviteCreated],
  execute: ({ space, role, email, days, locale }) =>
    attempt(() =>
      invitesApi.createInvite({
        grants: [{ node: space, role }],
        isAdmin: false,
        email: email.trim(),
        expiresAt: new Date(Date.now() + days * DAY_MS).toISOString(),
      }),
    ).pipe(
      Effect.tap((invite) => Effect.sync(() => holdInviteLink(invite.url))),
      Effect.tap(() => invalidate),
      // The copy is best effort: the panel still has its own copy button.
      Effect.tap((invite) =>
        attempt(() => navigator.clipboard.writeText(invite.url)).pipe(
          Effect.andThen(() => toast(textOf(locale)('invites.linkCopied'), 'info')),
          Effect.catch(() => Effect.void),
        ),
      ),
      Effect.as(Message.InviteCreated({ error: null })),
      Effect.catch((error) => {
        const text = errorText(locale, error, 'invites.createFailed');

        return toast(text, 'error').pipe(Effect.as(Message.InviteCreated({ error: text })));
      }),
    ),
});

export const RevokeInvite = Command.define('HeaderRevokeInvite', {
  args: { id: Schema.String, locale: Schema.String },
  messages: [Message.InviteRevoked],
  execute: ({ id, locale }) =>
    attempt(() => invitesApi.revokeInvite(id)).pipe(
      Effect.andThen(() => invalidate),
      Effect.as(Message.InviteRevoked({ ok: true })),
      Effect.catch((error) => toast(errorText(locale, error, 'invites.revokeFailed'), 'error').pipe(Effect.as(Message.InviteRevoked({ ok: false })))),
    ),
});

/** Puts the link on the clipboard. It is read from `inviteLink` here: an argument would carry the token into DevTools. */
export const CopyInviteLink = Command.define('HeaderCopyInviteLink', {
  messages: [Message.InviteCopied, Message.EffectFinished],
  execute: Effect.gen(function* () {
    const url = heldInviteLink();

    if (url === null) return Message.EffectFinished();
    yield* attempt(() => navigator.clipboard.writeText(url));

    return Message.InviteCopied();
  }).pipe(Effect.catch(() => Effect.succeed(Message.EffectFinished()))),
});

export const WaitInviteCopiedClear = Command.define('HeaderWaitInviteCopiedClear', {
  messages: [Message.InviteCopiedCleared],
  execute: Effect.sleep(`${COPIED_MS} millis`).pipe(Effect.as(Message.InviteCopiedCleared())),
});

/** Lets go of the link: when the reveal is dismissed and when the dialog closes. */
export const ClearInviteLink = Command.define('HeaderClearInviteLink', {
  messages: [Message.EffectFinished],
  execute: Effect.sync(() => {
    clearInviteLink();

    return Message.EffectFinished();
  }),
});
