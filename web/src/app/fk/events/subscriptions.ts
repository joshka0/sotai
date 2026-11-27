import { QueryObserver, type QueryClient } from '@tanstack/react-query';
import { Effect, Queue, Schema, Stream } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import { notificationsApi } from '../../notifications/api';
import { subscribeNotifications } from '../../notifications/socket';
import { NOTIFICATIONS_QUERY_KEY } from '../../notifications/useNotifications';
import { signalUnauthorized, type SessionStamp } from '../session/unauthorized';
import { EventFrame } from './frame';
import { EventsLifetime } from './lifetime';

export const EventMessage = defineMessageUnion({
  Frame: { generation: Schema.Number, frame: EventFrame },
  Reopened: { generation: Schema.Number },
  Applied: {},
});

export type EventMessage = typeof EventMessage.Type;

export function eventsStream(lifetime: EventsLifetime, stamp: SessionStamp, client: QueryClient): Stream.Stream<EventMessage> {
  return Stream.callback<EventMessage>(queue => Effect.acquireRelease(
    Effect.sync(() => {
      const connection = lifetime.open(stamp.generation);

      if (!connection) return null;
      let unsubscribe = () => {};

      try {
        const observer = new QueryObserver(client, {
          queryKey: NOTIFICATIONS_QUERY_KEY,
          queryFn: ({ signal }) => notificationsApi.list(signal),
          refetchOnWindowFocus: true,
        });

        unsubscribe = observer.subscribe(() => {});

        const closed = subscribeNotifications({
          signal: connection.signal,
          onEvent: frame => { Queue.offerUnsafe(queue, EventMessage.Frame({ generation: stamp.generation, frame })); },
          onReopen: () => { Queue.offerUnsafe(queue, EventMessage.Reopened({ generation: stamp.generation })); },
          onUnauthorized: () => signalUnauthorized(stamp),
        });

        return { connection, closed, unsubscribe };
      } catch (error) {
        unsubscribe();
        connection.release();
        throw error;
      }
    }),
    resource => Effect.promise(async () => {
      if (!resource) return;
      resource.unsubscribe();
      resource.connection.cancel();
      await resource.closed;
      resource.connection.release();
    }),
  ));
}
