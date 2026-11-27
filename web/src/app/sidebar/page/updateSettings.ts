import { Predicate } from 'effect';
import { normalizeUsername } from '@shared/contracts';
import { closeDialog, openDialog } from './dialogs';
import { type Message } from './message';
import { type Dialogs, type Model } from './model';
import { ApplyTheme, ApplyWidth, ChangeLanguage, RefuseEmptyName, SaveName, SaveUsername } from './settingsCommand';
import { LoadMicrosoftLink, StartMicrosoftLink } from './microsoftLinkCommand';
import { Out, type Result } from './types';

type Settings = Extract<Dialogs, { _tag: 'Settings' }>;

/** Opens Settings. With Microsoft sign-in on, it asks whether the person has a Microsoft account; `microsoftError` is how the last link ended. */
export const openSettings = (model: Model, microsoftError: string | null = null): Result => openDialog(model, {
  _tag: 'Settings', name: model.context.userName, savedName: model.context.userName, username: model.context.username, savedUsername: model.context.username, theme: model.browser?.theme ?? null, width: model.browser?.width ?? null,
  microsoft: model.context.microsoftSignIn ? 'loading' : 'hidden', microsoftError,
}, model.context.microsoftSignIn ? [LoadMicrosoftLink()] : []);

/** What the fields show follows the person's name and handle, as they change on the server (another tab, an admin) or after a save. */
export const syncSettings = (model: Model, before: Model['context']): Model => {
  const dialog = model.dialog;

  if (!Predicate.isTagged(dialog, 'Settings')) return model;
  const { userName, username } = model.context;

  const next = {
    ...dialog,
    ...(userName === before.userName ? {} : { name: userName, savedName: userName }),
    ...(username === before.username ? {} : { username, savedUsername: username }),
  };

  return { ...model, dialog: next };
};

const commitName = (model: Model, dialog: Settings): Result => {
  const name = dialog.name.trim();

  // A name cannot be unset: the menu, the avatar and the member lists all show it. Say so and put the saved one back.
  if (name === '') return { model: { ...model, dialog: { ...dialog, name: dialog.savedName } }, commands: [RefuseEmptyName({ locale: model.context.locale })] };

  if (name === dialog.savedName) return { model: { ...model, dialog: { ...dialog, name } } };

  return { model: { ...model, dialog: { ...dialog, name, savedName: name } }, commands: [SaveName({ name, previous: dialog.savedName, locale: model.context.locale })] };
};

const commitUsername = (model: Model, dialog: Settings): Result => {
  const username = normalizeUsername(dialog.username);

  if (username === dialog.savedUsername) return { model: { ...model, dialog: { ...dialog, username } } };

  return { model: { ...model, dialog: { ...dialog, username, savedUsername: username } },
    commands: [SaveUsername({ username: username === '' ? null : username, previous: dialog.savedUsername, locale: model.context.locale })] };
};

export const settingsUpdate = (model: Model, message: Message): Result | null => {
  // A save outlives the dialog: the session still refreshes when the dialog closed before the answer came.
  if (Predicate.isTagged(message, 'NameSettled') || Predicate.isTagged(message, 'UsernameSettled')) {
    const dialog = Predicate.isTagged(model.dialog, 'Settings') ? model.dialog : null;

    const restored = !message.ok && dialog
      ? { ...model, dialog: Predicate.isTagged(message, 'NameSettled') ? { ...dialog, name: message.previous, savedName: message.previous } : { ...dialog, username: message.previous, savedUsername: message.previous } }
      : model;

    return { model: restored, outs: message.ok ? [Out.RefreshSession()] : [] };
  }

  // Back from Microsoft: Settings shows how the link ended, and the address loses the link parameters.
  if (Predicate.isTagged(message, 'MicrosoftLinkReturned')) {
    const opened = openSettings(model, message.error);

    return { ...opened, outs: [Out.ReplaceUrl({ url: message.url })] };
  }

  // The sidebar mirrors the browser settings for its whole lifetime; an open Settings dialog shows them too.
  if (Predicate.isTagged(message, 'SettingsChanged')) {
    const browser = { theme: message.theme, width: message.width };

    return { model: { ...model, browser, dialog: Predicate.isTagged(model.dialog, 'Settings') ? { ...model.dialog, ...browser } : model.dialog } };
  }

  const dialog = model.dialog;

  if (!Predicate.isTagged(dialog, 'Settings')) return null;
  const set = (patch: Partial<Settings>, commands: Result['commands'] = []): Result => ({ model: { ...model, dialog: { ...dialog, ...patch } }, commands });

  switch (message._tag) {
    case 'EditedName': return set({ name: message.value });
    case 'CommittedName': return commitName(model, dialog);
    case 'RevertedName': return set({ name: dialog.savedName });
    case 'EditedUsername': return set({ username: message.value });
    case 'CommittedUsername': return commitUsername(model, dialog);
    case 'RevertedUsername': return set({ username: dialog.savedUsername });
    case 'ChoseTheme': return {
      model: { ...model, browser: model.browser ? { ...model.browser, theme: message.theme } : null, dialog: { ...dialog, theme: message.theme } },
      commands: [ApplyTheme({ theme: message.theme })],
    };
    case 'ChoseWidth': return {
      model: { ...model, browser: model.browser ? { ...model.browser, width: message.width } : null, dialog: { ...dialog, width: message.width } },
      commands: [ApplyWidth({ width: message.width })],
    };
    case 'ChoseLanguage': return { model, commands: [ChangeLanguage({ language: message.language, locale: model.context.locale })] };
    case 'OpenedSharedLinks': return { ...closeDialog(model), outs: [Out.Navigate({ url: '/shared-links' })] };
    case 'LoadedMicrosoftLink':
      if (dialog.microsoft !== 'loading') return { model };

      // A link that is in place is the answer; an error left from an earlier attempt no longer applies.
      return message.linked === null ? set({ microsoft: 'hidden' }) : message.linked ? set({ microsoft: 'linked', microsoftError: null }) : set({ microsoft: 'unlinked' });
    case 'RequestedMicrosoftLink':
      return dialog.microsoft === 'unlinked' ? set({ microsoft: 'starting', microsoftError: null }, [StartMicrosoftLink()]) : { model };
    case 'MicrosoftLinkFailed': return dialog.microsoft === 'starting' ? set({ microsoft: 'unlinked', microsoftError: message.code }) : { model };
    default: return null;
  }
};
