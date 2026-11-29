import { WebsocketProvider } from 'y-websocket';
import { EXPECTED_PRINCIPAL_QUERY } from '@shared/expectedPrincipal';
import { NavigationRequest } from '../fk/root/location';
import { requestNavigation } from '../fk/root/navigation';
/**
 * Brings what was made offline to the server once it can be reached.
 *
 * Two kinds of work, in this order:
 *
 *  1. LOCAL PAGES (localPages.ts) — created here while offline. Each is
 *     created with a server id and an actor-scoped retryKey, together with
 *     the Yjs state its editor has been writing. Oldest first, and a child
 *     only after its parent. Success remaps persistent and open references
 *     before it removes the local entry. The open editor keeps its Y.Doc.
 *
 *  2. UNSYNCED SERVER PAGES (dirtyDocs.ts) that nobody has open — flushed
 *     through a headless y-websocket session: load the local copy, connect,
 *     let Yjs merge, delete the local copy.
 *
 * What stops a run and what does not:
 *  - a network failure stops it — the connection is still bad, and the
 *    connectivity probe will start the next run when it is not;
 *  - a 5xx stops it too (the server is there but not well);
 *  - a 4xx is about THAT page (no rights, the space is gone): it is marked
 *    `failed` with the server's reason and the run moves on. Nothing is
 *    deleted — a failed page stays readable and editable on this device.
 */
import type { QueryClient } from '@tanstack/react-query';
import { assertPrincipalActive, isPrincipalRetired, ExpectedPrincipalError, subscribePrincipal } from '../expectedPrincipal';
import { principalDeclaration } from '@shared/expectedPrincipal';
import { requireRecordOwner } from './ownership';
import { inspectLegacyEditorStorage } from './retainedWork';
import { trackServerAck } from '../collabAck';
import * as Y from 'yjs';
import type { PageMeta } from '@shared/contracts';
import { ApiError, api } from '../api';
import { getConnectivity, reportRequest, subscribeConnectivity } from './connectivity';
import { acknowledgeOfflineStoreDeletes } from './db';
import { dirtyDocsReady, listDirtyDocs, markDocDirty, swapDirtyDocId, waitForDirtyDocWrites } from './dirtyDocs';
import { emitLocalPageSynced } from './events';
import { collabUrl, FLUSH_SYNC_TIMEOUT_MS, flushDirtyDoc, waitForSettle, waitForSync } from './flushDirtyDoc';
import {
  childDirOfPath,
  getLocalPage,
  listLocalPages,
  localPagesReady,
  removeLocalPage,
  updateLocalPage,
  type LocalPage,
} from './localPages';
import { isSessionOpen } from './openSessions';
import { withSessionWork } from './sessionWork';
import { clearPersistedState, copyPersistedState, encodeYState, initialLocalState, readPersistedState } from './ydocPersistence';

export interface SyncStatus {
  running: boolean;
  /** Pages that reached the server in the last finished run. */
  lastSynced: number;
  /** When the last run that synced something finished (ms since epoch). */
  lastSyncedAt: number | null;
}

/** Retry cadence while something is pending and the connection is not `offline`. */
const RETRY_INTERVAL_MS = 30_000;

let status: SyncStatus = { running: false, lastSynced: 0, lastSyncedAt: null };

const statusListeners = new Set<() => void>();

interface Engine {
  client: QueryClient;
  controller: AbortController;
  ready: Promise<void>;
  inFlight: Promise<void> | null;
  stop: Promise<void> | null;
  stopFailed: boolean;
  off: (() => void) | null;
  retry: ReturnType<typeof setInterval> | null;
  again: boolean;
}

let active: Engine | null = null;

function setStatus(patch: Partial<SyncStatus>): void {
  status = { ...status, ...patch };

  for (const listener of [...statusListeners]) listener();
}

export function getSyncStatus(): SyncStatus {
  return status;
}

export function subscribeSyncStatus(listener: () => void): () => void {
  statusListeners.add(listener);

  return () => statusListeners.delete(listener);
}

function isNetworkError(error: unknown): boolean {
  return error instanceof TypeError;
}

/** A refusal that retrying cannot fix. 408/429 are the two 4xx that are about timing, not about the request. */
function isPermanent(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429;
}

type Outcome = 'synced' | 'blocked' | 'failed' | 'stop';

async function syncLocalPage(engine: Engine, page: LocalPage): Promise<Outcome> {
  const signal = engine.controller.signal;
  const client = engine.client;

  const leavePending = async (): Promise<Outcome> => {
    await updateLocalPage(page.id, { state: 'pending' });

    return 'stop';
  };

  if (signal.aborted) return 'stop';

  if (page.parentId && getLocalPage(page.parentId)) return 'blocked';
  await updateLocalPage(page.id, { state: 'syncing', error: undefined });

  if (signal.aborted) return leavePending();
  let meta: PageMeta;

  try {
    const state = (await readPersistedState(page.id)) ?? initialLocalState(page);

    if (signal.aborted) return leavePending();
    meta = await api.createPage({
      retryKey: page.id,
      space: page.space,
      parentPath: page.parentPath,
      parent: page.parentId,
      title: page.title,
      kind: page.kind,
      ydocState: encodeYState(state),
    }, signal, principalDeclaration(requireRecordOwner(page)));
  } catch (error) {
    if (signal.aborted) return leavePending();

    if (isPermanent(error)) {
      await updateLocalPage(page.id, { state: 'failed', error: error.message, attempts: page.attempts + 1 });

      return 'failed';
    }

    await updateLocalPage(page.id, { state: 'pending', attempts: page.attempts + 1 });

    if (isNetworkError(error)) reportRequest(false);

    return 'stop';
  }

  requireRecordOwner(page);
  // Children were waiting for this: the directory they belong in is the
  // parent's REAL one, which only exists as of this response.
  const realDir = childDirOfPath(meta.path, page.kind);

  for (const child of listLocalPages(page.space)) {
    if (child.parentId === page.id) await updateLocalPage(child.id, { parentPath: realDir, parentId: meta.id });
  }

  // Keep the local entry until every durable copy has its server identity.
  await copyPersistedState(page.id, meta.id);
  await swapDirtyDocId(page.id, meta.id);

  if (isSessionOpen(page.id)) await markDocDirty(meta.id, page.kind, meta.space);

  if (signal.aborted) return leavePending();

  // An open editor must finish its room handoff before cache changes can
  // change its pageId prop and dispose that session.
  try {
    await emitLocalPageSynced(meta, page.id, signal);
  } catch (error) {
    if (signal.aborted) return leavePending();
    throw error;
  }

  if (signal.aborted) return leavePending();
  const cached = client.getQueryData(['page', page.id]);
  client.setQueryData(['page', meta.id], { ...(cached as object | undefined), ...meta });

  // Canvas file cards, backlinks, and tree rows also carry page ids.
  const swap = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(swap);

    if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) return value;

    return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, (key === 'pageId' || key === 'targetPageId' || key === 'id') && v === page.id ? meta.id : swap(v)]));
  };

  for (const entry of client.getQueryCache().getAll()) {
    // Keep the open device query stable until its room has acknowledged the handoff.
    if (entry.queryKey[0] === 'page' && entry.queryKey[1] === page.id) continue;
    client.setQueryData(entry.queryKey, swap(entry.state.data));
  }

  const url = new URL(location.href);
  const segments = url.pathname.split('/');
  const index = segments.indexOf(page.id);

  if (index >= 0) {
    segments[index] = meta.id;
    url.pathname = segments.join('/');

    try {
      await requestNavigation(NavigationRequest.Replace({ url: url.toString(), state: null, preserveState: true }), signal);
    } catch (error) {
      if (signal.aborted) return leavePending();
      throw error;
    }
  }

  if (signal.aborted) return leavePending();
  await removeLocalPage(page.id);
  acknowledgeOfflineStoreDeletes('pages', new Set([page.id]));

  if (!isSessionOpen(page.id)) await clearPersistedState(page.id);

  if (!signal.aborted) {
    client.removeQueries({ queryKey: ['page', page.id], exact: true });
    void client.invalidateQueries({ queryKey: ['tree', meta.space] });
    void client.invalidateQueries({ queryKey: ['page', meta.id] });
  }

  return 'synced';
}

export async function syncRetiringDocument(pageId: string, snapshot: Uint8Array, signal: AbortSignal, onConnected: () => void, ownerId: string): Promise<'confirmed' | 'failed' | 'uncertain' | 'refused'> {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, snapshot);
  const provider = new WebsocketProvider(collabUrl(), pageId, doc, { connect: false, disableBc: true, params: { [EXPECTED_PRINCIPAL_QUERY]: principalDeclaration(ownerId) } });
  const ack = trackServerAck(provider, doc);
  let connected = false;
  provider.on('status', ({ status }: { status: string }) => {
    if (status === 'connected') { connected = true; onConnected(); }
  });

  try {
    const synced = waitForSync(provider, signal);
    provider.connect();

    if ((await synced) && (await waitForSettle(signal)) && provider.wsconnected &&
        await ack.whenConfirmed(FLUSH_SYNC_TIMEOUT_MS, signal) && ack.isConfirmed() && provider.wsconnected && !signal.aborted) return 'confirmed';

    if (ack.refusal?.()) return 'refused';

    return connected ? 'uncertain' : 'failed';
  } finally {
    ack.dispose();
    provider.destroy();
    doc.destroy();
  }
}

async function run(engine: Engine): Promise<void> {
  const signal = engine.controller.signal;
  await Promise.all([localPagesReady(), dirtyDocsReady()]);

  if (signal.aborted) return;
  let synced = 0;

  // Passes until nothing moves: a child becomes syncable in the pass after
  // its parent's. Failed pages are left for an explicit retry.
  for (let progressed = true; progressed; ) {
    if (isPrincipalRetired()) return;
    progressed = false;

    for (const { id } of listLocalPages()) {
      if (signal.aborted) return;
      // Re-read by id: the list is a snapshot from the start of the pass, and
      // a parent synced earlier in it has just rewritten its children.
      const page = getLocalPage(id);

      if (!page || page.state === 'failed') continue;
      const outcome = await syncLocalPage(engine, page);

      if (outcome === 'stop') return finish(engine, synced);

      if (outcome === 'synced') {
        synced += 1;
        progressed = true;
      }
    }
  }

  for (const dirty of listDirtyDocs()) {
    if (signal.aborted) return;

    if (isSessionOpen(dirty.pageId)) continue;

    try {
      if (await flushDirtyDoc(signal, dirty)) synced += 1;
    } catch (error) {
      if (!signal.aborted) {
        // eslint-disable-next-line no-console
        console.warn(`[offline] could not flush unsynced page ${dirty.pageId}:`, error);
      }
    }
  }

  finish(engine, synced);
}

function finish(engine: Engine, synced: number): void {
  if (!engine.controller.signal.aborted && active === engine && synced > 0) setStatus({ lastSynced: synced, lastSyncedAt: Date.now() });
}

/**
 * Starts a run unless the connection is `offline`. A request that arrives
 * mid-run is not dropped: one more run follows the current one, which is
 * what picks up a page created while the first was already past it.
 */
function requestRun(engine: Engine): Promise<void> {
  if (engine.controller.signal.aborted || active !== engine || getConnectivity() === 'offline') return Promise.resolve();

  if (engine.inFlight) {
    engine.again = true;

    return engine.inFlight;
  }

  setStatus({ running: true });

  const running = run(engine)
    .catch((error) => {
      if (!engine.controller.signal.aborted) {
        // eslint-disable-next-line no-console
        console.error('[offline] sync run failed:', error);
      }
    })
    .finally(() => {
      if (engine.inFlight === running) engine.inFlight = null;

      if (engine.controller.signal.aborted || active !== engine) return;
      setStatus({ running: false });

      if (engine.again) {
        engine.again = false;
        void requestRun(engine);
      }
    });

  engine.inFlight = running;

  return running;
}

export function requestSync(): Promise<void> {
  const engine = active;

  return engine ? engine.ready.then(() => requestRun(engine)) : Promise.resolve();
}

/** Puts a `failed` page back in the queue — the author fixed what the server objected to (or wants to try anyway). */
export function retryLocalPage(id: string, client: QueryClient): Promise<void> {
  return withSessionWork(client, async signal => {
    const engine = active;
    await updateLocalPage(id, { state: 'pending', error: undefined });

    if (!signal.aborted && engine?.client === client) await engine.ready.then(() => requestRun(engine));
  });
}

/** How many things on this device the server has not seen yet. */
export function pendingCount(): number {
  return listLocalPages().length + listDirtyDocs().length;
}

function stopEngine(engine: Engine): Promise<void> {
  if (engine.stop) return engine.stop;
  engine.controller.abort();
  engine.again = false;
  engine.off?.();
  engine.off = null;

  if (engine.retry) clearInterval(engine.retry);
  engine.retry = null;

  if (active === engine) setStatus({ running: false });
  const retry = engine.stopFailed;

  const stopped = (async () => {
    await engine.ready;
    await engine.inFlight;
    await waitForDirtyDocWrites(retry);

    if (active === engine) active = null;
  })();

  engine.stop = stopped;
  void stopped.then(() => { engine.stopFailed = false; }, () => {
    engine.stopFailed = true;

    if (engine.stop === stopped) engine.stop = null;
  });

  return stopped;
}

/** Starts one client-scoped engine. Its stop resolves after all owned work settles. */
export function startSyncEngine(client: QueryClient): () => Promise<void> {
  const previous = active ? stopEngine(active) : Promise.resolve();

  const engine: Engine = {
    client, controller: new AbortController(), ready: Promise.resolve(), inFlight: null,
    stop: null, stopFailed: false, off: null, retry: null, again: false,
  };

  active = engine;
  engine.ready = previous.then(async () => {
    if (engine.controller.signal.aborted) return;
    void inspectLegacyEditorStorage();
    setStatus({ running: false, lastSynced: 0, lastSyncedAt: null });
    let last = getConnectivity();
    engine.off = subscribeConnectivity(() => {
      const now = getConnectivity();

      if (last === 'offline' && now !== 'offline') void requestRun(engine);
      last = now;
    });
    engine.retry = setInterval(() => {
      if (pendingCount() > 0) void requestRun(engine);
    }, RETRY_INTERVAL_MS);
    await Promise.all([localPagesReady(), dirtyDocsReady()]);

    if (!engine.controller.signal.aborted && pendingCount() > 0) void requestRun(engine);
  });

  return () => stopEngine(engine);
}

/** Tests only. */
export function resetSyncEngineForTests(): void {
  status = { running: false, lastSynced: 0, lastSyncedAt: null };

  if (active) void stopEngine(active);
}
