import { reportOfflineStorageUnavailable } from './retainedWork';
import { writeSnapshot, recoverSnapshot } from './ydocSnapshot';
import { assertPrincipalActive, captureUserId, documentUserId } from '../expectedPrincipal';
import { assertDocumentOwner, ownerKey, requireRecordOwner, retainedOwnerId } from './ownership';
/**
 * A page's Y.Doc on disk, through y-indexeddb — one IndexedDB database per
 * page, holding the document's full Yjs state.
 *
 * What is kept, and for how long (deliberately NOT "everything, forever"):
 *  - a page created offline: from creation until it exists on the server
 *    and an open session has synced with it;
 *  - a server page: while a session is open, and after it closes ONLY if it
 *    closed with edits the server had not confirmed.
 * A copy that outlives its sync is a liability, not a cache: the day the
 * server's copy of that page gets a new CRDT history, a stale local one
 * merges into it as a second, unrelated document and the page doubles.
 * `clear()` after a confirmed sync keeps that window as small as it can be.
 *
 * Without IndexedDB, an in-tab copy preserves the history across remounts.
 * It does not survive closing the tab.
 */
import { IndexeddbPersistence, clearDocument, storeState } from 'y-indexeddb';
import * as Y from 'yjs';
import { hasIndexedDb } from './db';
import type { LocalPage } from './localPages';

export function yPersistName(pageId: string, ownerId = retainedOwnerId()): string {
  assertDocumentOwner(ownerId);
  return `sotai-y2:${ownerKey(ownerId, pageId)}`;
}

export interface YDocPersistence {
  /** Resolves once whatever was on disk has been applied to the doc. Never rejects. */
  whenLoaded: Promise<void>;
  /** Stop persisting and delete the on-disk copy — the server has everything. */
  clear(): Promise<void>;
  flush(): Promise<void>;
  /** Stop persisting, keep the on-disk copy for next time. */
  destroy(): Promise<void>;
}

interface PendingClose {
  pageId: string;
  ownerId: string;
  current: Promise<void>;
  retry: () => Promise<void>;
  snapshot: () => Uint8Array | null;
  acknowledged: () => void;
}
const pendingCloses = new Set<PendingClose>();

export async function waitForPersistenceClosures(retry = false): Promise<void> {
  while (pendingCloses.size) {
    const results = await Promise.allSettled([...pendingCloses].map(close => retry ? close.retry() : close.current));
    const failed = results.find(result => result.status === 'rejected');
    if (failed?.status === 'rejected') throw failed.reason;
  }
}

// Keep an in-tab copy when the browser cannot provide IndexedDB. A remount
// during the id swap must not discard edits that exist only in the open doc.
const memory = new Map<string, Uint8Array>();
const retainedMemory = new Map<string, Uint8Array>();
const memoryOpen = new Map<string, number>();
let retainingMemory: Promise<void> | null = null;
export const MEMORY_PERSISTENCE_ORIGIN = Symbol('memory persistence');

function hasChanges(snapshot: Uint8Array): boolean {
  const update = Y.decodeUpdate(snapshot);
  return update.structs.length > 0 || update.ds.clients.size > 0;
}

function currentMemoryPage(name: string): string | null {
  if (!name.startsWith('sotai-y2:')) return null;
  const key: unknown = JSON.parse(name.slice('sotai-y2:'.length));
  return Array.isArray(key) && key.length === 2 && key[0] === documentUserId() && typeof key[1] === 'string' ? key[1] : null;
}

export function volatileDocumentSnapshots(): Map<string, Uint8Array> {
  const snapshots = new Map<string, Uint8Array>();
  const include = (id: string, snapshot: Uint8Array) => {
    if (!hasChanges(snapshot)) return;
    const previous = snapshots.get(id);
    snapshots.set(id, previous ? Y.mergeUpdates([previous, snapshot]) : snapshot);
  };
  for (const [name, snapshot] of memory) {
    const id = currentMemoryPage(name);
    if (id !== null && retainedMemory.get(name) !== snapshot) include(id, snapshot);
  }
  for (const close of pendingCloses) {
    const snapshot = close.snapshot();
    if (snapshot && close.ownerId === documentUserId()) include(close.pageId, snapshot);
  }
  return snapshots;
}

export function memoryDocumentSnapshot(pageId: string): Uint8Array | undefined {
  return memory.get(yPersistName(pageId, retainedOwnerId()));
}

export function hasOpenMemoryDocuments(keys: ReadonlySet<string>): boolean {
  return [...keys].some(id => memoryOpen.has(yPersistName(id, retainedOwnerId())));
}

export function acknowledgeVolatileDocuments(keys: ReadonlySet<string>): void {
  for (const id of keys) { const name = yPersistName(id, retainedOwnerId()); if (!memoryOpen.has(name)) clearMemory(name); }
  for (const close of pendingCloses) if (close.ownerId === documentUserId() && keys.has(close.pageId)) close.acknowledged();
}

function clearMemory(pageId: string): void {
  memory.delete(pageId);
  retainedMemory.delete(pageId);
}

function clearMemoryIfCovered(pageId: string, doc: Y.Doc): void {
  if (memoryOpen.has(pageId)) return;
  const snapshot = memory.get(pageId);
  if (!snapshot) return;
  const combined = new Y.Doc();
  try {
    Y.applyUpdate(combined, snapshot);
    if (Y.equalSnapshots(Y.snapshot(doc), Y.snapshot(combined))) clearMemory(pageId);
  } finally { combined.destroy(); }
}

export function retainMemoryDocuments(): Promise<void> {
  if (retainingMemory) return retainingMemory;
  const attempt = (async () => {
    for (;;) {
      const pending = [...memory].filter(([id, snapshot]) => hasChanges(snapshot) && retainedMemory.get(id) !== snapshot);
      if (!pending.length) return;
      const results = await Promise.allSettled(pending.map(async ([id, snapshot]) => {
        await recoverSnapshot(id, snapshot);
        if (memory.get(id) === snapshot) retainedMemory.set(id, snapshot);
      }));
      const failed = results.find(result => result.status === 'rejected');
      if (failed?.status === 'rejected') throw failed.reason;
    }
  })();
  retainingMemory = attempt;
  void attempt.then(() => { if (retainingMemory === attempt) retainingMemory = null; },
    () => { if (retainingMemory === attempt) retainingMemory = null; });
  return attempt;
}

function persistInMemory(pageId: string, doc: Y.Doc): YDocPersistence {
  const previous = memory.get(pageId);
  if (previous) Y.applyUpdate(doc, previous, MEMORY_PERSISTENCE_ORIGIN);
  memoryOpen.set(pageId, (memoryOpen.get(pageId) ?? 0) + 1);
  const save = () => {
    const snapshot = Y.encodeStateAsUpdate(doc);
    const current = memory.get(pageId);
    memory.set(pageId, current ? Y.mergeUpdates([current, snapshot]) : snapshot);
  };
  const release = () => {
    const count = (memoryOpen.get(pageId) ?? 1) - 1;
    if (count) memoryOpen.set(pageId, count);
    else memoryOpen.delete(pageId);
    return count;
  };
  let closed = false;
  save();
  doc.on('update', save);
  return {
    whenLoaded: Promise.resolve(),
    flush: async () => { if (!closed) save(); },
    clear: async () => {
      if (closed) return;
      closed = true;
      doc.off('update', save);
      if (release() === 0) clearMemoryIfCovered(pageId, doc);
    },
    destroy: async () => {
      if (closed) return;
      closed = true;
      save();
      doc.off('update', save);
      release();
    },
  };
}

/** How many times one session reopens its database after losing the connection, before it gives up on local storage. */
export const MAX_REOPENS = 5;

interface StoreUpdateInternals {
  _storeUpdate: (update: Uint8Array, origin: unknown) => void;
}

interface ReplacedClose {
  instance: IndexeddbPersistence;
  current: Promise<void>;
  failed: boolean;
}

function startReplacedClose(close: ReplacedClose): void {
  close.failed = false;
  const attempt = close.instance.destroy().catch(error => { if (close.instance.db) throw error; });
  close.current = attempt;
  void attempt.catch(() => { close.failed = true; });
}

export function persistYDoc(pageId: string, doc: Y.Doc, ownerId = retainedOwnerId()): YDocPersistence {
  const name = yPersistName(pageId, ownerId);
  if (!hasIndexedDb()) { reportOfflineStorageUnavailable(); return persistInMemory(name, doc); }
  let persistence: IndexeddbPersistence;
  let done = false;
  let reopens = 0;
  let closing: Promise<void> | null = null;
  let closed = false;
  let recover = false;
  let originalClosed = false;
  let closeMode: 'clear' | 'destroy' | null = null;
  let snapshot: Uint8Array | null = null;
  let accepted = false;
  const replaced: ReplacedClose[] = [];
  let finishLoading = () => {};
  const whenLoaded = new Promise<void>(resolve => { finishLoading = resolve; });

  const watchLoading = (instance: IndexeddbPersistence): void => {
    void instance.whenSynced.then(() => {
      if (instance === persistence) finishLoading();
    }, (error) => {
      if (instance !== persistence) return;
      reportOfflineStorageUnavailable();
      // eslint-disable-next-line no-console
      console.warn(`[offline] could not read the local copy of page ${pageId}:`, error);
      finishLoading();
    });
    void instance._db?.catch((error) => {
      if (instance !== persistence) return;
      reportOfflineStorageUnavailable();
      // eslint-disable-next-line no-console
      console.warn(`[offline] could not open the local copy of page ${pageId}:`, error);
      finishLoading();
    });
  };

  const closeReplaced = async (retry = false): Promise<void> => {
    if (retry) for (const close of replaced) if (close.failed) startReplacedClose(close);
    const results = await Promise.allSettled(replaced.map(close => close.current));
    const failed = results.find(result => result.status === 'rejected');
    if (failed?.status === 'rejected') throw failed.reason;
  };

  const settleWrites = async (keep: boolean): Promise<void> => {
    await whenLoaded;
    await closeReplaced();
    const db = persistence.db;
    if (!db) throw new Error('offline database is unavailable');
    if (keep) {
      snapshot = Y.encodeStateAsUpdate(doc);
      return writeSnapshot(db, snapshot);
    }
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('updates', 'readwrite');
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('offline transaction failed'));
      transaction.onabort = () => reject(transaction.error ?? new Error('offline transaction aborted'));
    });
  };

  const stopWrites = (): void => {
    doc.off('update', persistence._storeUpdate);
    doc.off('destroy', persistence.destroy);
    if (persistence._storeTimeoutId) clearTimeout(persistence._storeTimeoutId);
    persistence._storeTimeoutId = null;
  };

  /**
   * y-indexeddb writes every update from inside the doc's own 'update' event,
   * and throws there when its connection is gone: another tab deleting this
   * page's database (its session closed after syncing — collabOffline.ts)
   * makes lib0 close every other connection to it, and Safari drops idle
   * connections on its own. An exception in that event escapes the
   * transaction that caused it — the editor's sync binding among them — and
   * was how typed text stopped reaching the document at all (06.10.2026,
   * editor/collab-sync.ts). So the write is guarded, and a lost connection is
   * replaced: a fresh IndexeddbPersistence stores the doc's whole current
   * state as soon as it opens, the update that failed included.
   */
  const guard = (instance: IndexeddbPersistence): void => {
    const internals = instance as unknown as StoreUpdateInternals;
    const store = internals._storeUpdate;
    doc.off('update', store);
    const safeStore = (update: Uint8Array, origin: unknown) => {
      if (done) return;
      try {
        store(update, origin);
      } catch (error) {
        replace(instance, error);
      }
    };
    // y-indexeddb's destroy() unregisters whatever this property holds.
    internals._storeUpdate = safeStore;
    doc.on('update', safeStore);
  };

  const open = (): IndexeddbPersistence => {
    const instance = new IndexeddbPersistence(name, doc);
    guard(instance);
    return instance;
  };

  const replace = (broken: IndexeddbPersistence, error: unknown): void => {
    if (broken !== persistence || done) return;
    reportOfflineStorageUnavailable();
    // eslint-disable-next-line no-console
    console.warn(`[offline] lost the local copy's connection for page ${pageId}; reopening:`, error);
    const closing: ReplacedClose = { instance: broken, current: Promise.resolve(), failed: false };
    replaced.push(closing);
    startReplacedClose(closing);
    if (reopens >= MAX_REOPENS) {
      done = true;
      // Editing goes on (the server copy is unaffected), but nothing more is
      // kept in this browser for this page while the session lasts.
      // eslint-disable-next-line no-console
      console.error(`[offline] gave up keeping a local copy of page ${pageId} after ${MAX_REOPENS} reopen attempts; edits now rely on the server alone`);
      finishLoading();
      return;
    }
    reopens += 1;
    try {
      persistence = open();
      watchLoading(persistence);
    } catch (reopenError) {
      done = true;
      // eslint-disable-next-line no-console
      console.warn(`[offline] could not reopen local storage for page ${pageId}:`, reopenError);
      finishLoading();
    }
  };

  try {
    persistence = open();
    watchLoading(persistence);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn(`[offline] could not open local storage for page ${pageId}:`, error);
    reportOfflineStorageUnavailable();
    return persistInMemory(name, doc);
  }
  const closeOriginal = async (): Promise<void> => {
    if (originalClosed) return;
    try { await persistence.destroy(); }
    catch (error) { if (persistence.db) throw error; }
    originalClosed = true;
  };

  const pendingClose: PendingClose = {
    pageId, ownerId,
    current: Promise.resolve(),
    retry: () => close(closeMode ?? 'destroy'),
    snapshot: () => !accepted && closeMode === 'destroy' ? snapshot : null,
    acknowledged: () => { if (closeMode === 'destroy') accepted = true; },
  };
  const close = (mode: 'clear' | 'destroy'): Promise<void> => {
    if (closed) return Promise.resolve();
    if (closing) return closing;
    if (closeMode && closeMode !== mode) return Promise.reject(new Error('offline close mode changed'));
    closeMode = mode;
    done = true;
    stopWrites();
    const attempt = (async () => {
      if (recover) {
        await closeReplaced(true);
        await closeOriginal();
        if (mode === 'destroy') {
          if (!accepted) await recoverSnapshot(name, snapshot ?? Y.encodeStateAsUpdate(doc));
        } else await clearDocument(name);
      } else {
        try {
          await settleWrites(mode === 'destroy');
          await closeOriginal();
          if (mode === 'clear') await clearDocument(name);
        } catch (error) {
          if (mode === 'destroy' && !snapshot) snapshot = Y.encodeStateAsUpdate(doc);
          await closeOriginal().catch(() => undefined);
          recover = true;
          throw error;
        }
      }
      if (mode === 'clear') clearMemoryIfCovered(name, doc);
      closed = true;
    })();
    closing = attempt;
    pendingClose.current = attempt;
    pendingCloses.add(pendingClose);
    void attempt.then(() => pendingCloses.delete(pendingClose), () => { if (closing === attempt) closing = null; });
    return attempt;
  };

  return {
    whenLoaded,
    flush: async () => { if (!done) await storeState(persistence, true); },
    clear: () => close('clear'),
    destroy: () => close('destroy'),
  };
}

/**
 * The on-disk Yjs state of a page nobody has open, as one merged update —
 * what the sync engine sends as `ydocState`. `null` when there is nothing
 * stored (or nowhere to store it).
 */
export async function readPersistedState(pageId: string, ownerId = retainedOwnerId()): Promise<Uint8Array | null> {
  assertDocumentOwner(ownerId);
  const doc = new Y.Doc();
  const persistence = persistYDoc(pageId, doc, ownerId);
  try {
    await persistence.whenLoaded;
    const state = Y.encodeStateAsUpdate(doc);
    // An empty document still encodes to a couple of bytes; "nothing stored"
    // is a doc with no structs and no deletions at all.
    const empty = Y.encodeStateVector(doc).length <= 1 && doc.share.size === 0;
    return empty ? null : state;
  } finally {
    try { await persistence.destroy(); }
    finally { doc.destroy(); }
  }
}

export async function copyPersistedState(from: string, to: string, ownerId = captureUserId()): Promise<void> {
  assertPrincipalActive();
  assertDocumentOwner(ownerId);
  if (from === to) return;
  const bytes = await readPersistedState(from, ownerId);
  assertPrincipalActive();
  if (!bytes) return;
  const doc = new Y.Doc();
  const persistence = persistYDoc(to, doc, ownerId);
  try { await persistence.whenLoaded; Y.applyUpdate(doc, bytes); await persistence.flush(); }
  finally {
    try { await persistence.destroy(); }
    finally { doc.destroy(); }
  }
}

export async function clearPersistedState(pageId: string, ownerId = retainedOwnerId()): Promise<void> {
  const name = yPersistName(pageId, ownerId);
  clearMemory(name);
  if (!hasIndexedDb()) return;
  try {
    await clearDocument(name);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn(`[offline] could not delete the local copy of page ${pageId}:`, error);
  }
}

/** The very first state of a page made offline: a document opens with its title as the H1, a board opens blank. */
export function initialLocalState(page: Pick<LocalPage, 'kind' | 'title'>): Uint8Array {
  const doc = new Y.Doc();
  if (page.kind === 'doc') doc.getText('content').insert(0, `# ${page.title}\n\n`);
  const state = Y.encodeStateAsUpdate(doc);
  doc.destroy();
  return state;
}

/**
 * Writes `initialLocalState` to disk at CREATION time, so the page's CRDT
 * history starts exactly once — every session that opens it afterwards
 * loads this and continues it, never seeds a second one of its own.
 */
export async function seedLocalPage(page: Pick<LocalPage, 'id' | 'kind' | 'title' | 'ownerId'>): Promise<void> {
  const ownerId = requireRecordOwner(page);
  const doc = new Y.Doc();
  const persistence = persistYDoc(page.id, doc, ownerId);
  try {
    await persistence.whenLoaded;
    assertPrincipalActive();
    if (page.kind === 'doc' && doc.getText('content').length === 0) {
      Y.applyUpdate(doc, initialLocalState(page));
      // y-indexeddb writes on the doc's own 'update' event, asynchronously;
      // one turn of the event loop is what lets that write start before the
      // persistence is torn down below.
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  } finally {
    try { await persistence.destroy(); }
    finally { doc.destroy(); }
  }
}

/** Base64 for `CreatePageBody.ydocState` — chunked, because `String.fromCharCode(...bytes)` overflows the stack on a large board. */
export function encodeYState(bytes: Uint8Array): string {
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}
