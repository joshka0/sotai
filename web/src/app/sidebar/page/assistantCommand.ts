import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { api, ApiError } from '../../api';
import { AssistantSettingsValue, ModelsValue } from './accountSchemas';
import { toast } from './command';
import { errorMessage, translator } from './createCommands';
import { Message } from './message';
import { QueryStore } from './store';
import { attempt } from '../../fk/attempt';

/** The id of the key field. The key stays in that input: a Model, a Message or a Command argument would carry it into DevTools. */
export const ASSISTANT_KEY_INPUT = 'sidebar-assistant-key';

const settingsKey = (space: string) => ['assistant', 'settings', space] as const;

const modelsKey = (space: string) => ['assistant', 'models', space] as const;

/** A change of the key or the model makes the cached settings and the model list stale: the chat panel reads them too. */
const refresh = (keys: ReadonlyArray<ReadonlyArray<string>>) => Effect.flatMap(QueryStore, store => Effect.promise(() => Promise.all(keys.map(queryKey => store.client().invalidateQueries({ queryKey: [...queryKey] })))));

const SETTINGS = ['assistant', 'settings'];

const MODELS = ['assistant', 'models'];

export const LoadAssistantSettings = Command.define('SidebarLoadAssistantSettings', {
  args: { space: Schema.String },
  messages: [Message.LoadedAssistantSettings],
  execute: ({ space }) => Effect.flatMap(QueryStore, store => attempt(() => store.client().fetchQuery({ queryKey: [...settingsKey(space)], queryFn: () => api.getAssistantSettings(space), staleTime: 0, retry: false })).pipe(
    Effect.map(settings => Message.LoadedAssistantSettings({ settings: Schema.is(AssistantSettingsValue)(settings) ? settings : null })),
    Effect.catch(() => Effect.succeed(Message.LoadedAssistantSettings({ settings: null }))),
  )),
});

export const LoadAssistantModels = Command.define('SidebarLoadAssistantModels', {
  args: { space: Schema.String },
  messages: [Message.LoadedAssistantModels],
  execute: ({ space }) => Effect.flatMap(QueryStore, store => attempt(() => store.client().fetchQuery({ queryKey: [...modelsKey(space)], queryFn: () => api.getAssistantModels(space), staleTime: 0, retry: false })).pipe(
    Effect.map(models => Message.LoadedAssistantModels({ models: Schema.is(ModelsValue)(models) ? models : null })),
    Effect.catch(() => Effect.succeed(Message.LoadedAssistantModels({ models: null }))),
  )),
});

const keyInput = (): HTMLInputElement | null => {
  const input = document.getElementById(ASSISTANT_KEY_INPUT);

  return input instanceof HTMLInputElement ? input : null;
};

/**
 * Checks the key in the field with Cursor and stores it encrypted. The key is read from the input here and cleared from
 * it once the server took it. A refused check (400) says the key failed the check.
 */
export const SaveAssistantKey = Command.define('SidebarSaveAssistantKey', {
  args: { locale: Schema.String },
  messages: [Message.AssistantWorkSettled],
  execute: ({ locale }) => Effect.gen(function* () {
    const key = keyInput()?.value.trim() ?? '';

    if (key === '') return Message.AssistantWorkSettled({ work: 'save', ok: false });
    const result = yield* attempt(() => api.saveAssistantKey(key));
    const input = keyInput();

    if (input) input.value = '';
    yield* toast(translator(locale)('assistant.settings.savedAs', { name: result.apiKeyName ?? '' }), 'info');
    yield* refresh([SETTINGS, MODELS]);

    return Message.AssistantWorkSettled({ work: 'save', ok: true });
  }).pipe(Effect.catch(error => toast(error instanceof ApiError && error.status === 400 ? translator(locale)('assistant.settings.checkFailed') : errorMessage(locale, error, 'assistant.settings.saveFailed'), 'error')
    .pipe(Effect.as(Message.AssistantWorkSettled({ work: 'save', ok: false }))))),
});

/** Re-checks the key the person would use, a shared key of the space included. */
export const CheckAssistantKey = Command.define('SidebarCheckAssistantKey', {
  args: { space: Schema.String, locale: Schema.String },
  messages: [Message.AssistantWorkSettled],
  execute: ({ space, locale }) => attempt(() => api.checkAssistantKey(undefined, space)).pipe(
    Effect.tap(result => toast(translator(locale)(result.ok ? 'assistant.settings.checkOk' : 'assistant.settings.checkFailed', { name: result.apiKeyName ?? '' }), result.ok ? 'info' : 'error')),
    Effect.as(Message.AssistantWorkSettled({ work: 'check', ok: true })),
    Effect.catch(error => toast(errorMessage(locale, error, 'assistant.settings.checkFailed'), 'error').pipe(Effect.as(Message.AssistantWorkSettled({ work: 'check', ok: false })))),
  ),
});

export const ForgetAssistantKey = Command.define('SidebarForgetAssistantKey', {
  args: { locale: Schema.String },
  messages: [Message.ConfirmSettled],
  execute: ({ locale }) => attempt(() => api.deleteAssistantKey()).pipe(
    Effect.andThen(() => refresh([SETTINGS, MODELS])),
    Effect.as(Message.ConfirmSettled({ kind: 'forget', ok: true })),
    Effect.catch(error => toast(errorMessage(locale, error, 'assistant.settings.forgetFailed'), 'error').pipe(Effect.as(Message.ConfirmSettled({ kind: 'forget', ok: false })))),
  ),
});

export const UpdateAssistantModel = Command.define('SidebarUpdateAssistantModel', {
  args: { space: Schema.String, model: Schema.String, locale: Schema.String },
  messages: [Message.AssistantWorkSettled],
  execute: ({ space, model, locale }) => attempt(() => api.setAssistantModel(model, space)).pipe(
    Effect.andThen(() => refresh([SETTINGS])),
    Effect.as(Message.AssistantWorkSettled({ work: 'model', ok: true })),
    Effect.catch(error => toast(errorMessage(locale, error, 'assistant.settings.modelSaveFailed'), 'error').pipe(Effect.as(Message.AssistantWorkSettled({ work: 'model', ok: false })))),
  ),
});
