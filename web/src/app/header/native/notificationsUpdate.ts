import { DecideRequest, LoadMoreNotifications, MarkAllRead, RefetchNotifications } from './notificationsCommand';
import { FocusControl } from './command';
import { type Message } from './message';
import { type Model } from './model';
import { type Result } from './update';

export const BELL_TRIGGER = 'header-bell-trigger';

/** The bell: its list, the panel, the next pages and the decision on an access request. */
export const bellUpdate = (model: Model, message: Message): Result | null => {
  const bell = model.bell;
  const set = (patch: Partial<typeof bell>): Model => ({ ...model, bell: { ...bell, ...patch } });
  const locale = model.context.locale;

  switch (message._tag) {
    case 'GotNotifications': {
      // A new read of the list starts the loaded pages again.
      const changed = message.list !== bell.list;

      return { model: changed ? set({ list: message.list ?? bell.list, more: null, moreError: null, loadingMore: false, moreGeneration: bell.moreGeneration + 1 }) : model };
    }

    case 'BellToggled': {
      if (bell.open) return { model: set({ open: false }) };
      const opening = bell.openings + 1;
      const unread = (bell.list?.unread ?? 0) > 0;

      return { model: set({ open: true, fresh: false, openings: opening, markingRead: unread || bell.markingRead }),
        commands: [RefetchNotifications({ opening }), ...(unread && !bell.markingRead ? [MarkAllRead()] : [])] };
    }

    case 'BellClosed': return bell.open ? { model: set({ open: false }), commands: message.restoreFocus ? [FocusControl({ id: BELL_TRIGGER })] : [] } : { model };
    case 'NotificationsRefreshed': return message.opening === bell.openings ? { model: set({ fresh: message.ok }) } : { model };
    case 'MarkedRead': return { model: set({ markingRead: false }) };
    case 'MoreRequested': {
      const cursor = bell.more ? bell.more.cursor : bell.list?.nextCursor ?? null;

      return !cursor || bell.loadingMore ? { model } : { model: set({ loadingMore: true, moreError: null }), commands: [LoadMoreNotifications({ locale, cursor, generation: bell.moreGeneration })] };
    }

    case 'LoadedMore': return message.generation !== bell.moreGeneration ? { model } : { model: set({
      loadingMore: false, more: { items: [...(bell.more?.items ?? []), ...message.items], cursor: message.cursor } }) };
    case 'LoadMoreFailed': return message.generation !== bell.moreGeneration ? { model } : { model: set({ loadingMore: false, moreError: message.text }) };
    case 'ChangedRole': return { model: set({ roles: { ...bell.roles, [message.id]: message.role } }) };
    case 'Decision': {
      if (bell.deciding[message.id]) return { model };
      const role = message.approve ? (bell.roles[message.id] ?? 'viewer') : null;
      const chosen = role === 'admin' || role === 'editor' || role === 'viewer' ? role : message.approve ? 'viewer' : null;
      const { [message.id]: _gone, ...errors } = bell.decideErrors;

      return { model: set({ deciding: { ...bell.deciding, [message.id]: true }, decideErrors: errors }),
        commands: [DecideRequest({ locale, id: message.id, requestId: message.requestId, role: chosen })] };
    }

    case 'Decided': {
      const { [message.id]: _done, ...deciding } = bell.deciding;

      return { model: set({ deciding, decideErrors: message.text ? { ...bell.decideErrors, [message.id]: message.text } : bell.decideErrors }) };
    }

    case 'OpenedNotification': return { model: set({ open: false }), outs: [{ _tag: 'Navigate', url: `/s/${message.space}/p/${message.pageId}`, ...(message.threadId ? { threadId: message.threadId } : {}) }] };
    default: return null;
  }
};
