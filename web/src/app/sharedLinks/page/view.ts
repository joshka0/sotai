import { type Html, type HtmlBuilder } from 'foldkit/html';
import { defineView } from 'foldkit/submodel';
import { formatDateTime } from '../../formatDate';
import { buttonClass } from '../../fk/kit/button';
import { inlineConfirm } from '../../header/native/confirmView';
import { Message } from './message';
import { type Model, type Row } from './model';
import { REVOKE_CANCEL } from './update';
import { backIcon, icon } from './icons';
import { type ViewInputs } from './viewTypes';

type H = HtmlBuilder<Message>;

type T = ViewInputs['t'];

const pageUrl = (row: Row): string => `/s/${encodeURIComponent(row.space)}/p/${encodeURIComponent(row.pageId)}`;

const fact = (h: H, label: string, value: string): Html => h.div([h.Class('flex min-w-0 gap-1.5 md:block')], [
  h.dt([h.Class('shrink-0 text-xs text-muted md:mb-0.5')], [label]),
  h.dd([h.Class('m-0 min-w-0 truncate')], [value]),
]);

const confirm = (h: H, t: T, busy: boolean): Html => inlineConfirm(h, {
  title: t('share.revokeConfirmTitle'), body: t('share.revokeConfirmBody', { mode: t('share.mode.view') }),
  confirmLabel: t('ui.revoke'), cancelLabel: t('ui.cancel'), busy, cancelId: REVOKE_CANCEL,
  onCancel: Message.RevokeCancelled(), onConfirm: Message.RevokeConfirmed(),
});

const iconButton = (h: H, label: string, onClick: Message, danger: boolean, disabled: boolean, icon: Html): Html => h.button([
  h.Type('button'), h.AriaLabel(label), h.Title(label), h.Disabled(disabled), h.OnClick(onClick),
  h.Class(buttonClass(danger ? 'danger' : 'secondary', 'md', true)),
], [icon]);

const row = (h: H, t: T, model: Model, item: Row): Html => h.li([h.Key(item.id), h.Class('flex flex-col gap-3 border-b border-border p-3 last:border-b-0')], [
  h.div([h.Class('flex items-start gap-2')], [
    h.a([h.Href(pageUrl(item)), h.OnClick(Message.Navigate({ url: pageUrl(item) })),
      h.Class('min-w-0 truncate font-medium text-accent underline underline-offset-2')], [item.title]),
    ...(item.works ? [] : [h.span([h.Class('shrink-0 rounded bg-danger-muted px-1.5 py-0.5 text-xs font-medium text-danger')], [t('sharedLinks.notWorking')])]),
    h.span([h.Class('flex-1')], []),
    h.div([h.Class('flex shrink-0 gap-1.5')], [
      iconButton(h, t('share.copyLink'), Message.Copy({ id: item.id }), false, false, icon(h, 'copy', 'size-4')),
      iconButton(h, t('share.revokeLink'), Message.RevokeAsked({ id: item.id }), true, model.busy, icon(h, 'trash', 'size-4')),
    ]),
  ]),
  h.dl([h.Class('m-0 grid grid-cols-1 gap-1 text-sm md:grid-cols-4 md:gap-4')], [
    fact(h, t('sharedLinks.space'), item.spaceName),
    fact(h, t('sharedLinks.createdBy'), item.createdByName),
    fact(h, t('sharedLinks.created'), formatDateTime(item.createdAt, model.locale)),
    fact(h, t('sharedLinks.expires'), item.expiresAt === null ? t('sharedLinks.never') : formatDateTime(item.expiresAt, model.locale)),
  ]),
  ...(model.revoking === item.id ? [confirm(h, t, model.busy)] : []),
]);

const body = (h: H, t: T, model: Model): Html => {
  const list = model.list;

  if (list._tag === 'Loading') return h.p([h.Class('text-sm text-muted')], [t('ui.loading')]);

  if (list._tag === 'Failed') return h.p([h.Class('text-sm text-danger')], [t('sharedLinks.loadFailed')]);

  if (list.rows.length === 0) return h.p([h.DataAttribute('testid', 'empty-state'), h.Class('text-sm text-muted')], [t('sharedLinks.empty')]);

  return h.ul([h.Class('m-0 list-none overflow-hidden rounded-lg border border-border bg-surface p-0')], list.rows.map(item => row(h, t, model, item)));
};

export const view = defineView<Model, Message, ViewInputs>((model, { t }, h: H) => h.div([h.Class('h-full overflow-y-auto bg-surface dark:bg-background')], [
  h.header([h.Class('flex h-14 items-center gap-2 border-b border-border px-3 md:gap-3 md:px-4')], [
    h.a([h.Href('/'), h.AriaLabel(t('ui.back')), h.OnClick(Message.Navigate({ url: '/' })), h.Class(buttonClass('ghost', 'md', true, 'shrink-0'))], [backIcon(h)]),
    h.h1([h.Class('truncate text-sm font-semibold text-foreground')], [t('sharedLinks.title')]),
  ]),
  h.main([h.Class('mx-auto max-w-4xl p-4 md:p-6')], [body(h, t, model)]),
]));
