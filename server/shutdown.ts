/**
 * The server's shutdown, one ordered lifecycle (ADR 0026 runtime contract, "Shutdown"):
 *
 * 1. Admission ends. No index run starts, and the running ones are cut to 5 s and destroyed after 10 s; the OCR
 *    worker claims no job. The server accepts no HTTP request (app.close). Every socket (collab, /events) closes,
 *    so no socket message arrives; a collab room saves as it closes.
 * 2. Admitted requests, the closing rooms (their save retries included) and the collab flush finish within one
 *    budget.
 * 3. When the budget ran out, each room still closing stores its Yjs state as the page's snapshot and marks it
 *    unsaved; the next seeding of that room saves it (content/roomSnapshot.ts). Rooms then save nothing more (a
 *    retry pause ends at once), every database connection still in use closes, and so does one still connecting;
 *    their owners fail. Content committed before stays dirty for the next start's sweeper.
 * 4. Open HTTP connections close, the background work stops, the pool ends, Sentry flushes; the process exits.
 *
 * Every wait after the signal ends by one process deadline: a wait gets the time that remains, not a time of its own.
 */
import type { FastifyInstance } from 'fastify';
import { setTimeout as delay } from 'node:timers/promises';
import * as collab from './collab.js';
import { closeCollab } from './content/collabServer.js';
import { closingRoomsSaved, stopRoomSaves, unsavedClosingRooms } from './content/roomSaveOwner.js';
import { storeUnsavedRoom } from './content/roomSnapshot.js';
import { closeHandedOutClients, closePool } from './db/pool.js';
import { closeRedis } from './db/redis.js';
import { stopSweeper } from './indexV2/sweeper.js';
import { closeEventSockets } from './notifications/socket.js';
import { flushSentry } from './sentry.js';
import { flushTelemetry } from './telemetry.js';
import { stopTreeSignal } from './treeSignal.js';

/** One budget for what shutdown lets finish: admitted requests, the rooms their closed sockets leave, the collab flush. */
const SHUTDOWN_BUDGET_MS = 10_000;

/** The process deadline, from the signal: the process exits by then, whatever still waits. */
const SHUTDOWN_EXIT_MS = 15_000;

/** The longest Sentry flush, when that much time remains. */
const SENTRY_FLUSH_MS = 2_000;

const admitted = new Set<object>();

let drained: (() => void) | undefined;

/**
 * Counts the requests the server admitted and has not answered, so shutdown can let them finish. A request leaves
 * when its raw response closes: that event ends every response once, whether it finished, failed, was hijacked
 * (the assistant stream) or lost its client. Work a handler goes on with after that has its own lifecycle.
 */
export function trackAdmittedRequests(app: FastifyInstance): void {
  app.addHook('onRequest', async (request, reply) => {
    admitted.add(request);
    reply.raw.once('close', () => {
      admitted.delete(request);

      if (admitted.size === 0) drained?.();
    });
  });
}

function requestsDone(): Promise<void> {
  if (admitted.size === 0) return Promise.resolve();

  return new Promise((resolve) => {
    drained = resolve;
  });
}

/** Work of this process that only main() starts: stopped from step 1, awaited in step 4. */
export interface BackgroundWork {
  stopOcrWorker?: () => Promise<void>;
  stopTransferCleanup?: () => void;
  stopAuditRetention?: () => Promise<void>;
  stopEntraSync?: () => void;
  stopTaskReminders?: () => void;
}

let shuttingDown = false;

export async function shutdown(app: FastifyInstance, signal: string, background: BackgroundWork): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  const exitBy = Date.now() + SHUTDOWN_EXIT_MS;
  const remaining = (): number => Math.max(0, exitBy - Date.now());
  // Waits for `work` until the process deadline at most: a stop that hangs (a stuck query) must not hold the exit.
  // Its failure was already reported by its owner; here it only ends the wait.
  const untilExit = (work: Promise<unknown>): Promise<unknown> => Promise.race([work.catch(() => undefined), delay(remaining())]);
  app.log.info(`received ${signal}, shutting down`);
  const indexStopped = stopSweeper();
  const ocrStopped = background.stopOcrWorker?.();
  background.stopTransferCleanup?.();
  const auditStopped = background.stopAuditRetention?.();
  background.stopEntraSync?.();
  background.stopTaskReminders?.();
  const httpClosed = app.close();
  const roomsClosed = closeCollab().then(closingRoomsSaved);
  const finished = Promise.allSettled([requestsDone(), closeEventSockets(), roomsClosed, collab.flushAll()]);
  const inBudget = await Promise.race([finished.then(() => true), delay(SHUTDOWN_BUDGET_MS).then(() => false)]);

  if (!inBudget) {
    app.log.error(`shutdown budget of ${SHUTDOWN_BUDGET_MS} ms ran out; storing the state of unsaved rooms and closing the database connections still in use`);
    await untilExit(Promise.allSettled(unsavedClosingRooms().map((room) => storeUnsavedRoom(room.docName, room.ydoc))));
  }

  stopRoomSaves();

  if (!inBudget) closeHandedOutClients(new Error('server shutdown: the shutdown budget ran out'));
  app.server.closeAllConnections();
  await untilExit(Promise.allSettled([finished, httpClosed, indexStopped, ocrStopped ?? Promise.resolve(), stopTreeSignal(exitBy), auditStopped ?? Promise.resolve()]));
  await untilExit(closePool());
  await closeRedis();
  await untilExit(Promise.allSettled([flushTelemetry(Math.max(1, Math.min(SENTRY_FLUSH_MS, remaining()))), flushSentry(Math.max(1, Math.min(SENTRY_FLUSH_MS, remaining())))]));
  process.exit(0);
}
