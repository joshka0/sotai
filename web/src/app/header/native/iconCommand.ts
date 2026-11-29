import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { type Stars } from '@shared/contracts';
import { api } from '../../api';
import { request } from '../../api-request';
import { decideFavoriteWrites, seedFavorites, toggleFavorite } from '../../../emoji/favorites';
import { toast } from '../../sidebar/page/command';
import { errorMessage, translator } from '../../sidebar/page/createCommands';
import { QueryStore } from '../../sidebar/page/store';
import { Message } from './message';
import { attempt } from '../../fk/attempt';

const FAVORITES_KEY = ['emoji-favorites'] as const;

export const SaveIcon = Command.define('HeaderSaveIcon', {
  args: { pageId: Schema.String, icon: Schema.NullOr(Schema.String), locale: Schema.String },
  messages: [Message.IconSaved],
  execute: ({ pageId, icon, locale }) => attempt(() => request(`/api/pages/${encodeURIComponent(pageId)}`, { method: 'PUT', body: JSON.stringify({ icon }) })).pipe(
    Effect.as(Message.IconSaved({ pageId, text: null })),
    Effect.catch(error => Effect.succeed(Message.IconSaved({ pageId, text: errorMessage(locale, error, 'pageChrome.saveFailed') }))),
  ),
});

/** A saved icon makes the page and its tree row read again. Only the page that is still open asks for it. */
export const RefreshAfterIcon = Command.define('HeaderRefreshAfterIcon', {
  args: { pageId: Schema.String, space: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ pageId, space }) => Effect.flatMap(QueryStore, store => Effect.promise(() => Promise.all([['page', pageId], ['tree', space]].map(queryKey => store.client().invalidateQueries({ queryKey })))).pipe(Effect.as(Message.EffectFinished()))),
});

export const NotifyIcon = Command.define('HeaderNotifyIcon', {
  args: { text: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ text }) => toast(text, 'error').pipe(Effect.as(Message.EffectFinished())),
});

export const LoadFavorites = Command.define('HeaderLoadFavorites', {
  messages: [Message.FavoritesLoaded],
  execute: Effect.flatMap(QueryStore, store => attempt(() => store.client().fetchQuery({ queryKey: [...FAVORITES_KEY], queryFn: api.getStars, staleTime: 0, retry: false })).pipe(
    Effect.map(stars => Message.FavoritesLoaded({ emojis: [...seedFavorites(stars.emojis)] })),
    Effect.catch(() => Effect.succeed(Message.FavoritesLoaded({ emojis: null }))),
  )),
});

/**
 * Stars or unstars one emoji. With nothing stored yet the defaults are written out first, so the person's list is
 * the list they saw. The shared cache gets the new list at once, and a partly failed write says so.
 */
export const SaveFavorite = Command.define('HeaderSaveFavorite', {
  args: { emoji: Schema.String, starred: Schema.Boolean, locale: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ emoji, starred, locale }) => Effect.flatMap(QueryStore, store => Effect.promise(async () => {
    const client = store.client();
    const current = client.getQueryData<Stars>([...FAVORITES_KEY]);
    const writes = decideFavoriteWrites(current?.emojis, emoji, starred);
    client.setQueryData<Stars>([...FAVORITES_KEY], previous => ({ spaces: [], pages: [], ...previous, emojis: toggleFavorite(seedFavorites(previous?.emojis), emoji, starred) }));
    const results = await Promise.allSettled(writes.map(write => api.setEmojiStar(write.emoji, write.starred)));

    return { failures: results.filter(result => result.status === 'rejected').length, total: writes.length };
  }).pipe(
    // Every write failing is a lost connection, which the connectivity pill already says; only a partial failure gets its own toast.
    Effect.flatMap(({ failures, total }) => failures > 0 && failures < total ? toast(translator(locale)('pageChrome.favoritesFailed'), 'error') : Effect.void),
    Effect.as(Message.EffectFinished()),
  )),
});
