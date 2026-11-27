import { COLLAB_READ_ONLY } from '@shared/collabControl.pure';
import { captureUserId, documentUserId, subscribePrincipal } from '../expectedPrincipal';
import { ownerKey, ownedByDocument, assertDocumentOwner, type OfflineOwner } from './ownership';
import { reportRetainedRecords } from './retainedWork';
/**
 * Server pages that hold edits the server has not seen: typed while the
 * socket was down, kept in the page's y-indexeddb database.
 *
 * An OPEN page needs no bookkeeping — its own session syncs the moment the
 * socket is back. This list is for the other case: the tab was closed (or
 * the page navigated away from) while still offline. Nobody may ever open
 * that page again, so the sync engine walks this list when the network
 * returns and flushes each one through a headless session.
 *
 * Marked by a session on its first local edit made while disconnected,
 * cleared by whoever confirms the sync (the session itself, or the engine).
 */
import { acknowledgeOfflineStoreDeletes, openStore, type KeyValueStore } from './db';

export type DirtyKind = 'doc' | 'board';

export interface DirtyDoc extends OfflineOwner {
  pageId: string;
  kind: DirtyKind;
  space: string;
  since: string;
  refusal?: typeof COLLAB_READ_ONLY;
}

let store: KeyValueStore<DirtyDoc> = openStore<DirtyDoc>('dirty', (doc) => ownerKey(doc.ownerId, doc.pageId));

const docs = new Map<string, DirtyDoc>();

const listeners = new Set<() => void>();

let snapshot: readonly DirtyDoc[] = [];

let ready: Promise<void> | null = null;

interface PendingWrite {
  current: Promise<void>;
  retry: () => Promise<void>;
}

const pendingWrites = new Set<PendingWrite>();

function trackWrite(write: () => Promise<void>): Promise<void> {
  let pending: Promise<void> | null = null;
  const tracked: PendingWrite = { current: Promise.resolve(), retry: () => start() };

  const start = (): Promise<void> => {
    if (pending) return pending;
    const attempt = Promise.resolve().then(write);
    pending = attempt;
    tracked.current = attempt;
    pendingWrites.add(tracked);
    void attempt.then(() => pendingWrites.delete(tracked), () => { pending = null; });

    return attempt;
  };

  return start();
}

export async function waitForDirtyDocWrites(retry = false): Promise<void> {
  await dirtyDocsReady();

  while (pendingWrites.size) {
    const results = await Promise.allSettled([...pendingWrites].map(write => retry ? write.retry() : write.current));
    const failed = results.find(result => result.status === 'rejected');

    if (failed?.status === 'rejected') throw failed.reason;
  }
}

function publish(): void {
  const all = [...docs.values()];
  snapshot = all.filter(ownedByDocument);
  reportRetainedRecords('dirty', all);

  for (const listener of [...listeners]) listener();
}

subscribePrincipal(publish);

export function dirtyDocsReady(): Promise<void> {
  ready ??= store
    .getAll()
    .then((stored) => {
      for (const doc of stored) {
        const key = ownerKey(doc.ownerId, doc.pageId);

        if (!docs.has(key)) docs.set(key, doc);
      }

      publish();
    })
    .catch((error) => {
      // eslint-disable-next-line no-console
      console.warn('[offline] could not read the unsynced-pages list:', error);
    });

  return ready;
}

export function isDocDirty(pageId: string, ownerId = documentUserId()): boolean {
  return ownerId !== undefined && docs.has(ownerKey(ownerId, pageId));
}

export function listDirtyDocs(): readonly DirtyDoc[] {
  return snapshot;
}

export function discardVolatileDirtyDocs(keys: ReadonlySet<string>): void {
  const previous = store.discardVolatile?.(keys);

  if (!previous?.size) return;

  for (const [id, doc] of previous) {
    if (doc) docs.set(id, doc);
    else docs.delete(id);
  }

  publish();
}

/** Idempotent and cheap: a session calls this on every local update made while disconnected. */
export function markDocDirty(pageId: string, kind: DirtyKind, space: string, ownerId = captureUserId()): Promise<void> {
  assertDocumentOwner(ownerId);
  const key = ownerKey(ownerId, pageId);

  if (docs.has(key)) return Promise.resolve();
  const doc: DirtyDoc = { ownerId, pageId, kind, space, since: new Date().toISOString() };
  docs.set(key, doc);
  publish();

  return trackWrite(() => docs.get(key) === doc ? store.put(doc) : Promise.resolve());
}

export function markDocRefused(pageId: string, kind: DirtyKind, space: string, ownerId = captureUserId()): Promise<void> {
  const marked = markDocDirty(pageId, kind, space, ownerId);
  const key = ownerKey(ownerId, pageId);
  const previous = docs.get(key);

  if (!previous || previous.refusal === COLLAB_READ_ONLY) return marked;
  const doc: DirtyDoc = { ...previous, refusal: COLLAB_READ_ONLY };
  docs.set(key, doc);
  publish();

  return trackWrite(async () => {
    await marked;

    if (docs.get(key) === doc) await store.put(doc);
  });
}

export function markDocClean(pageId: string, ownerId = captureUserId()): Promise<void> {
  assertDocumentOwner(ownerId);
  const key = ownerKey(ownerId, pageId);

  if (!docs.delete(key)) return Promise.resolve();
  publish();

  return trackWrite(async () => {
    if (docs.has(key)) return;
    await store.delete(key);

    if (!docs.has(key)) acknowledgeOfflineStoreDeletes('dirty', new Set([key]));
  });
}

export async function swapDirtyDocId(from: string, to: string, ownerId = captureUserId()): Promise<void> {
  assertDocumentOwner(ownerId);
  await dirtyDocsReady();
  const fromKey = ownerKey(ownerId, from);
  const toKey = ownerKey(ownerId, to);
  const previous = docs.get(fromKey);

  if (!previous) return;
  const next = { ...previous, pageId: to };
  await store.put(next);
  await store.delete(fromKey);
  docs.delete(fromKey);
  docs.set(toKey, next);
  publish();
}

export function subscribeDirtyDocs(listener: () => void): () => void {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

/** Tests only. */
export function resetDirtyDocsForTests(next?: KeyValueStore<DirtyDoc>): void {
  store = next ?? openStore<DirtyDoc>('dirty', (doc) => ownerKey(doc.ownerId, doc.pageId));
  docs.clear();
  pendingWrites.clear();
  ready = null;
  publish();
}
