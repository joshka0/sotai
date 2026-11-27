import { type Html } from 'foldkit/html';
import { formatRelativeDate } from '../../history';
import { confirmPanel } from './confirm';
import { icon } from './icons';
import { Message } from './message';
import { type Dialogs } from './model';
import { type H, type T } from './viewTypes';

type Credentials = Extract<Dialogs, { _tag: 'ConfluenceCredentials' }>;

/** The saved Confluence credentials: host, kind and date, never a token. A list the server does not have is a quiet "not live" hint. */
export const credentialsBody = (h: H, t: T, dialog: Credentials): ReadonlyArray<Html> => {
  if (dialog.list._tag === 'Failed') return [h.p([h.Class('text-sm text-muted')], [t('git.confluenceCredentials.notLive')])];
  const list = dialog.list._tag === 'Ready' ? dialog.list.value : [];
  const confirm = dialog.confirm;

  return [h.div([h.Class('flex flex-col gap-3')], [
    ...(confirm ? [confirmPanel(h, {
      title: t('git.confluenceCredentials.deleteConfirmTitle'), body: t('git.confluenceCredentials.deleteConfirmBody'), confirmLabel: t('ui.delete'), cancelLabel: t('ui.cancel'), pending: confirm.pending,
    })] : []),
    h.p([h.Class('text-xs text-muted')], [t('git.confluenceCredentials.intro')]),
    ...(dialog.list._tag === 'Loading' ? [h.p([h.Class('text-sm text-muted')], [t('ui.loading')])] : []),
    ...(dialog.list._tag === 'Ready' && list.length === 0 ? [h.p([h.Class('text-sm text-muted')], [t('git.confluenceCredentials.empty')])] : []),
    ...(list.length > 0 ? [h.ul([h.Class('flex flex-col gap-1.5')], list.map(credential => h.li([h.Key(credential.id), h.Class('flex items-center justify-between gap-2 rounded-md border border-border px-2.5 py-1.5')], [
      h.div([h.Class('min-w-0')], [
        h.div([h.Class('truncate text-sm text-foreground')], [credential.label]),
        h.div([h.Class('truncate text-xs text-muted')], [`${t(`git.confluenceCredentials.kind.${credential.kind}`)} · ${credential.host}${credential.email ? ` · ${credential.email}` : ''} · ${formatRelativeDate(credential.createdAt)}`]),
      ]),
      h.button([h.Type('button'), h.Title(t('ui.delete')), h.AriaLabel(t('git.confluenceCredentials.deleteNamed', { name: credential.label })),
        h.OnClick(Message.AskedConfirm({ kind: 'credential', id: credential.id })), h.Class('shrink-0 rounded p-1.5 text-muted hover:bg-surface-muted hover:text-danger')], [icon(h, 'trash', 'size-3.5')]),
    ])))] : []),
  ])];
};
