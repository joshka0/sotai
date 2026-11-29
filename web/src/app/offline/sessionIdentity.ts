import { useRef } from 'react';
import { isAssignedPageId } from './events';

/** A server ID names the same editing session; navigation starts another. */
export function usePageSessionKey(pageId: string): string {
  const identity = useRef({ pageId, key: pageId });

  if (identity.current.pageId !== pageId) {
    const key = isAssignedPageId(identity.current.pageId, pageId) ? identity.current.key : pageId;
    identity.current = { pageId, key };
  }

  return identity.current.key;
}
