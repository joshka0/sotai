import type { CommentBodyInput, CommentThread, CommentThreadsResponse, CreateCommentThreadBody } from '@shared/contracts';
import { request } from '../api-request';

const threadsUrl = (pageId: string) => `/api/pages/${encodeURIComponent(pageId)}/comment-threads`;

const threadUrl = (pageId: string, threadId: string) => `${threadsUrl(pageId)}/${encodeURIComponent(threadId)}`;

/** The routes of page comment threads (ADR 0017); the contract is in shared/pageComments.ts. */
export const commentsApi = {
  /** GET — the page's live threads. */
  listThreads: (pageId: string) => request<CommentThreadsResponse>(threadsUrl(pageId)),

  /** POST — a new thread on a text range, with its first comment. */
  createThread: (pageId: string, body: CreateCommentThreadBody) =>
    request<{ thread: CommentThread }>(threadsUrl(pageId), { method: 'POST', body: JSON.stringify(body) }),

  /** PATCH — resolve or reopen. */
  setResolved: (pageId: string, threadId: string, resolved: boolean) =>
    request<{ thread: CommentThread }>(threadUrl(pageId, threadId), { method: 'PATCH', body: JSON.stringify({ resolved }) }),

  /** POST …/comments — a reply; 409 when the thread is resolved. */
  reply: (pageId: string, threadId: string, body: CommentBodyInput) =>
    request<{ thread: CommentThread }>(`${threadUrl(pageId, threadId)}/comments`, { method: 'POST', body: JSON.stringify(body) }),

  /** PATCH …/comments/:commentId — edit one's own comment. */
  edit: (pageId: string, threadId: string, commentId: string, body: CommentBodyInput) =>
    request<{ thread: CommentThread }>(`${threadUrl(pageId, threadId)}/comments/${encodeURIComponent(commentId)}`, { method: 'PATCH', body: JSON.stringify(body) }),

  /** DELETE …/comments/:commentId — `thread` is null when the first comment went and took the thread with it. */
  remove: (pageId: string, threadId: string, commentId: string) =>
    request<{ thread: CommentThread | null }>(`${threadUrl(pageId, threadId)}/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' }),
};
