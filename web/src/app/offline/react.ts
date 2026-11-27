import { useSyncExternalStore } from 'react';
import { listDirtyDocs, subscribeDirtyDocs, type DirtyDoc } from './dirtyDocs';
import { isLocalPageId, listLocalPages, subscribeLocalPages, type LocalPage } from './localPages';

export function useLocalPages(): readonly LocalPage[] {
  return useSyncExternalStore(subscribeLocalPages, listLocalPages, listLocalPages);
}

export function useIsLocalPage(id: string | undefined): boolean {
  return useSyncExternalStore(subscribeLocalPages, () => isLocalPageId(id), () => false);
}

export function useDirtyDocs(): readonly DirtyDoc[] {
  return useSyncExternalStore(subscribeDirtyDocs, listDirtyDocs, listDirtyDocs);
}
