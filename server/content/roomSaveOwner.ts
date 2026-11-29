/**
 * The per-room save owner and the last-disconnect close (protocol rules 1, 2,
 * 6 and 14; review findings 2 and 5).
 *
 * One owner per room serializes saves, consumes the dirty generation before
 * an awaited save, keeps an explicit-request queue, and retries a failure with
 * capped backoff for as long as it takes. `closeRoom` keeps the room served
 * while its state is unsaved, and unregisters only registrations that still
 * belong to that same doc.
 */
import type * as Y from 'yjs';
import { setTimeout as delay } from 'node:timers/promises';
import { withoutTransactionClient } from '../authorization/store.js';
import { activeTransactionClient } from '../db/pool.js';
import { afterWriteCommit } from '../db/afterWriteCommit.js';
import { createDebouncedWriter, type DebouncedWriter } from './debouncedWriter.js';
import { persistRetryDelay } from './retryPolicy.js';
import { inRunWrites } from '../db/runWrites.js';

export interface RoomSave {
  /** The room this registration belongs to: an old close must not unregister a new room. */
  ydoc: Y.Doc;
  writer: DebouncedWriter;
  /** Runs pending work only: a read-only close writes nothing (N2). */
  settle: () => Promise<void>;
  /** True while an edit, an explicit request, or a running save still needs a commit. */
  hasPending: () => boolean;
  /** An explicit API write: one commit with its own page_versions row (rule 6, F5). */
  requestExplicit: () => Promise<void>;
  /** A room update: mark it dirty and arm the debounce. */
  onUpdate: () => void;
  /** The current update generation, so a direct save can consume only what it wrote. */
  generation: () => number;
  /** Marks the room saved when no update arrived since `seen`; never clears a newer edit. */
  consume: (seen: number) => void;
}

/**
 * Creates the save owner for a room. `isServed` says whether the room is still
 * the one y-websocket serves; `persist` performs one save and answers false on
 * a failure.
 */
const roomSavesStopped = new AbortController();

/**
 * Shutdown, once its budget for admitted requests and the collab flush is over: rooms save nothing more. A room that
 * closes from now on is unregistered without a write, a pending save does not start, an explicit save request
 * fails, and a closing room's retry pause ends at once. Content committed before stays dirty for the next start's
 * sweeper.
 */
export function stopRoomSaves(): void {
  roomSavesStopped.abort();
}

/** A closing room's pause before it checks or retries again; it ends early when shutdown stops room saves. */
async function closePause(ms: number): Promise<void> {
  await delay(ms, undefined, { signal: roomSavesStopped.signal }).catch((err: unknown) => {
    if (!roomSavesStopped.signal.aborted) throw err;
  });
}

export function createRoomSave(
  docName: string,
  ydoc: Y.Doc,
  debounceMs: number,
  isServed: () => boolean,
  persist: (opts: { version: boolean }) => Promise<boolean>,
): RoomSave {
  let failures = 0;
  let dirty = false;
  let updates = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let inFlight: Promise<void> | undefined;
  const explicit: Array<{ resolve: () => void; reject: (err: Error) => void }> = [];

  const scheduleRetry = (): void => {
    if (!isServed()) return;
    // N6: timers keep the async context that created them. A retry armed inside
    // an authorization transaction must not run with its (by then released)
    // client, so schedule it outside that context.
    retryTimer = withoutTransactionClient(() => setTimeout(() => {
      retryTimer = undefined;

      if (isServed()) writer.schedule();
    }, persistRetryDelay(failures)));
    retryTimer.unref?.();
  };

  const runSave = async (): Promise<void> => {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = undefined;
    }

    if (!dirty && explicit.length === 0) return; // a read-only close writes nothing (N2)

    if (roomSavesStopped.signal.aborted) {
      for (const request of explicit.splice(0)) request.reject(new Error(`[collab] server shutdown: page ${docName} was not saved`));

      return;
    }

    for (;;) {
      const version = explicit.length > 0;
      const request = version ? explicit[0] : undefined;
      dirty = false;
      const ok = await persist({ version });

      if (!ok) {
        failures += 1;
        dirty = true; // the text of the failed save is still pending

        if (request) {
          // F5: the API caller must see the failure; the room keeps retrying.
          explicit.shift();
          request.reject(new Error(`[collab] the content commit for page ${docName} failed; the room keeps retrying`));
        }

        scheduleRetry();

        return;
      }

      failures = 0;

      if (request) {
        explicit.shift();
        request.resolve();
      }

      // Another edit or explicit request arrived during the save: write it now.
      if (!dirty && explicit.length === 0) return;
    }
  };

  const writer = createDebouncedWriter(async () => {
    if (inFlight) {
      await inFlight;

      return;
    }

    inFlight = runSave().finally(() => {
      inFlight = undefined;
    });
    await inFlight;
  }, debounceMs);

  return {
    ydoc,
    writer,
    settle: async () => {
      // Await a save that is already running too (F2): a close must not decide
      // the room is clean while its last save is still in flight.
      await writer.flush();
    },
    hasPending: () => dirty || explicit.length > 0 || inFlight !== undefined,
    requestExplicit: () => new Promise((resolve, reject) => explicit.push({ resolve, reject })),
    onUpdate: () => {
      updates += 1;
      dirty = true;
      // N6: same context rule as the retry timer.
      withoutTransactionClient(() => writer.schedule());
    },
    generation: () => updates,
    consume: (seen: number) => {
      if (seen !== updates) return; // an edit landed while the save waited; keep it pending
      dirty = false;
      writer.cancel();
    },
  };
}

/** F5: how a structured room write ended. `refused` is a deliberate seatbelt no-write. */
export type StructuredPersistStatus = 'committed' | 'unchanged' | 'refused' | 'deleted' | 'missing';

/**
 * F5: what a structured write's result means to the save owner. An explicit API
 * request may only answer success when its content committed (or nothing needed
 * to change); a deliberate refusal, a deleted page or a missing row is a
 * failure. A debounced save needs no commit and treats all of them as done.
 */
export function structuredPersistOk(status: StructuredPersistStatus, explicit: boolean): boolean {
  if (status === 'committed') return true;

  if (!explicit) return true;

  return status === 'unchanged';
}

export interface CloseState {
  docs: Map<string, Y.Doc>;
  seededDocs: Map<string, boolean>;
  roomSaves: Map<string, RoomSave>;
  writers: Map<string, DebouncedWriter>;
  persist: (docName: string, ydoc: Y.Doc, opts?: { version?: boolean }) => Promise<boolean>;
}

/** One close/flush coordinator per room doc, so a reconnect's close joins the running one. */
const closing = new Map<string, { ydoc: Y.Doc; promise: Promise<void> }>();

/** Shutdown: resolves once every closing room has saved (its retries included) or rooms stopped saving. */
export async function closingRoomsSaved(): Promise<void> {
  while (closing.size > 0) await Promise.allSettled([...closing.values()].map((entry) => entry.promise));
}

/** Shutdown, when its budget ran out: the rooms still closing, whose state may not be committed. */
export function unsavedClosingRooms(): Array<{ docName: string; ydoc: Y.Doc }> {
  return [...closing].map(([docName, entry]) => ({ docName, ydoc: entry.ydoc }));
}

/** Puts the room back if the entry is absent; never replaces a different doc (F2). */
function reinsert(state: CloseState, docName: string, ydoc: Y.Doc): void {
  if (!state.docs.has(docName)) state.docs.set(docName, ydoc);
}

/**
 * y-websocket calls `writeState` on the last disconnect and deletes the served
 * map entry synchronously after the call returns. This keeps the SAME room
 * served while its state is unsaved (re-inserted on a later microtask, never
 * over a different doc), retries until the row commits, and then releases it.
 */
export function closeRoom(state: CloseState, docName: string, ydoc: Y.Doc): Promise<void> {
  const existing = closing.get(docName);

  if (existing && existing.ydoc === ydoc) {
    // F2: the dependency deletes the entry after EVERY writeState call, including
    // one that joins an existing close. Re-insert after this caller's synchronous
    // delete, exactly as the first close does.
    void Promise.resolve().then(() => reinsert(state, docName, ydoc));

    return existing.promise;
  }

  let promise!: Promise<void>;
  promise = (async () => {
    await Promise.resolve();
    reinsert(state, docName, ydoc);
    const room = state.roomSaves.get(docName)?.ydoc === ydoc ? state.roomSaves.get(docName) : undefined;
    let failures = 0;

    for (;;) {
      reinsert(state, docName, ydoc);

      if (roomSavesStopped.signal.aborted) break;

      if (room) {
        await room.settle();

        if (!room.hasPending()) {
          // Keep serving a client that reconnected during the save. Its close
          // calls writeState again, which joins this same promise.
          const conns = (ydoc as unknown as { conns?: Map<unknown, unknown> }).conns;

          while (conns && conns.size > 0 && !roomSavesStopped.signal.aborted) await closePause(100);

          if (!room.hasPending()) break;
          continue;
        }
      } else if (await state.persist(docName, ydoc)) {
        break;
      }

      failures += 1;
      await closePause(persistRetryDelay(failures));
    }

    // Only unregister what still belongs to this doc: a new room may have
    // registered for the page while the old close was retrying (F2).
    if (state.docs.get(docName) === ydoc) {
      state.docs.delete(docName);
      state.seededDocs.delete(docName);
    }

    if (state.roomSaves.get(docName)?.ydoc === ydoc) {
      state.roomSaves.delete(docName);
      state.writers.delete(docName);
    }
  })().finally(() => {
    if (closing.get(docName)?.promise === promise) closing.delete(docName);
  });
  closing.set(docName, { ydoc, promise });

  return promise;
}

/**
 * A synchronous, explicitly versioned commit for a structured API write
 * (rules 6 and 13; findings 5 and N1/N6). Inside a structural transaction it
 * persists through that transaction's own client and consumes the debounce it
 * owns; never joins an independent save that may be waiting for this
 * transaction's row lock.
 */
export async function flushExplicit(state: CloseState, id: string): Promise<void> {
  const room = state.roomSaves.get(id);
  const ydoc = state.docs.get(id);

  if (!room || !ydoc || room.ydoc !== ydoc) {
    throw new Error(`[collab] flushDocExplicit: page ${id} has no live room save owner`);
  }

  // The shared save loop may consume this request in another caller's context, so an assistant tool call must not
  // queue one: its edit commits first and reaches the room only after its COMMIT (collab.ts, boardPersist.ts).
  if (inRunWrites()) throw new Error(`[collab] flushDocExplicit: page ${id} is written by an assistant tool; commit before publishing`);

  if (activeTransactionClient()) {
    const seen = room.generation();

    if (!(await state.persist(id, ydoc, { version: true }))) {
      throw new Error(`[collab] the explicit content commit for page ${id} failed`);
    }

    // N6: staged content is not durable until the outer COMMIT. Consume only
    // then, so a rollback keeps the dirty generation (and its timer) and the
    // user's edit is not lost. A newer edit also keeps its own timer.
    afterWriteCommit(() => room.consume(seen));

    return;
  }

  const committed = room.requestExplicit();
  await room.writer.flush();
  await committed;
}
