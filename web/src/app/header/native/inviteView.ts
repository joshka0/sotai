import { INVITE_MAX_LIFETIME_DAYS } from '@shared/invites';
import { type Html, type HtmlBuilder } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { dateLocale } from '../../formatDate';
import { type T } from '../../sidebar/page/viewTypes';
import { actionIcon } from './actionIcons';
import { type Role } from './accessModel';
import { inlineConfirm } from './confirmView';
import { heldInviteLink } from './inviteLink';
import { validDays } from './inviteCommand';
import { type InviteState } from './inviteModel';
import { REVOKE_INVITE_CANCEL } from './inviteUpdate';
import { Message } from './message';
import { type Model } from './model';

type H = HtmlBuilder<Message>;

const ROLES: ReadonlyArray<typeof Role.Type> = ['viewer', 'commenter', 'editor', 'manager'];

const FIELD = 'rounded-md border border-border bg-surface px-2 py-1 text-sm text-foreground';

const revealBox = (h: H, t: T, invite: InviteState): Html => {
  const url = heldInviteLink() ?? '';

  return h.div([h.Class('rounded-lg border border-warning bg-warning-muted p-3')], [
    h.p([h.Class('mb-2 text-xs font-medium text-warning')], [t('invites.linkCreated')]),
    h.div([h.Class('flex items-center gap-2')], [
      h.a([h.Href(url), h.Target('_blank'), h.Rel('noopener noreferrer'), h.Class('min-w-0 flex-1 truncate rounded bg-surface px-2 py-1.5 font-mono text-xs text-foreground underline decoration-dotted underline-offset-2')], [url]),
      h.button([h.Type('button'), h.OnClick(Message.InviteCopyRequested()), h.AriaLabel(t('ui.copy')), h.Title(t('ui.copy')), h.Class('shrink-0 rounded-md border border-border p-1.5 text-muted hover:bg-surface-muted')],
        [invite.copied ? actionIcon(h, 'check', 'size-3.5 text-success') : actionIcon(h, 'copy', 'size-3.5')]),
    ]),
    h.button([h.Type('button'), h.OnClick(Message.InviteDismissed()), h.Class('mt-2 text-xs text-warning underline underline-offset-2')], [t('ui.close')]),
  ]);
};

const row = (h: H, t: T, locale: string, entry: InviteState['list']['rows'][number]): Html => {
  const membership = entry.grants.map(grant => `${grant.node} (${grant.role})`).join(', ') || (entry.isAdmin ? '' : '—');
  const expires = new Date(entry.expiresAt).toLocaleDateString(dateLocale(locale), { day: 'numeric', month: 'short', year: 'numeric' });

  return h.li([h.Key(entry.id), h.Class('flex items-center gap-2 rounded-md border border-border px-3 py-2')], [
    h.div([h.Class('min-w-0 flex-1')], [
      h.div([h.Class('truncate text-sm text-foreground')], [[membership, entry.isAdmin ? t('invites.instanceAdmin') : null].filter(Boolean).join(' + ')]),
      h.div([h.Class('mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted')], [
        h.span([], [entry.email]), ...(entry.acceptedAt ? [h.span([], [`· ${t('invites.accepted')}`])] : []), h.span([], [`· ${t('invites.expiresAt', { date: expires })}`]),
      ]),
    ]),
    h.button([h.Type('button'), h.OnClick(Message.InviteRevokeAsked({ id: entry.id })), h.AriaLabel(t('ui.revoke')), h.Title(t('ui.revoke')), h.Class('shrink-0 rounded p-1.5 text-muted hover:bg-surface-muted hover:text-danger')], [actionIcon(h, 'trash2', 'size-3.5')]),
  ]);
};

const form = (h: H, t: T, model: Model, invite: InviteState): Html => {
  const space = model.actions.access.node.data?.space;
  const valid = validDays(invite.days) !== null && invite.email.trim() !== '';

  return h.form([h.Class('flex flex-col gap-3 rounded-md border border-border p-3'), h.OnSubmit(Message.InviteSubmitted())], [
    h.label([h.Class('flex items-center gap-2 text-sm text-foreground')], [
      t('invites.presetSpace', { space: space?.name ?? model.actions.access.id }),
      h.select([h.Class(`kit-select__control ${FIELD}`), h.OnChange(value => Message.InviteRole({ role: ROLES.find(role => role === value) ?? 'viewer' }))],
        ROLES.map(role => h.option([h.Key(role), h.Value(role), h.Selected(role === invite.role)], [role]))),
    ]),
    h.label([h.Class('flex w-36 flex-col gap-1 text-xs text-muted')], [t('invites.expiresInDays'),
      h.input([h.Type('number'), h.Attribute('min', '1'), h.Attribute('max', String(INVITE_MAX_LIFETIME_DAYS)), h.Attribute('step', '1'), h.Value(invite.days), h.OnInput(value => Message.InviteDays({ value })), h.Class(FIELD)])]),
    h.label([h.Class('flex flex-col gap-1 text-xs text-muted')], [t('invites.email'),
      h.input([h.Type('email'), h.Required(true), h.Placeholder('user@example.com'), h.Value(invite.email), h.OnInput(value => Message.InviteEmail({ value })), h.Class(FIELD)])]),
    ...(invite.formError ? [h.p([h.Role('alert'), h.Class('text-xs text-danger')], [invite.formError])] : []),
    h.div([h.Class('flex justify-end gap-2')], [
      button(h, { variant: 'ghost', isDisabled: invite.busy, onClick: Message.InviteFormCancelled() }, [t('ui.cancel')]),
      button(h, { variant: 'primary', isDisabled: !valid || invite.busy, attributes: [h.Type('submit')] }, [invite.busy ? t('invites.creating') : t('invites.createLink')]),
    ]),
  ]);
};

/** The invitations of the space, in the place of the access list: the same panel the React dialog stacked on top. */
export const inviteBody = (h: H, t: T, model: Model, invite: InviteState): Html => {
  const space = model.actions.access.node.data?.space?.id ?? model.actions.access.id;
  const rows = invite.list.rows.filter(entry => entry.grants.some(grant => grant.node === space));
  const asked = invite.revoking === null ? undefined : rows.find(entry => entry.id === invite.revoking);

  return h.div([h.Class('flex flex-col gap-4')], [
    h.div([], [button(h, { variant: 'ghost', size: 'sm', onClick: Message.InviteClosed() }, [t('ui.back')])]),
    ...(invite.list.status === 'failed' ? [h.p([h.Class('text-sm text-muted')], [t('invites.notLive')])] : [
      ...(asked ? [inlineConfirm(h, { title: t('invites.revokeConfirmTitle'), body: t('invites.revokeConfirmBody'), confirmLabel: t('ui.revoke'), cancelLabel: t('ui.cancel'),
        busy: invite.revokeBusy, cancelId: REVOKE_INVITE_CANCEL, onCancel: Message.InviteRevokeCancelled(), onConfirm: Message.InviteRevokeConfirmed() })] : []),
      ...(invite.reveal ? [revealBox(h, t, invite)] : []),
      ...(invite.list.status === 'loading' ? [h.p([h.Class('text-sm text-muted')], [t('ui.loading')])] : []),
      ...(invite.list.status === 'ready' && rows.length === 0 ? [h.p([h.Class('text-sm text-muted')], [t('invites.empty')])] : []),
      ...(rows.length > 0 ? [h.ul([h.Class('flex flex-col gap-1.5')], rows.map(entry => row(h, t, model.context.locale, entry)))] : []),
      invite.creating ? form(h, t, model, invite)
        : h.button([h.Type('button'), h.OnClick(Message.InviteFormOpened()), h.Class('flex w-fit items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-foreground hover:bg-surface-muted')], [actionIcon(h, 'plus', 'size-3.5'), ` ${t('invites.createLink')}`]),
    ]),
  ]);
};
