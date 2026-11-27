import { Match, Option } from 'effect';
import { type Html } from 'foldkit/html';
import { normalizeUsername } from '@shared/contracts';
import { button } from '../../fk/kit/button';
import { UI_LANGUAGES, languageName } from '../../../i18n/languages';
import { icon } from './icons';
import { Message } from './message';
import { type Dialogs } from './model';
import { linkErrorKey } from './microsoftLink';
import { type H, type T } from './viewTypes';

type Settings = Extract<Dialogs, { _tag: 'Settings' }>;

const field = (h: H, label: string, content: Html): Html => h.div([h.Key(label)], [h.div([h.Class('mb-1 text-xs font-medium text-muted')], [label]), content]);

/**
 * A text field that saves when Enter is pressed or focus leaves it. Escape puts the saved value back and leaves the dialog
 * open: the handler prevents the default, which the dialog reads as "handled". Save and revert read the model in `update`,
 * so the handlers here close over nothing.
 */
const textField = (h: H, config: { label: string; placeholder: string; value: string; maxLength: number; prefix?: string; edit: (value: string) => Message; commit: Message; revert: Message }): Html =>
  h.div([h.Class('flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-sm focus-within:border-border')], [
    ...(config.prefix ? [h.span([h.AriaHidden(true), h.Class('text-muted')], [config.prefix])] : []),
    h.input([
      h.Type('text'), h.Value(config.value), h.Placeholder(config.placeholder), h.Maxlength(config.maxLength), h.AriaLabel(config.label),
      h.OnInput(config.edit), h.OnBlur(config.commit),
      h.OnKeyDownPreventDefault(key => Match.value(key).pipe(
        Match.when('Enter', () => Option.some(config.commit)),
        Match.when('Escape', () => Option.some(config.revert)),
        Match.orElse(() => Option.none()),
      )),
      h.Class('w-full min-w-0 bg-transparent text-foreground outline-none'),
    ]),
  ]);

const segmented = <V extends string>(h: H, label: string, value: V | null, options: ReadonlyArray<{ value: V; label: string }>, choose: (value: V) => Message): Html =>
  h.div([h.Role('group'), h.AriaLabel(label), h.Class('flex flex-wrap gap-0.5 rounded-md bg-surface-muted p-0.5')], options.map(option => h.button([
    h.Key(option.value), h.Type('button'), h.AriaPressed(String(value === option.value)), h.OnClick(choose(option.value)),
    h.Class(`flex-1 rounded px-1.5 py-1 text-xs font-medium transition-colors ${value === option.value ? 'bg-surface text-foreground shadow-sm' : 'text-muted hover:text-foreground'}`),
  ], [option.label])));

/**
 * The person's Microsoft account: linked, or a button that links the one they sign in to Microsoft with, so apps that
 * act for them with a Microsoft token (Teams) reach Sotai. The error says how the last attempt ended.
 */
const microsoftField = (h: H, t: T, dialog: Settings): Html => {
  const state = dialog.microsoft;

  const status = Match.value(state).pipe(
    Match.when('linked', () => h.p([h.Class('flex items-center gap-1.5 text-sm text-foreground')], [icon(h, 'check', 'size-4 shrink-0 text-success'), t('settings.microsoft.linked')])),
    Match.when('loading', () => h.p([h.Class('text-sm text-muted')], [t('settings.microsoft.loading')])),
    Match.when('hidden', () => null),
    Match.orElse(() => button(h, { variant: 'secondary', size: 'sm', isDisabled: state === 'starting', onClick: Message.RequestedMicrosoftLink(), className: 'self-start' }, [
          h.img([h.Src('/microsoft.svg'), h.Alt(''), h.AriaHidden(true), h.Class('size-4')]),
          t(state === 'starting' ? 'settings.microsoft.starting' : 'settings.microsoft.link'),
        ])),
  );

  const error = dialog.microsoftError;

  return field(h, t('settings.microsoft.label'), h.div([h.Class('flex flex-col gap-1.5')], [
    ...(status ? [status] : []),
    ...(error ? [h.p([h.Role('alert'), h.Class('text-xs text-danger')], [t(linkErrorKey(error), { code: error })])] : []),
  ]));
};

/** Name, @handle, content width, theme and language. Width, theme and language apply at once; the two names save as above. */
export const settingsBody = (h: H, t: T, dialog: Settings, locale: string): ReadonlyArray<Html> => {
  const current = UI_LANGUAGES.find(language => language === locale) ?? null;
  const trimmed = dialog.username.trim();
  const preview = normalizeUsername(dialog.username);

  return [h.div([h.Class('flex flex-col gap-3.5')], [
    field(h, t('settings.name.label'), textField(h, {
      label: t('settings.name.label'), placeholder: t('settings.name.placeholder'), value: dialog.name, maxLength: 80,
      edit: value => Message.EditedName({ value }), commit: Message.CommittedName(), revert: Message.RevertedName(),
    })),
    field(h, t('settings.username.label'), h.div([h.Class('flex flex-col gap-1')], [
      textField(h, {
        label: t('settings.username.label'), placeholder: t('settings.username.placeholder'), value: dialog.username, maxLength: 40, prefix: '@',
        edit: value => Message.EditedUsername({ value }), commit: Message.CommittedUsername(), revert: Message.RevertedUsername(),
      }),
      ...(trimmed !== '' && preview !== trimmed ? [h.p([h.Class('text-xs text-muted')], [t('settings.username.willBeSaved', { username: preview })])] : []),
    ])),
    field(h, t('settings.width.label'), segmented(h, t('settings.width.label'), dialog.width, [
      { value: 'narrow', label: t('settings.width.narrow') }, { value: 'wide', label: t('settings.width.wide') },
    ], width => Message.ChoseWidth({ width }))),
    field(h, t('settings.theme.label'), segmented(h, t('settings.theme.label'), dialog.theme, [
      { value: 'light', label: t('settings.theme.light') }, { value: 'dark', label: t('settings.theme.dark') }, { value: 'system', label: t('settings.theme.system') },
    ], theme => Message.ChoseTheme({ theme }))),
    // Each language is named in itself, never translated.
    field(h, t('settings.language.label'), segmented(h, t('settings.language.label'), current, UI_LANGUAGES.map(language => ({ value: language, label: languageName(language) })),
      language => Message.ChoseLanguage({ language }))),
    ...(dialog.microsoft !== 'hidden' || dialog.microsoftError ? [microsoftField(h, t, dialog)] : []),
    h.button([
      h.Type('button'), h.OnClick(Message.OpenedSharedLinks()),
      h.Class('flex w-full items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-left text-sm hover:bg-surface-muted'),
    ], [t('sharedLinks.title'), icon(h, 'chevronRight', 'size-4 shrink-0 text-muted')]),
  ])];
};
