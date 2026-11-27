import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { api } from '../../api';
import { toast } from '../../sidebar/page/command';
import { Message } from './message';
import { heldLink, heldLinkOfId, holdLinks } from './shareLinks';
import { errorText, textOf } from './text';
import { attempt } from '../../fk/attempt';


/** Reads the links, keeps their ids and addresses in `shareLinks` and answers with the row keys. */
const readLinks = (pageId: string) => attempt(() => api.getPageShares(pageId)).pipe(Effect.map(answer => holdLinks(answer.shares)));

export const copyText = (value: string): Effect.Effect<boolean> => Effect.tryPromise(async () => {
  if (typeof navigator.clipboard?.writeText !== 'function') return false;
  await navigator.clipboard.writeText(value);

  return true;
}).pipe(Effect.catch(() => Effect.succeed(false)));

/** The panel opens: the links are read again each time. A failed read is the answer null. */
export const LoadShares = Command.define('HeaderLoadShares', {
  args: { pageId: Schema.String },
  messages: [Message.ShareLoaded],
  execute: ({ pageId }) => readLinks(pageId).pipe(
    Effect.map(keys => Message.ShareLoaded({ pageId, keys })),
    Effect.catch(() => Effect.succeed(Message.ShareLoaded({ pageId, keys: null }))),
  ),
});

/**
 * Makes a link, reads the list again, copies the new address and says so. The address is read from `shareLinks` here: an
 * argument or a Message would carry the token into DevTools. A failure is a toast, and the list stays as it was.
 */
export const CreateShare = Command.define('HeaderCreateShare', {
  args: { pageId: Schema.String, expiresAt: Schema.NullOr(Schema.String), locale: Schema.String },
  messages: [Message.ShareCreated],
  execute: ({ pageId, expiresAt, locale }) => Effect.gen(function* () {
    const t = textOf(locale);
    const link = yield* attempt(() => api.createShareLink(pageId, expiresAt === null ? {} : { expiresAt: new Date(expiresAt).toISOString() }));
    const keys = yield* readLinks(pageId);
    const url = heldLinkOfId(link.id)?.url;
    const copied = url === undefined ? false : yield* copyText(url);
    yield* toast(copied ? t('share.linkCopied') : t('share.linkCreatedNoCopy'), copied ? 'info' : 'error');

    return Message.ShareCreated({ pageId, keys });
  }).pipe(Effect.catch(error => toast(errorText(locale, error, 'share.createFailed'), 'error').pipe(Effect.as(Message.ShareCreated({ pageId, keys: null }))))),
});

/** Puts the address, or the Markdown address, of a link on the clipboard. */
export const CopyShare = Command.define('HeaderCopyShare', {
  args: { id: Schema.String, markdown: Schema.Boolean, locale: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ id, markdown, locale }) => Effect.gen(function* () {
    const t = textOf(locale);
    const link = heldLink(id);
    const copied = link === undefined ? false : yield* copyText(markdown ? link.mdUrl : link.url);
    yield* toast(copied ? t(markdown ? 'share.mdCopied' : 'share.linkCopied') : t(markdown ? 'share.mdCopyFailed' : 'share.copyFailed'), copied ? 'info' : 'error');

    return Message.EffectFinished();
  }),
});

/** Revokes a link and reads the list again. A refusal, or a row key that the last answer did not hold, is a toast, and the question stays to be asked again. */
export const RevokeShare = Command.define('HeaderRevokeShare', {
  args: { id: Schema.String, pageId: Schema.String, locale: Schema.String },
  messages: [Message.ShareRevoked],
  execute: ({ id, pageId, locale }) => Effect.suspend(() => {
    const link = heldLink(id);

    return link === undefined ? Effect.fail(new Error('The link is not in the last answer')) : attempt(() => api.revokeShareLink(link.id));
  }).pipe(
    Effect.andThen(() => readLinks(pageId).pipe(Effect.catch(() => Effect.succeed(null)))),
    Effect.map(keys => Message.ShareRevoked({ pageId, ok: true, keys })),
    Effect.catch(error => toast(errorText(locale, error, 'share.revokeFailed'), 'error').pipe(Effect.as(Message.ShareRevoked({ pageId, ok: false, keys: null })))),
  ),
});

