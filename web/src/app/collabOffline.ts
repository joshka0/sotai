import { captureUserId, isPrincipalRetired } from './expectedPrincipal';
import { ownerKey } from './offline/ownership';
/**
 * The offline half of a collab session — everything a page's Y.Doc needs
 * besides the socket, shared by the document editor (editor/collab.ts) and
 * the board (diagrams/boardCollab.ts).
 *
 * Lives in app/ for the same reason collabIdentity.ts does: diagrams/ may not
 * import from editor/ (editor/ already imports diagrams/), while both may
 * import app/. It is one module, not two copies, because the rules below are
 * subtle enough that two drifting copies would be a data-loss bug:
 *
 *  - The Y.Doc is kept on disk (y-indexeddb) for as long as the session is
 *    open, so an edit typed while the socket is down survives closing the
 *    tab. On the next visit the leftover is applied to the doc BEFORE the
 *    socket opens, and y-websocket's ordinary sync then delivers it.
 *  - A page created offline ("local page", app/offline/localPages.ts) has no
 *    room on the server yet. Its provider is created disconnected and stays
 *    that way until `onLocalPageSynced` fires — then the SAME provider and
 *    doc connect, and the user, who has been typing the whole time, notices
 *    nothing.
 *  - A server page edited while disconnected is recorded in the dirty list
 *    (app/offline/dirtyDocs.ts), so that a tab closed in that state does not
 *    leave the edit stranded: the sync engine flushes such pages headlessly.
 *
 * The provider MUST be created with `connect: false`; this module opens it.
 * A share-link session does not use this module at all: a guest's browser is
 * not the place to keep a copy of someone else's page.
 */
import { IndexeddbPersistence } from 'y-indexeddb';
import type { WebsocketProvider } from 'y-websocket';
import * as Y from 'yjs';
import {
  dirtyDocsReady,
  getLocalPage,
  initialLocalState,
  isLocalPageId,
  markDocClean,
  markDocDirty,
  markDocRefused,
  onLocalPageSynced,
  persistYDoc,
  type DirtyKind,
  type YDocPersistence,
  MEMORY_PERSISTENCE_ORIGIN,
  registerOpenSession,
  isDocDirty,
} from './offline';
import { hasIndexedDb } from './offline/db';
import { trackServerAck, type ServerAck } from './collabAck';
import { startClosingCopy } from './offline/closingCopy';

/**
 * How long a SERVER page's socket waits for the on-disk copy to load. Reading
 * it is normally a few milliseconds; the bound only exists so that a wedged
 * IndexedDB (another tab holding an upgrade, a browser that never answers)
 * can never keep a page from opening — the socket just goes ahead without it.
 * The leftover still merges in whenever it arrives: it is applied through the
 * same doc, so the provider ships it like any other local update.
 */
export const PERSISTENCE_WAIT_MS = 1_500;

export interface OfflineSessionOptions {
  pageId: string;
  kind: DirtyKind;
  doc: Y.Doc;
  /** Created with `connect: false` — this module decides when the socket opens. */
  provider: WebsocketProvider;
  /**
   * The page's space, read at the moment an offline edit is recorded rather
   * than captured now: a board only learns it from its metadata fetch, which
   * lands after the session is already open. `undefined` = not known (yet),
   * and the edit is then simply not recorded.
   */
  getSpace: () => string | undefined;
  /**
   * The session's server-acknowledgement tracker (app/collabAck.ts), when the
   * caller already has one; otherwise this module makes its own and disposes
   * it with the session.
   */
  ack?: ServerAck;
}

export interface OfflineSession {
  /**
   * The page was a local page when this session opened (fixed for the
   * session's life). A hook that reports "synced" uses it: a page that has
   * only ever existed in this browser has nothing to sync with, and must not
   * flicker back to "loading" the moment its socket first connects.
   */
  readonly startedLocal: boolean;
  /**
   * Resolves once the doc holds whatever was on disk and — for a server
   * page — the socket has been asked to connect. Never rejects. A hook shows
   * the session only after this: an editor must never render (or type into)
   * a local page's empty doc while its real content is still loading.
   */
  readonly ready: Promise<void>;
  /**
   * Tear down and destroy the document after storage closes. Call it BEFORE
   * `provider.destroy()`: it decides between
   * "delete the on-disk copy" and "keep it" from the provider's state, which
   * destroying the provider resets.
   */
  dispose(): void;
}

/**
 * Deletes still in flight, by page. Opening a page's database while a delete
 * of it is pending is not merely slow: the delete's `versionchange` makes
 * y-indexeddb (through lib0) CLOSE the new connection, and every later write
 * from that session then throws inside the doc's own update handler. A
 * session for the same page — page → other page → back again, faster than
 * a delete takes — therefore waits its turn.
 */
const clearing = new Map<string, Promise<void>>();
interface Closure {
  current: Promise<void>;
  retry: () => Promise<void>;
}
const closingSessions = new Set<Closure>();
const sessionPauses = new WeakMap<WebsocketProvider, () => void>();

export function pauseOfflineSession(provider: WebsocketProvider): void {
  sessionPauses.get(provider)?.();
  provider.disconnect();
}

function trackClosure(tasks: readonly (() => Promise<unknown>)[], finish: () => void = () => {}): void {
  const completed = tasks.map(() => false);
  let pending: Promise<void> | null = null;
  const closure: Closure = { current: Promise.resolve(), retry: () => start() };
  const start = (): Promise<void> => {
    if (pending) return pending;
    const attempt = (async () => {
      const results = await Promise.allSettled(tasks.map(async (task, index) => {
        if (completed[index]) return;
        await task();
        completed[index] = true;
      }));
      const failed = results.find(result => result.status === 'rejected');
      if (failed?.status === 'rejected') throw failed.reason;
      finish();
    })();
    pending = attempt;
    closure.current = attempt;
    void attempt.then(() => closingSessions.delete(closure), () => { pending = null; });
    return attempt;
  };
  closingSessions.add(closure);
  void start().catch(() => undefined);
}

export function retainOfflineSessionWork(work: () => Promise<void>, finish: () => void): void {
  trackClosure([work], finish);
}

export async function waitForOfflineSessionClosures(retry = false): Promise<void> {
  while (closingSessions.size) {
    const results = await Promise.allSettled([...closingSessions].map(closure => retry ? closure.retry() : closure.current));
    const failed = results.find(result => result.status === 'rejected');
    if (failed?.status === 'rejected') throw failed.reason;
  }
}

interface ClosingSession {
  pageId: string;
  kind: DirtyKind;
  doc: Y.Doc;
  ownerId: string;
  persistence: YDocPersistence;
  dirty: boolean;
  isLocalEdit: (origin: unknown) => boolean;
  getSpace: () => string | undefined;
}

/**
 * Deletes the on-disk copy of a closed session through the flush actor (offline/closingCopy.ts), which
 * owns the copy until it is cleaned. The document stays alive while the delete runs, and an edit that
 * reaches it meanwhile is stored again and the page is listed as unsynced, never lost.
 * The returned function runs the whole closure; running it again after a failed clear starts a new actor.
 */
function closeCopyThroughActor(session: ClosingSession): () => Promise<void> {
  const { pageId, kind, doc, ownerId, dirty, isLocalEdit, getSpace } = session;
  const key = ownerKey(ownerId, pageId);
  let copy = session.persistence;
  let open = true;
  let reopened = false;
  let writeFailure: { readonly cause: unknown } | undefined;
  return () => {
    // A failed rewrite left an edit that no disk holds. Another attempt would clean the page without it.
    if (writeFailure) return Promise.reject(writeFailure.cause);
    const run = startClosingCopy({
      doc, isLocalEdit, dirty,
      storage: {
        clear: async () => {
          if (!open) return;
          await copy.clear();
          open = false;
        },
        write: async () => {
          try {
            if (!open) {
              copy = persistYDoc(pageId, doc, ownerId);
              open = true;
              reopened = true;
              await copy.whenLoaded;
            }
            await copy.flush();
            await markDocDirty(pageId, kind, getSpace() ?? '', ownerId);
          } catch (cause) {
            writeFailure = { cause };
            throw cause;
          }
        },
        markClean: async () => {
          await dirtyDocsReady();
          await markDocClean(pageId, ownerId);
        },
        release: async () => {
          if (!reopened || !open) return;
          await copy.destroy();
          open = false;
        },
      },
    }).done;
    // Wait for the whole closure before another session opens this page.
    const done: Promise<void> = run.then(() => {
      if (clearing.get(key) === done) clearing.delete(key);
    });
    clearing.set(key, done);
    return done;
  };
}

/** Resolves when `promise` does, or after `ms` — whichever comes first. */
function boundedWait(promise: Promise<void>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    void promise.then(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/** Removes a page from the dirty list once that list has been read from storage (an earlier answer would be overwritten by it). */
function cleanWhenReady(pageId: string, stillWanted: () => boolean, ownerId: string): Promise<void> {
  return dirtyDocsReady().then(async () => {
    if (stillWanted()) await markDocClean(pageId, ownerId);
  });
}

export function attachOfflineSession({ pageId, kind, doc, provider, getSpace, ack: givenAck }: OfflineSessionOptions): OfflineSession {
  const ownerId = captureUserId();
  // `synced` is not "the server has it": y-websocket never acknowledges an
  // edit, so a dead socket or a read-only connection keeps reading as synced
  // while what was typed goes nowhere. Only the server's own state vector
  // covering this doc is (06.10.2026).
  const ack = givenAck ?? trackServerAck(provider, doc);
  // Read ONCE. The registry entry disappears the moment the page reaches the
  // server, and nothing about this session may tear down because of that.
  const startedLocal = isLocalPageId(pageId);
  let local = startedLocal;
  let disposed = false;
  let paused = false;
  let persistence: YDocPersistence | null = null;
  let migrationSource: YDocPersistence | null = null;
  /** The user changed something in this session — connected or not. */
  let edited = false;
  /** Listed as unsynced BEFORE this session opened: the disk may hold a previous session's edits. */
  const dirtyAtOpen = isDocDirty(pageId, ownerId);
  // The sync engine flushes unsynced pages nobody has open through a session
  // of its own, and deletes their on-disk copy when done. This page is open:
  // it syncs itself, and its copy is in use (offline/openSessions.ts).
  let releaseOpen = registerOpenSession(pageId);

  /**
   * Any update that did not come from the socket (`provider`) or from the
   * disk load (the IndexeddbPersistence instance is its origin) is the
   * user's — typing, undo, the title repair. A LOCAL page is deliberately
   * not recorded: it is not a server page with unsynced edits, it is a page
   * the server does not have at all, and the local-pages registry already
   * makes sure it gets created (with these edits inside it).
   */
  const isLocalEdit = (origin: unknown): boolean =>
    !(origin === provider || origin === MEMORY_PERSISTENCE_ORIGIN || origin instanceof IndexeddbPersistence);
  const onUpdate = (_update: Uint8Array, origin: unknown): void => {
    if (!isLocalEdit(origin)) return;
    // Counted whatever the socket says: a connection that died silently still
    // reads as connected for up to half a minute, and what was typed into it
    // went nowhere (see `dispose`).
    edited = true;
    if (local || provider.wsconnected) return;
    const space = getSpace();
    if (space) markDocDirty(pageId, kind, space, ownerId);
  };
  doc.on('update', onUpdate);

  /** Connected and CONFIRMED: the server has everything this tab has — the edits are no longer at risk. */
  const serverHasAll = (): boolean => provider.wsconnected && provider.synced && ack.isConfirmed();
  const onConfirmed = (): void => {
    if (ack.refusal?.() && !ack.isConfirmed() && !local) {
      trackClosure([() => markDocRefused(pageId, kind, getSpace() ?? '', ownerId)]);
    }
    if (!serverHasAll()) return;
    trackClosure([() => cleanWhenReady(pageId, () => !disposed && !paused && serverHasAll(), ownerId)]);
  };
  provider.on('sync', onConfirmed);
  const offAck = ack.subscribe(onConfirmed);

  let loaded = false;
  // The server has created the page: this is a server page from now on. The
  // socket opens on the provider the user is already typing into. Before the
  // disk load has finished, `ready` below opens it instead (it looks at `local`).
  const unsubscribe = startedLocal
    ? onLocalPageSynced(pageId, async (meta, signal) => {
        await ready;
        if (disposed || paused || signal?.aborted) throw new Error('the page id handoff was stopped');
        if (pageId !== meta.id) {
          migrationSource = persistence;
          pageId = meta.id;
          persistence = persistYDoc(pageId, doc, ownerId);
          releaseOpen();
          releaseOpen = registerOpenSession(pageId);
          provider.disconnect();
          provider.roomname = pageId;
          provider.bcChannel = `${provider.serverUrl}/${pageId}`;
        }
        await persistence?.whenLoaded;
        if (disposed || paused || signal?.aborted) throw new Error('the page id handoff was stopped');
        await persistence?.flush();
        if (disposed || paused || signal?.aborted) throw new Error('the page id handoff was stopped');
        local = false;
        provider.connect();
        // The old room remains a recovery copy until the new room confirms
        // every edit, including edits made while the create was in flight.
        const source = migrationSource;
        if (source) {
          if (!(await ack.whenConfirmed(15_000, signal))) throw new Error('the server has not confirmed the page id swap');
          if (disposed || paused || signal?.aborted) throw new Error('the page id handoff was stopped');
          await source.destroy();
          if (migrationSource === source) migrationSource = null;
        }
      })
    : () => undefined;
  const pause = () => { paused = true; unsubscribe(); };
  sessionPauses.set(provider, pause);

  const ready = (async () => {
    await clearing.get(ownerKey(ownerId, pageId));
    if (disposed || paused) return;
    persistence = persistYDoc(pageId, doc);
    // A local page waits for the disk without a bound: its content exists
    // nowhere else, so showing it early would show an empty page. A server
    // page's content is on the server — the disk only holds leftovers.
    await (startedLocal ? persistence.whenLoaded : boundedWait(persistence.whenLoaded, PERSISTENCE_WAIT_MS));
    if (disposed || paused) return;
    if (startedLocal && kind === 'doc' && !hasIndexedDb()) seedInMemory();
    loaded = true;
    if (!local) provider.connect();
  })();

  /**
   * Recover an empty local document when this tab has no stored seed.
   * Normal creation seeds the in-tab copy before the editor opens.
   */
  function seedInMemory(): void {
    const text = doc.getText('content');
    const page = getLocalPage(pageId);
    if (text.length === 0 && page) Y.applyUpdate(doc, initialLocalState(page));
  }

  return {
    startedLocal,
    ready,
    dispose() {
      if (disposed) return;
      disposed = true;
      sessionPauses.delete(provider);
      doc.off('update', onUpdate);
      provider.off('sync', onConfirmed);
      offAck();
      unsubscribe();
      releaseOpen();
      const tasks: (() => Promise<unknown>)[] = [() => ready.catch(() => undefined)];
      if (migrationSource) {
        const source = migrationSource;
        tasks.push(() => source.destroy());
      }
      migrationSource = null;
      const syncedNow = serverHasAll();
      if (!givenAck) ack.dispose();
      if (!persistence) { trackClosure(tasks, () => doc.destroy()); return; }
      const storage = persistence;
      // Connected and confirmed at this very moment (collabAck.ts — the server's
      // own state vector covers this doc), and not a local page: the
      // server holds everything, and a copy left behind is worse than none —
      // the day the server's history of this page is rebuilt, a stale copy
      // merges into it as a second, unrelated document (ydocPersistence.ts).
      // Anything else — never connected, dropped, still syncing, a local page
      // the server has not seen — may hold the only copy of an edit.
      //
      // One more case is safe to clear: a server page that was only LOOKED at
      // — nothing changed in this session, nothing left from an earlier one.
      // Its copy holds nothing the server lacks, and keeping it would leave a
      // stale copy behind for every page read on a train.
      //
      // And one case needs MORE than keeping: edits made in this session that
      // the server has not confirmed. They may have been typed into a socket
      // that was already dead (it reads as connected until its timeout), so
      // they were never listed as unsynced. Listing them now is what lets the
      // sync engine deliver them even if this page is never opened again.
      const nothingToLose = !edited && !dirtyAtOpen && !isDocDirty(pageId, ownerId);
      if (local) {
        tasks.push(() => storage.destroy());
      } else if (syncedNow || nothingToLose) {
        // The unsynced list may still name the page when the session was confirmed (it is not read yet, or an
        // earlier flush left it): the actor removes the name after the delete, never before.
        tasks.push(closeCopyThroughActor({ pageId, kind, doc, ownerId, persistence: storage, dirty: syncedNow, isLocalEdit, getSpace }));
      } else {
        if (edited) tasks.push(() => markDocDirty(pageId, kind, getSpace() ?? '', ownerId));
        tasks.push(() => storage.destroy());
      }
      trackClosure(tasks, () => doc.destroy());
    },
  };
}
