import { useSyncExternalStore } from 'react';
import { subscribeDirtyDocs } from './dirtyDocs';
import { subscribeLocalPages } from './localPages';
import { getSyncStatus, pendingCount, subscribeSyncStatus, type SyncStatus } from './syncEngine';

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(subscribeSyncStatus, getSyncStatus, getSyncStatus);
}

export function usePendingCount(): number {
  return useSyncExternalStore(
    (listener) => {
      const offPages = subscribeLocalPages(listener);
      const offDirty = subscribeDirtyDocs(listener);

      return () => { offPages(); offDirty(); };
    },
    pendingCount,
    () => 0,
  );
}
