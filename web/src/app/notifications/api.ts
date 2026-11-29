import type { AccessRequestSummary, DecideAccessRequestBody, NotificationListResponse } from '@shared/contracts';
import { request } from '../api-request';

/** GET /api/notifications?cursor= — the rows after the ones already read; `nextCursor` is null at the end of the feed. */
export const notificationsApi = {
  list: (signal?: AbortSignal) => request<NotificationListResponse>('/api/notifications', { signal }),
  markRead: (ids?: string[]) => request<{ unread: number }>('/api/notifications/read', {
    method: 'POST', body: JSON.stringify(ids && ids.length > 0 ? { ids } : {}),
  }),
  listAfter: (cursor: string) => request<NotificationListResponse>(`/api/notifications?cursor=${encodeURIComponent(cursor)}`),
  createAccessRequest: (space: string) =>
    request<{ request: AccessRequestSummary }>('/api/access-requests', { method: 'POST', body: JSON.stringify({ space }) }),
  decideAccessRequest: (id: string, body: DecideAccessRequestBody) =>
    request<{ request: AccessRequestSummary }>(`/api/access-requests/${encodeURIComponent(id)}/decision`, {
      method: 'POST', body: JSON.stringify(body),
    }),
};
