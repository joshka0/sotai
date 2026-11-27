import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { notificationsApi } from '../../notifications/api';
import { NOTIFICATIONS_QUERY_KEY, markAllReadInCache } from '../../notifications/useNotifications';
import { errorMessage } from '../../sidebar/page/createCommands';
import { QueryStore } from '../../sidebar/page/store';
import { Message } from './message';
import { Notification } from './schemas';
import { attempt } from '../../fk/attempt';

const Where = { locale: Schema.String };

/** Opening the panel reads the list again. The result says whether the read worked. */
export const RefetchNotifications = Command.define('HeaderRefetchNotifications', {
  args: { opening: Schema.Number },
  messages: [Message.NotificationsRefreshed],
  execute: ({ opening }) => Effect.flatMap(QueryStore, store => attempt(() => store.client().refetchQueries({ queryKey: [...NOTIFICATIONS_QUERY_KEY] }))).pipe(
    Effect.flatMap(() => Effect.flatMap(QueryStore, store => Effect.sync(() => store.client().getQueryState([...NOTIFICATIONS_QUERY_KEY])?.status === 'success'))),
    Effect.catch(() => Effect.succeed(false)),
    Effect.map(ok => Message.NotificationsRefreshed({ opening, ok })),
  ),
});

/** Marks every item read: the badge goes at once, in the shared cache. A failure changes nothing. */
export const MarkAllRead = Command.define('HeaderMarkAllRead', {
  messages: [Message.MarkedRead],
  execute: Effect.flatMap(QueryStore, store => attempt(() => notificationsApi.markRead()).pipe(
    Effect.tap(() => Effect.sync(() => markAllReadInCache(store.client(), new Date().toISOString()))),
    Effect.catch(() => Effect.void),
    Effect.as(Message.MarkedRead()),
  )),
});

export const LoadMoreNotifications = Command.define('HeaderLoadMoreNotifications', {
  args: { ...Where, cursor: Schema.String, generation: Schema.Number },
  messages: [Message.LoadedMore, Message.LoadMoreFailed],
  execute: ({ locale, cursor, generation }) => attempt(() => notificationsApi.listAfter(cursor)).pipe(
    Effect.map(page => Message.LoadedMore({ generation, items: page.items.filter(Schema.is(Notification)), cursor: page.nextCursor })),
    Effect.catch(error => Effect.succeed(Message.LoadMoreFailed({ generation, text: errorMessage(locale, error, 'notifications.moreFailed') }))),
  ),
});

export const DecideRequest = Command.define('HeaderDecideRequest', {
  args: { ...Where, id: Schema.String, requestId: Schema.String, role: Schema.NullOr(Schema.Literals(['admin', 'editor', 'viewer'])) },
  messages: [Message.Decided],
  execute: ({ locale, id, requestId, role }) => Effect.flatMap(QueryStore, store => attempt(() =>
    notificationsApi.decideAccessRequest(requestId, role ? { decision: 'approve', role } : { decision: 'deny' })).pipe(
    Effect.andThen(() => Effect.promise(() => store.client().invalidateQueries({ queryKey: [...NOTIFICATIONS_QUERY_KEY] }))),
    Effect.as(Message.Decided({ id, text: null })),
    Effect.catch(error => Effect.succeed(Message.Decided({ id, text: errorMessage(locale, error, 'notifications.decideFailed') }))),
  )),
});

