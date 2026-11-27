import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { api } from '../../api';
import { authorization } from '../../authorization';
import { toast } from './command';
import { errorMessage, translator } from './createCommands';
import { Message } from './message';
import { PublishResponse, PublishSettings } from './model';
import { QueryStore } from './store';
import { attempt } from '../../fk/attempt';

export const publicSettingsKey = (space: string) => ['space-public-settings', space] as const;

const decode = (value: unknown) => Schema.is(PublishResponse)(value) ? value : null;

/** The site settings of the space, read through the shared cache. They are read once and not retried: the dialog has its own Retry. */
export const LoadPublish = Command.define('SidebarLoadPublish', {
  args: { space: Schema.String, locale: Schema.String },
  messages: [Message.LoadedPublish],
  execute: ({ space, locale }) => Effect.flatMap(QueryStore, store => attempt(() => store.client().fetchQuery({
    queryKey: [...publicSettingsKey(space)], queryFn: () => api.getSpacePublicSettings(space), retry: false, staleTime: 0,
  })).pipe(
    Effect.map(response => Message.LoadedPublish({ response: decode(response), error: decode(response) ? null : errorMessage(locale, new Error('shape'), 'publish.loadFailed') })),
    Effect.catch(error => Effect.succeed(Message.LoadedPublish({ response: null, error: errorMessage(locale, error, 'publish.loadFailed') }))),
  )),
});

/** Publishing or unpublishing the space. Every list that shows visibility reads again. */
export const SetVisibility = Command.define('SidebarSetVisibility', {
  args: { space: Schema.String, publish: Schema.Boolean, locale: Schema.String },
  messages: [Message.VisibilitySettled],
  execute: ({ space, publish, locale }) => Effect.flatMap(QueryStore, store => attempt(() => authorization.publish(space, publish)).pipe(
    Effect.andThen(() => Effect.promise(() => Promise.all([['spaces'], ['access'], ['admin', 'spaces'], [...publicSettingsKey(space)]].map(queryKey => store.client().invalidateQueries({ queryKey }))))),
    Effect.andThen(() => toast(translator(locale)('members.visibility.changed'), 'info')),
    Effect.as(Message.VisibilitySettled({ text: null })),
    Effect.catch(error => Effect.succeed(Message.VisibilitySettled({ text: errorMessage(locale, error, 'access.spaces.visibilityFailed') }))),
  )),
});

/** One request saves all the site options. */
export const SavePublish = Command.define('SidebarSavePublish', {
  args: { space: Schema.String, settings: PublishSettings, locale: Schema.String },
  messages: [Message.SavedPublish],
  execute: ({ space, settings, locale }) => Effect.flatMap(QueryStore, store => attempt(() => api.updateSpacePublicSettings(space, settings)).pipe(
    Effect.tap(saved => Effect.sync(() => store.client().setQueryData([...publicSettingsKey(space)], saved))),
    Effect.tap(() => toast(translator(locale)('publish.saved'), 'info')),
    Effect.map(saved => Message.SavedPublish({ response: decode(saved), text: null })),
    Effect.catch(error => Effect.succeed(Message.SavedPublish({ response: null, text: errorMessage(locale, error, 'publish.saveFailed') }))),
  )),
});

export const CopyUrl = Command.define('SidebarCopyUrl', {
  args: { url: Schema.String, locale: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ url, locale }) => attempt(() => navigator.clipboard.writeText(url)).pipe(
    Effect.andThen(() => toast(translator(locale)('share.linkCopied'), 'info')),
    Effect.catch(() => toast(translator(locale)('share.copyFailed'), 'error')),
    Effect.as(Message.EffectFinished()),
  ),
});
