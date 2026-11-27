import type { PageTimerActionBody, PageTimerResponse } from '@shared/contracts';
import { request } from '../api-request';

function pageTimerUrl(target: { pageId?: string; space: string }): string {
  return target.pageId ? `/api/pages/${encodeURIComponent(target.pageId)}/timer` : `/api/spaces/${encodeURIComponent(target.space)}/timer`;
}

export const pageTimerApi = {
  /** The shared page timer (server/pageTimerRoutes.ts): a page's own, or — without a page id (a folder listing) — the space's. */
  getPageTimer: (target: { pageId?: string; space: string }) => request<PageTimerResponse>(pageTimerUrl(target)),
  postPageTimer: (target: { pageId?: string; space: string }, body: PageTimerActionBody) =>
    request<PageTimerResponse>(pageTimerUrl(target), { method: 'POST', body: JSON.stringify(body) }),
};
