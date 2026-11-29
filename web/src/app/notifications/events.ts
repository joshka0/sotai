import type { QueryClient } from '@tanstack/react-query';
import type { NotificationSocketEvent } from '@shared/contracts';
import { ALL_COMMENTS_KEY } from '../comments/commentsKey';
import { applyPagePropertiesFrame, refreshAllPageProperties } from '../properties/propertiesLive';
import { requestAllTreeRefresh, requestTreeRefresh } from '../sidebar/treeLive';
import { applyTimerFrame, refreshAllTimers } from '../timer/pageTimerCache';
import { addNotificationToCache, NOTIFICATIONS_QUERY_KEY } from './useNotifications';

export function eventsReopened(client: QueryClient): void {
  void client.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
  requestAllTreeRefresh(client);
  refreshAllTimers(client);
  refreshAllPageProperties(client);
  void client.invalidateQueries({ queryKey: ALL_COMMENTS_KEY });
}

export function applyEvent(client: QueryClient, event: Exclude<NotificationSocketEvent, { type: 'ping' }>): void {
  switch (event.type) {
    case 'notification':
      addNotificationToCache(client, event.item);

      return;
    case 'tree':
      if (typeof event.space === 'string' && event.space) requestTreeRefresh(client, event.space);

      return;
    case 'timer':
      applyTimerFrame(client, event);

      return;
    case 'page-properties':
      applyPagePropertiesFrame(client, event);

      return;
    case 'refresh':
      void client.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
      void client.invalidateQueries({ queryKey: ALL_COMMENTS_KEY });
  }
}
