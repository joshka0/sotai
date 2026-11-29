import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { api } from '../../api';
import { request } from '../../api-request';
import { attempt } from '../../fk/attempt';
import { NavigationEffect } from '../../fk/uiEffects';
import { copyText } from '../../header/native/shareCommand';
import { errorText, textOf } from '../../header/native/text';
import { nextFrame, toast } from '../../sidebar/page/command';
import { heldLink, holdLinks } from './addresses';
import { Message } from './message';

const Answer = Schema.Struct({
  shares: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      url: Schema.String,
      page: Schema.Struct({ id: Schema.String, title: Schema.String, space: Schema.String, spaceName: Schema.String }),
      createdByName: Schema.String,
      createdAt: Schema.String,
      expiresAt: Schema.NullOr(Schema.String),
      works: Schema.Boolean,
    }),
  ),
});

/** Reads the links, keeps their ids and addresses in `addresses.ts` and answers with the rows, keyed by row key. A failed read or an answer of another shape is `FailedList`. */
export const LoadList = Command.define('LoadSharedLinks', {
  args: {},
  messages: [Message.LoadedList, Message.FailedList],
  execute: () =>
    attempt(() => request<unknown>('/api/me/share-links')).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Answer)),
      Effect.map(({ shares }) => {
        const keys = holdLinks(shares);

        return Message.LoadedList({
          rows: shares.map(({ page, createdByName, createdAt, expiresAt, works }, index) => ({
            id: keys[index]!,
            pageId: page.id,
            title: page.title,
            space: page.space,
            spaceName: page.spaceName,
            createdByName,
            createdAt,
            expiresAt,
            works,
          })),
        });
      }),
      Effect.catch(() => Effect.succeed(Message.FailedList())),
    ),
});

/** Puts the address of a link on the clipboard, with the toast of the Share panel. */
export const CopyLink = Command.define('CopySharedLink', {
  args: { id: Schema.String, locale: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ id, locale }) =>
    Effect.gen(function* () {
      const t = textOf(locale);
      const link = heldLink(id);
      const copied = link === undefined ? false : yield* copyText(link.url);
      yield* toast(t(copied ? 'share.linkCopied' : 'share.copyFailed'), copied ? 'info' : 'error');

      return Message.EffectFinished();
    }),
});

/** Revokes a link. A refusal, or a row key that the last answer did not hold, is a toast, and the question stays to be asked again. */
export const RevokeLink = Command.define('RevokeSharedLink', {
  args: { id: Schema.String, locale: Schema.String },
  messages: [Message.Revoked, Message.RevokeFailed],
  execute: ({ id, locale }) =>
    Effect.suspend(() => {
      const link = heldLink(id);

      return link === undefined ? Effect.fail(new Error('The link is not in the last answer')) : attempt(() => api.revokeShareLink(link.id));
    }).pipe(
      Effect.as(Message.Revoked({ id })),
      Effect.catch((error) => toast(errorText(locale, error, 'share.revokeFailed'), 'error').pipe(Effect.as(Message.RevokeFailed()))),
    ),
});

export const FocusCancel = Command.define('FocusSharedLinkCancel', {
  args: { id: Schema.String },
  messages: [Message.EffectFinished],
  // The confirm is drawn after this update: wait one frame, or Cancel does not exist yet.
  execute: ({ id }) =>
    nextFrame.pipe(
      Effect.map(() => {
        document.getElementById(id)?.focus({ preventScroll: true });

        return Message.EffectFinished();
      }),
    ),
});

export const Open = Command.define('OpenSharedLinkPage', {
  args: { url: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ url }) => Effect.flatMap(NavigationEffect, (service) => service.navigate(url)).pipe(Effect.as(Message.EffectFinished())),
});
