import { captureSession, isCurrentSession } from './fk/session/unauthorized';
import { request } from './api-request';

export const PAGE_CHANGES_EVENT = 'sotai:page-changes';

export async function requestPageChange<T>(input: string, init: RequestInit): Promise<T> {
  const stamp = captureSession();
  const value = await request<T>(input, init);

  if (!init.signal?.aborted && isCurrentSession(stamp) && typeof window !== 'undefined') {
    window.dispatchEvent(new Event(PAGE_CHANGES_EVENT));
  }

  return value;
}
