import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { api, ApiError } from '../../api';
import { setUiLanguage } from '../../../i18n';
import { setTheme, setWidth } from '../../settingsStore';
import { toast } from './command';
import { translator } from './createCommands';
import { Message } from './message';
import { LanguageChoice, ThemeChoice, WidthChoice } from './model';
import { attempt } from '../../fk/attempt';

/** Saves the display name. A refusal (400) says a name is required; any other failure says the save failed. */
export const SaveName = Command.define('SidebarSaveName', {
  args: { name: Schema.String, previous: Schema.String, locale: Schema.String },
  messages: [Message.NameSettled],
  execute: ({ name, previous, locale }) =>
    attempt(() => api.updateMyPreferences({ name })).pipe(
      Effect.as(Message.NameSettled({ ok: true, previous })),
      Effect.catch((error) =>
        toast(translator(locale)(error instanceof ApiError && error.status === 400 ? 'settings.name.required' : 'settings.name.saveFailed'), 'error').pipe(
          Effect.as(Message.NameSettled({ ok: false, previous })),
        ),
      ),
    ),
});

export const RefuseEmptyName = Command.define('SidebarRefuseEmptyName', {
  args: { locale: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ locale }) => toast(translator(locale)('settings.name.required'), 'error').pipe(Effect.as(Message.EffectFinished())),
});

/** Saves the @handle; `null` clears it. A taken handle (409) says so; any other failure says the save failed. */
export const SaveUsername = Command.define('SidebarSaveUsername', {
  args: { username: Schema.NullOr(Schema.String), previous: Schema.String, locale: Schema.String },
  messages: [Message.UsernameSettled],
  execute: ({ username, previous, locale }) =>
    attempt(() => api.updateMyPreferences({ username })).pipe(
      Effect.as(Message.UsernameSettled({ ok: true, previous })),
      Effect.catch((error) =>
        toast(translator(locale)(error instanceof ApiError && error.status === 409 ? 'settings.username.taken' : 'settings.username.saveFailed'), 'error').pipe(
          Effect.as(Message.UsernameSettled({ ok: false, previous })),
        ),
      ),
    ),
});

/** The store tells the dialog the new value (see `WatchSettings`). */
export const ApplyTheme = Command.define('SidebarApplyTheme', {
  args: { theme: ThemeChoice },
  messages: [Message.EffectFinished],
  execute: ({ theme }) =>
    Effect.sync(() => {
      setTheme(theme);

      return Message.EffectFinished();
    }),
});

export const ApplyWidth = Command.define('SidebarApplyWidth', {
  args: { width: WidthChoice },
  messages: [Message.EffectFinished],
  execute: ({ width }) =>
    Effect.sync(() => {
      setWidth(width);

      return Message.EffectFinished();
    }),
});

/**
 * Downloads the language if it is not in the app yet, switches to it and remembers it on the profile; the root learns the
 * new language from i18next, so no native screen redraws before the download ends. A failed download keeps the language
 * as it was and says so.
 */
export const ChangeLanguage = Command.define('SidebarChangeLanguage', {
  args: { language: LanguageChoice, locale: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ language, locale }) =>
    attempt(() => setUiLanguage(language)).pipe(
      Effect.catch(() => toast(translator(locale)('settings.language.loadFailed'), 'error')),
      Effect.as(Message.EffectFinished()),
    ),
});
