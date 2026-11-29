import i18next from 'i18next';
import { documentUserId } from '../expectedPrincipal';
import { fetchWithPrincipal } from '../principalFetch';
import { principalDeclaration, EXPECTED_PRINCIPAL_HEADER } from '@shared/expectedPrincipal';
import { ownerKey } from './ownership';
import { Schema } from 'effect';
import * as Y from 'yjs';
import { pageMetaSchema } from '@shared/contracts';
import { visitorHeaders } from '../../analytics';
import { ApiError, api } from '../api';
import { request } from '../api-request';
import { SessionState } from '../fk/api/session';
import { waitForOfflineSessionClosures } from '../collabOffline';
import { NavigationRequest } from '../fk/root/location';
import { requestNavigation } from '../fk/root/navigation';
import { acknowledgeOfflineStoreWrites, hasIndexedDb, volatileOfflineStoreKeys } from './db';
import { dirtyDocsReady, discardVolatileDirtyDocs, listDirtyDocs, markDocClean, markDocRefused, waitForDirtyDocWrites } from './dirtyDocs';
import { childDirOfPath, discardVolatileLocalPages, getLocalPage, listLocalPages, localPagesReady, removeLocalPage, updateLocalPage } from './localPages';
import { syncRetiringDocument } from './syncEngine';
import { acknowledgeVolatileDocuments, encodeYState, initialLocalState, memoryDocumentSnapshot, volatileDocumentSnapshots, waitForPersistenceClosures, yPersistName } from './ydocPersistence';
import { discardRetiringWork, volatileRetiringWorkPages } from './retirementWork';

const uncertain = new Set<string>();

export function hasUncertainRecovery(): boolean { return uncertain.size > 0; }
export function forgetUncertainRecoveries(): void { uncertain.clear(); }

export function volatileStoredPageIds(): Set<string> {
  const stored = volatileOfflineStoreKeys().flatMap(key => {
    let tuple: unknown;
    try { tuple = JSON.parse(key); } catch { return []; }
    return Array.isArray(tuple) && tuple.length === 2 && tuple[0] === documentUserId() && typeof tuple[1] === 'string' ? [tuple[1]] : [];
  });
  return new Set([...stored, ...volatileDocumentSnapshots().keys()]);
}

export function volatilePageIds(): Set<string> {
  return new Set([...volatileStoredPageIds(), ...volatileRetiringWorkPages()]);
}

export function discardVolatileRetiringWork(keys: ReadonlySet<string>): Promise<void> | null {
  if (!discardRetiringWork(keys)) return null;
  return (async () => {
    await waitForOfflineSessionClosures(true);
    await waitForDirtyDocWrites(true);
    await waitForPersistenceClosures(true);
  })();
}

export function discardVolatilePages(keys: ReadonlySet<string>): void {
  const owned = new Set([...keys].map(id => ownerKey(documentUserId(), id)));
  discardVolatileLocalPages(owned);
  discardVolatileDirtyDocs(owned);
  acknowledgeVolatileDocuments(keys);
}

async function requirePrincipal(principal: string, signal: AbortSignal): Promise<void> {
  const response = await request<unknown>('/api/auth/state', { headers: visitorHeaders(), signal }, { session: false, retry: false });
  const state = Schema.decodeUnknownSync(SessionState)(response);
  if (state.user?.id !== principal) throw new Error('The session identity changed');
}

export function readRecoveryState(pageId: string, signal: AbortSignal): Promise<Uint8Array | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    let settled = false;
    let db: IDBDatabase | null = null;
    let transaction: IDBTransaction | null = null;
    const finish = (error?: unknown, snapshot: Uint8Array | null = null) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', abort);
      db?.close();
      if (error !== undefined) reject(error);
      else resolve(snapshot);
    };
    const abort = () => {
      try { transaction?.abort(); } catch { /* The transaction already finished. */ }
      finish(signal.reason ?? new Error('Offline recovery stopped'));
    };
    if (signal.aborted) { abort(); return; }
    signal.addEventListener('abort', abort, { once: true });
    let request: IDBOpenDBRequest;
    try { request = indexedDB.open(yPersistName(pageId)); }
    catch (error) { finish(error); return; }
    request.onupgradeneeded = () => { request.transaction?.abort(); };
    request.onblocked = () => finish(new Error('Offline recovery database is blocked'));
    request.onerror = () => finish(request.error ?? new Error('Offline recovery database failed'));
    request.onsuccess = () => {
      const opened = request.result;
      if (settled) { opened.close(); return; }
      db = opened;
      if (!opened.objectStoreNames.contains('updates')) { finish(); return; }
      try {
        transaction = opened.transaction('updates', 'readonly');
        const read = transaction.objectStore('updates').getAll();
        transaction.oncomplete = () => {
          const updates: unknown = read.result;
          if (!Array.isArray(updates) || updates.some(update => !(update instanceof Uint8Array))) {
            finish(new Error('Offline recovery data is invalid'));
            return;
          }
          try { finish(undefined, updates.length ? Y.mergeUpdates(updates) : null); }
          catch (error) { finish(error); }
        };
        transaction.onerror = () => finish(transaction?.error ?? new Error('Offline recovery read failed'));
        transaction.onabort = () => finish(transaction?.error ?? new Error('Offline recovery read stopped'));
      } catch (error) { finish(error); }
    };
  });
}

export async function syncVolatilePages(principal: string, keys: ReadonlySet<string>): Promise<void> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  const signal = controller.signal;
  try {
    await Promise.all([localPagesReady(), dirtyDocsReady()]);
    const snapshots = volatileDocumentSnapshots();
    const completed = new Set<string>();
    const visiting = new Set<string>();
    const syncPage = async (id: string): Promise<void> => {
      if (completed.has(id)) return;
      if (visiting.has(id)) throw new Error('The local page has a cyclic parent');
      visiting.add(id);
      try {
        const page = getLocalPage(id);
        if (page?.parentId && getLocalPage(page.parentId)) await syncPage(page.parentId);
        signal.throwIfAborted();
        const current = getLocalPage(id);
        const snapshot = snapshots.get(id) ?? memoryDocumentSnapshot(id) ?? await readRecoveryState(id, signal);
        await requirePrincipal(principal, signal);
        if (current) {
          const body = {
            retryKey: id, space: current.space, parentPath: current.parentPath, parent: current.parentId,
            title: current.title, kind: current.kind, ydocState: encodeYState(snapshot ?? initialLocalState(current)),
          };
          signal.throwIfAborted();
          const wasUncertain = uncertain.has(id);
          uncertain.add(id);
          let answer: unknown;
          try {
            const response = await fetchWithPrincipal('/api/pages', {
              method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
            }, () => principalDeclaration(principal));
            const value: unknown = await response.json();
            if (!response.ok) throw new ApiError(response.status, response.statusText, value);
            answer = value;
          } catch (error) {
            if (!wasUncertain && error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429) uncertain.delete(id);
            throw error;
          }
          const parsed = pageMetaSchema.safeParse(answer);
          if (!parsed.success) throw new Error('The server did not confirm the local page');
          const meta = parsed.data;
          const realDir = childDirOfPath(meta.path, current.kind);
          for (const child of listLocalPages(current.space)) {
            if (child.parentId === id) await updateLocalPage(child.id, { parentPath: realDir, parentId: meta.id }, principal);
          }
          const url = new URL(location.href);
          const segments = url.pathname.split('/');
          const index = segments.indexOf(id);
          if (index >= 0) {
            segments[index] = meta.id;
            url.pathname = segments.join('/');
            await requestNavigation(NavigationRequest.Replace({ url: url.toString(), state: null, preserveState: true }), signal);
          }
          await removeLocalPage(id, principal);
        } else {
          if (!snapshot) throw new Error('The local document is unavailable');
          const result = await syncRetiringDocument(id, snapshot, signal, () => uncertain.add(id), principal);
          if (result === 'refused') {
            const retained = listDirtyDocs().find(item => item.ownerId === principal && item.pageId === id);
            if (retained) await markDocRefused(id, retained.kind, retained.space, principal);
            throw new Error(i18next.t('offline.readOnlyVolatile', { ns: 'app' }));
          }
          if (result === 'uncertain') uncertain.add(id);
          if (result !== 'confirmed') throw new Error('The server did not confirm the document');
        }
        await markDocClean(id, principal);
        const acknowledged = new Set([id]);
        acknowledgeVolatileDocuments(acknowledged);
        acknowledgeOfflineStoreWrites(new Set([ownerKey(principal, id)]));
        uncertain.delete(id);
        completed.add(id);
      } finally { visiting.delete(id); }
    };
    let failure: unknown;
    for (const id of keys) {
      try { await syncPage(id); }
      catch (error) { failure ??= error; if (signal.aborted) break; }
    }
    if (failure !== undefined) throw failure;
  } finally {
    clearTimeout(timeout);
  }
}
