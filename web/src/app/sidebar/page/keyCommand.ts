import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { api, ApiError } from '../../api';
import { toast } from './command';
import { errorMessage, translator } from './createCommands';
import { Message } from './message';
import { KeyInfo } from './model';
import { QueryStore } from './store';
import { attempt } from '../../fk/attempt';

const infoKey = (space: string) => ['assistant', 'shared-key', 'space', space] as const;

/** A change of the key makes every cached assistant setting and the model list stale: the chat panel reads them again. */
const refresh = (space: string) =>
  Effect.flatMap(QueryStore, (store) =>
    Effect.promise(() =>
      Promise.all([infoKey(space), ['assistant', 'settings'], ['assistant', 'models']].map((queryKey) => store.client().invalidateQueries({ queryKey }))),
    ),
  );

/** Who set the shared key of the space and when. The key itself never comes back from the server. */
export const LoadKey = Command.define('SidebarLoadKey', {
  args: { space: Schema.String, locale: Schema.String },
  messages: [Message.LoadedKey],
  execute: ({ space, locale }) =>
    Effect.flatMap(QueryStore, (store) =>
      attempt(() =>
        store.client().fetchQuery({ queryKey: [...infoKey(space)], queryFn: () => api.getSpaceAssistantKey(space), staleTime: 0, retry: false }),
      ).pipe(
        Effect.map((info) =>
          Schema.is(KeyInfo)(info)
            ? Message.LoadedKey({ info, error: null })
            : Message.LoadedKey({ info: null, error: errorMessage(locale, new Error('shape'), 'assistant.sharedKey.loadFailed') }),
        ),
        Effect.catch((error) => Effect.succeed(Message.LoadedKey({ info: null, error: errorMessage(locale, error, 'assistant.sharedKey.loadFailed') }))),
      ),
    ),
});

export const KEY_INPUT = 'assistant-key-input';

const keyInput = (): HTMLInputElement | null => {
  const input = document.getElementById(KEY_INPUT);

  return input instanceof HTMLInputElement ? input : null;
};

/**
 * Cursor checks the key and the server stores it encrypted. The key is read from the input here and cleared from it once
 * the server took it, so it never enters the Model, a Message or Command args. A refused check (400) says the key failed.
 */
export const SaveKey = Command.define('SidebarSaveKey', {
  args: { space: Schema.String, locale: Schema.String },
  messages: [Message.SavedKey],
  execute: ({ space, locale }) =>
    attempt(() => api.saveSpaceAssistantKey(space, keyInput()?.value.trim() ?? '')).pipe(
      Effect.tap(() =>
        Effect.sync(() => {
          const input = keyInput();

          if (input) input.value = '';
        }),
      ),
      Effect.tap((result) => toast(translator(locale)('assistant.sharedKey.saved', { name: result.apiKeyName ?? '' }), 'info')),
      Effect.andThen(() => refresh(space)),
      Effect.as(Message.SavedKey({ ok: true })),
      Effect.catch((error) =>
        toast(
          error instanceof ApiError && error.status === 400
            ? translator(locale)('assistant.settings.checkFailed')
            : errorMessage(locale, error, 'assistant.settings.saveFailed'),
          'error',
        ).pipe(Effect.as(Message.SavedKey({ ok: false }))),
      ),
    ),
});

export const RemoveKey = Command.define('SidebarRemoveKey', {
  args: { space: Schema.String, locale: Schema.String },
  messages: [Message.RemovedKey],
  execute: ({ space, locale }) =>
    attempt(() => api.deleteSpaceAssistantKey(space)).pipe(
      Effect.andThen(() => refresh(space)),
      Effect.as(Message.RemovedKey({ ok: true })),
      Effect.catch((error) =>
        toast(errorMessage(locale, error, 'assistant.sharedKey.removeFailed'), 'error').pipe(Effect.as(Message.RemovedKey({ ok: false }))),
      ),
    ),
});
