import { type Html, type HtmlBuilder } from 'foldkit/html';
import { defineView } from 'foldkit/submodel';
import { failureText } from '../../fk/failure';
import { Message } from './message';
import { FocusName } from './mount';
import { PASSWORD_INPUT, type Model } from './model';
import { busy, canSubmit, emailOf, normalizedUsername, PASSWORD_MIN, reasonKey } from './rules';
import { type ViewInputs } from './viewTypes';

type H = HtmlBuilder<Message>;

const PRIMARY = 'rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-foreground disabled:opacity-50 dark:bg-accent dark:text-accent-foreground';

const INPUT = 'kit-well h-9 w-full px-3 text-body outline-none placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-50';

const card = (h: H, wide: boolean, children: ReadonlyArray<Html | string | null>): Html =>
  h.div([h.Class('flex h-full min-h-screen items-center justify-center overflow-y-auto bg-surface p-4 dark:bg-background')], [
    h.div([h.Class(`w-full break-words ${wide ? 'max-w-md' : 'max-w-sm text-center text-sm text-muted dark:text-muted'}`)], children),
  ]);

const field = (h: H, id: string, label: string, input: Html): Html =>
  h.div([h.Class('flex flex-col gap-1.5 text-body')], [h.label([h.For(id), h.Class('font-medium text-foreground')], [label]), input]);

const alert = (h: H, text: string, className: string): Html => h.p([h.Role('alert'), h.Class(`${className} text-sm text-danger dark:text-danger`)], [text]);

/**
 * `/invite/:token`: a link that adds a person to spaces. A signed-in visitor joins with the account they have; anyone
 * else signs up. The route is public, so the screen reads the session phase of the root and needs no session to load.
 */
export const view = defineView<Model, Message, ViewInputs>((model, { t, visitor }, h: H) => {
  if (visitor._tag === 'SigningOut') return card(h, false, [t('invites.accept.signingOut')]);

  if (visitor._tag === 'Waiting' || model.invite._tag === 'Loading') return card(h, false, [t('ui.loading')]);
  const invite = model.invite;

  if (invite._tag === 'Failed') return card(h, false, [t('invites.accept.loadFailed')]);

  if (invite._tag === 'Invalid') return card(h, false, [t(reasonKey(invite.reason))]);

  if (visitor._tag === 'SignedIn') {
    return card(h, false, [
      h.p([h.Class('mb-1 text-sm text-muted dark:text-muted')], [t('invites.accept.alreadyLoggedIn', { name: visitor.name })]),
      h.p([h.Class('mb-4 text-sm text-muted dark:text-muted')], [t('invites.accept.newAccountOnly')]),
      h.div([h.Class('flex flex-wrap justify-center gap-2')], [
        h.button([h.Type('button'), h.OnClick(Message.PressedSignOut()), h.Class(PRIMARY)], [t('auth.userMenu.signOut')]),
      ]),
    ]);
  }

  const pinned = invite.email !== null && invite.email !== '';
  const normalized = normalizedUsername(model.username);
  const session = visitor.session;

  return card(h, true, [
    h.h1([h.Class('mb-1 text-xl font-semibold text-foreground dark:text-foreground')], [t('invites.accept.title', { name: invite.invitedBy })]),
    invite.spaces.length > 0
      ? h.p([h.Class('mb-1 text-sm text-muted dark:text-muted')], [
        `${t('invites.accept.spacesIntro')} ${invite.spaces.map(space => `«${space.name}» (${t(`roles.${space.role}`)})`).join(', ')}`])
      : null,
    h.p([h.Class('mb-6 text-sm text-muted dark:text-muted')], [t('invites.accept.subtitle')]),
    h.form([h.Class('flex flex-col gap-3'), h.OnSubmit(Message.SubmittedForm({ session }))], [
      field(h, 'invite-name', t('auth.name'), h.input([h.Key('name'), h.Id('invite-name'), h.Type('text'), h.Required(true), h.Autocomplete('name'), h.OnMount(FocusName()), h.Value(model.name),
        h.OnInput(value => Message.ChangedName({ value })), h.Class(INPUT)])),
      h.div([h.Class('flex flex-col gap-1')], [
        // A few characters of slack over the server's 32, so a pasted "@@…" prefix is not cut before it is normalized.
        field(h, 'invite-username', t('settings.username.label'), h.input([h.Key('username'), h.Id('invite-username'), h.Type('text'), h.Required(true), h.Maxlength(40), h.Placeholder(t('settings.username.placeholder')),
          h.Value(model.username), h.OnInput(value => Message.ChangedUsername({ value })), h.Class(INPUT)])),
        model.username.trim() !== '' && normalized !== model.username.trim()
          ? h.p([h.Class('text-xs text-muted dark:text-muted')], [t('settings.username.willBeSaved', { username: normalized })]) : null,
      ]),
      field(h, 'invite-email', 'Email', h.input([h.Key('email'), h.Id('invite-email'), h.Type('email'), h.Required(true), h.Autocomplete('email'), h.Value(emailOf(model)), h.Disabled(pinned),
        ...(pinned ? [h.Title(t('invites.accept.emailPinnedHint'))] : []), h.OnInput(value => Message.ChangedEmail({ value })), h.Class(INPUT)])),
      field(h, PASSWORD_INPUT, t('auth.setup.passwordLabel'), h.input([h.Key('password'), h.Id(PASSWORD_INPUT), h.Type('password'), h.Required(true), h.Minlength(PASSWORD_MIN), h.Autocomplete('new-password'),
        h.OnInput(value => Message.ChangedPassword({ ready: value.length >= PASSWORD_MIN })), h.Class(INPUT)])),
      model.accept._tag === 'Failed' ? alert(h, failureText(t, model.accept.failure, 'invites.accept.failed'), '') : null,
      h.button([h.Type('submit'), h.Disabled(busy(model) || !canSubmit(model)), h.Class(`mt-2 ${PRIMARY.replace('px-4', 'px-3')}`)],
        [t(busy(model) ? 'invites.accept.accepting' : 'invites.accept.submit')]),
    ]),
  ]);
});
