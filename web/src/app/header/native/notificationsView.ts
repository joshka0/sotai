import { type Html, type HtmlBuilder } from 'foldkit/html';
import { clickAndMark } from './agentMarks';
import { defineView } from 'foldkit/submodel';
import { formatDateTime } from '../../formatDate';
import { select } from '../../fk/kit/select';
import { icon } from '../../sidebar/page/icons';
import { translate, type T } from '../../sidebar/page/viewTypes';
import { BellPanel } from './bellMount';
import { Message } from './message';
import { type Model } from './model';
import { ROLES, type NotificationValue } from './schemas';
import { BELL_TRIGGER } from './notificationsUpdate';

type H = HtmlBuilder<Message>;

const MAX_BADGE = 99;

const person = (who: { name: string; username?: string | null | undefined }): string => who.username ? `${who.name} (@${who.username})` : who.name;

const dot = (h: H, item: NotificationValue): Html | null => item.readAt ? null : h.span([h.Class('mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent'), h.AriaHidden(true)], []);

const stamp = (h: H, item: NotificationValue, locale: string): Html => h.span([h.Class('ml-3.5 text-xs text-muted')], [formatDateTime(item.createdAt, locale)]);

const ROW = 'flex flex-col gap-1 rounded-md px-2.5 py-2 text-sm text-foreground';

const headlineOf = (h: H, item: NotificationValue, text: string): Html => h.span([h.Class('flex items-start gap-2')], [dot(h, item), h.span([h.Class(item.readAt ? 'ml-3.5' : '')], [text])]);

const accessRow = (h: H, t: T, model: Model, item: NotificationValue): Html | null => {
  const request = item.accessRequest;

  if (!request) return null;
  const bell = model.bell;
  const pending = item.kind === 'access_request' && request.status === 'pending';
  const space = request.spaceName || request.space;
  const roleName = (role: string | null | undefined) => t(`roles.${role ?? 'viewer'}`);

  const headline = item.kind === 'access_request' ? t('notifications.request.asks', { name: person(request.requester), space })
    : request.status === 'approved' ? t('notifications.decision.approved', { space, role: roleName(request.grantedRole) }) : t('notifications.decision.denied', { space });

  const by = request.decidedBy ? person(request.decidedBy) : t('notifications.request.someone');

  const outcome = item.kind === 'access_request' && request.status !== 'pending'
    ? (request.status === 'approved' ? t('notifications.request.approvedBy', { name: by, role: roleName(request.grantedRole) }) : t('notifications.request.deniedBy', { name: by })) : null;

  const deciding = bell.deciding[item.id] === true;
  const error = bell.decideErrors[item.id];

  return h.li([h.Key(item.id), h.Class(ROW)], [
    h.div([h.Class('flex items-start gap-2')], [dot(h, item), h.span([h.Class(item.readAt ? 'ml-3.5' : '')], [headline])]),
    stamp(h, item, model.context.locale),
    ...(outcome ? [h.span([h.Class('ml-3.5 text-xs text-muted')], [outcome])] : []),
    ...(pending ? [h.div([h.Class('ml-3.5 mt-1 flex flex-wrap items-center gap-1.5')], [
      select(h, { id: `notif-role-${item.id}`, label: t('notifications.request.roleLabel'), value: bell.roles[item.id] ?? 'viewer', size: 'sm',
        options: ROLES.map(role => ({ value: role, label: t(`roles.${role}`) })), onChange: role => Message.ChangedRole({ id: item.id, role }) }),
      h.button([h.Type('button'), h.Disabled(deciding), h.OnClick(Message.Decision({ id: item.id, requestId: request.id, approve: true })), h.Class('rounded-md bg-accent px-2 py-1 text-xs font-medium text-accent-foreground disabled:opacity-50')], [t('notifications.request.approve')]),
      h.button([h.Type('button'), h.Disabled(deciding), h.OnClick(Message.Decision({ id: item.id, requestId: request.id, approve: false })), h.Class('rounded-md border border-border px-2 py-1 text-xs text-muted hover:bg-surface-muted disabled:opacity-50')], [t('notifications.request.deny')]),
    ])] : []),
    ...(error ? [h.span([h.Class('ml-3.5 text-xs text-danger')], [error])] : []),
  ]);
};

const linkRow = (h: H, model: Model, item: NotificationValue, space: string, pageId: string, threadId: string | null, headline: string, excerpt: string | null): Html =>
  h.li([h.Key(item.id), h.Class(ROW)], [h.a([
    h.Href(`/s/${space}/p/${pageId}`), h.OnClick(Message.OpenedNotification({ space, pageId, threadId })), h.Class('flex flex-col gap-1'),
  ], [
    headlineOf(h, item, headline),
    ...(excerpt === null ? [] : [h.span([h.Class('ml-3.5 line-clamp-2 break-words text-xs text-muted')], [excerpt])]),
    stamp(h, item, model.context.locale),
  ])]);

const row = (h: H, t: T, model: Model, item: NotificationValue): Html | null => {
  if (item.comment) {
    const c = item.comment;

    return linkRow(h, model, item, c.space, c.pageId, c.threadId, t(item.kind === 'comment_mention' ? 'notifications.comment.mention' : 'notifications.comment.reply', { name: person(c.author), page: c.pageTitle }), c.excerpt);
  }

  if (item.task) {
    const k = item.task;

    return linkRow(h, model, item, k.space, k.pageId, null, k.assignedBy ? t('notifications.task.assigned', { name: person(k.assignedBy), page: k.pageTitle }) : t('notifications.task.assignedAnonymous', { page: k.pageTitle }), null);
  }

  return accessRow(h, t, model, item);
};

/** The bell: a count badge, and a list of requests, comments and assignments that a fresh read has confirmed. */
export const bellView = defineView<Model, Message, { locale: string }>((model, { locale }, h: H): Html => {
  const t = translate(locale);
  const bell = model.bell;
  const unread = bell.list?.unread ?? 0;
  const label = unread > 0 ? t('notifications.bellUnread', { count: unread }) : t('notifications.bell');
  const items = [...(bell.list?.items ?? []), ...(bell.more?.items ?? [])].filter(item => (!item.comment && !item.task) || bell.fresh);
  const cursor = bell.more ? bell.more.cursor : bell.list?.nextCursor ?? null;

  return h.div([h.Key('bell'), h.Class('relative shrink-0')], [
    h.button([
      h.Id(BELL_TRIGGER), h.Type('button'), h.AriaLabel(label), h.Title(label), h.AriaHasPopup('true'), h.AriaExpanded(bell.open), ...clickAndMark(h, Message.BellToggled()),
      h.Class('relative inline-flex items-center justify-center rounded-md p-1.5 text-muted hover:bg-surface-muted max-md:min-h-10 max-md:min-w-10'),
    ], [
      icon(h, 'bell', 'size-[17px]'),
      ...(unread > 0 ? [h.span([h.Class('absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-danger px-1 text-center text-[10px] font-medium leading-4 text-white')], [unread > MAX_BADGE ? `${MAX_BADGE}+` : String(unread)])] : []),
    ]),
    ...(bell.open ? [h.div([
      h.Key('panel'), h.Style({ visibility: 'hidden' }), h.OnMount(BellPanel({ buttonId: BELL_TRIGGER })),
      h.Class('absolute z-[80] w-[min(22rem,calc(100vw-1rem))] rounded-lg border border-border bg-surface p-1 shadow-lg'),
    ], [
      items.length === 0 ? h.p([h.Class('px-2.5 py-3 text-sm text-muted')], [t('notifications.empty')])
        : h.ul([h.Class('flex max-h-[min(70vh,26rem)] flex-col gap-0.5 overflow-y-auto')], [
          ...items.map(item => row(h, t, model, item)),
          ...(cursor && bell.fresh ? [h.li([h.Key('more'), h.Class('flex flex-col gap-1 px-2.5 py-2')], [
            h.button([h.Type('button'), h.Disabled(bell.loadingMore), h.OnClick(Message.MoreRequested()), h.Class('self-start rounded-md border border-border px-2 py-1 text-xs text-muted hover:bg-surface-muted disabled:opacity-50')], [t('notifications.more')]),
            ...(bell.moreError ? [h.span([h.Class('text-xs text-danger')], [bell.moreError])] : []),
          ])] : []),
        ]),
    ])] : []),
  ]);
});
