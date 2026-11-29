import { useSyncExternalStore } from 'react';
import { isOwnerId, ownedByDocument, type OfflineOwner } from './ownership';

const listeners = new Set<() => void>();

const counts = { pages: { foreign: 0, unowned: 0 }, dirty: { foreign: 0, unowned: 0 } };

let snapshot = { foreign: 0, unowned: 0, legacy: 0, unavailable: false };

function publish(patch: Partial<typeof snapshot>): void {
  const next = { ...snapshot, ...patch };

  if (next.foreign === snapshot.foreign && next.unowned === snapshot.unowned
    && next.legacy === snapshot.legacy && next.unavailable === snapshot.unavailable) return;
  snapshot = next;

  for (const listener of listeners) listener();
}

export function reportRetainedRecords(store: keyof typeof counts, records: readonly OfflineOwner[]): void {
  counts[store] = {
    foreign: records.filter(record => isOwnerId(record.ownerId) && !ownedByDocument(record)).length,
    unowned: records.filter(record => !isOwnerId(record.ownerId)).length,
  };
  publish({ foreign: counts.pages.foreign + counts.dirty.foreign, unowned: counts.pages.unowned + counts.dirty.unowned });
}

export function reportOfflineStorageUnavailable(): void { publish({ unavailable: true }); }

/** Read names only. Legacy editor databases are never opened or deleted. */
export async function inspectLegacyEditorStorage(): Promise<void> {
  if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') {
    reportOfflineStorageUnavailable();

    return;
  }

  try {
    const databases = await indexedDB.databases();
    publish({ legacy: databases.filter(db => db.name?.startsWith('folio-y-')).length });
  } catch {
    reportOfflineStorageUnavailable();
  }
}

export function useRetainedOfflineWork(): typeof snapshot {
  return useSyncExternalStore(listener => {
    listeners.add(listener);

    return () => { listeners.delete(listener); };
  }, () => snapshot, () => snapshot);
}

export function retainedOfflineWork(): typeof snapshot { return snapshot; }

export function subscribeRetainedOfflineWork(listener: () => void): () => void {
  listeners.add(listener);

  return () => { listeners.delete(listener); };
}
