/**
 * The HTTP surface of the shared page timer (server/pageTimer.ts explains the
 * mechanism). Registered in the protected scope.
 *
 *   GET  /api/pages/:id/timer          viewer+ on the page      -> PageTimerResponse
 *   POST /api/pages/:id/timer          editor+ on the page, cookie or write-scope PAT
 *                                      body PageTimerActionBody -> PageTimerResponse
 *   GET  /api/spaces/:space/timer      viewer+ on the space     -> PageTimerResponse   (a folder listing — the space home is an ordinary page)
 *   POST /api/spaces/:space/timer      editor+ on the space     -> PageTimerResponse
 *
 * Anyone who can read the page may SEE its timer; only an editor may change
 * it. After a change the new state is sent over the `/events` socket to the
 * open sessions that can read the page: first the cheap question (may this
 * session read the SPACE — one query for all of them), then, for a page timer,
 * the page's own access list for each of those. A reader who cannot open a
 * restricted page therefore never learns that it has a timer.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { pageTimerActionBodySchema, SPACE_TIMER_KEY_PREFIX, type PageTimerResponse, type PageTimerState } from '../shared/contracts.js';
import * as session from './auth/session.js';
import { tooManyRequests, HttpError } from './errors.js';
import * as audience from './notifications/audience.js';
import * as notificationSocket from './notifications/socket.js';
import { applyTimerAction, currentRev, readTimer, timersStartedBy, type StoredTimer } from './pageTimer.js';
import { findUserById } from './auth/store.js';
import { requireEntry } from './storage.js';
import { rateLimited } from './rateLimit.js';
import type { PageIndexEntry } from './storage.js';
import { parseBody } from './validate.js';

/** A person starting and stopping timers does a handful of actions a minute; this stops a script, not a meeting. */
const ACTIONS_PER_MINUTE = 60;

export const spaceTimerKey = (space: string): string => `${SPACE_TIMER_KEY_PREFIX}${space}`;

/** Sends the state of `key` to every open session that may read the page (or, without `entry`, the space). Never throws. */
export async function fanOutTimer(args: { key: string; space: string; entry?: PageIndexEntry; timer: StoredTimer | null; rev: number }): Promise<void> {
  const { key, space, entry, timer, rev } = args;

  try {
    let allowed = await audience.sessionsThatCanReadSpace(space);

    if (allowed.size === 0) return;

    if (entry) {
      allowed = await audience.sessionsThatCanReadPage(entry, allowed);

      if (allowed.size === 0) return;
    }

    notificationSocket.sendToSessions(allowed, { type: 'timer', key, timer: await timerForClient(timer), rev, serverNow: Date.now() });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(`[page-timer] could not fan out a change of "${key}": ${(err as Error).message}`);
  }
}

function mayWrite(request: FastifyRequest): boolean {
  return request.tokenScopes === undefined || request.tokenScopes.includes('write');
}

async function timerForClient(timer: StoredTimer | null): Promise<PageTimerState | null> {
  if (!timer) return null;
  const { startedByUserId, ...state } = timer;
  const user = await findUserById(startedByUserId);

  return { ...state, startedByName: user?.name ?? 'Former member' };
}

async function respond(timer: StoredTimer | null, canControl: boolean, rev = currentRev()): Promise<PageTimerResponse> {
  return { timer: await timerForClient(timer), rev, serverNow: Date.now(), canControl };
}

export async function refreshRemovedUserTimers(userId: string): Promise<void> {
  for (const change of timersStartedBy(userId)) {
    try {
      if (change.key.startsWith(SPACE_TIMER_KEY_PREFIX)) {
        await fanOutTimer({ ...change, space: change.key.slice(SPACE_TIMER_KEY_PREFIX.length) });
      } else {
        const entry = await requireEntry(change.key);
        await fanOutTimer({ ...change, space: entry.space, entry });
      }
    } catch (error) {
      if (!(error instanceof HttpError && error.status === 404)) {
        console.warn('[page-timer] could not refresh removed starter', { key: change.key });
      }
    }
  }
}

export function registerPageTimerRoutes(app: FastifyInstance): void {
  app.get('/api/pages/:id/timer', async (request) => {
    const { id } = request.params as { id: string };
    const entry = await session.requirePageRole(request, id, 'viewer');
    const role = await session.effectivePageRole(request.authUser!, entry);

    return respond(readTimer(id), session.roleAtLeast(role, 'editor') && mayWrite(request));
  });

  app.post('/api/pages/:id/timer', async (request) => {
    const { id } = request.params as { id: string };
    const body = parseBody(pageTimerActionBodySchema, request.body);
    const entry = await session.requirePageRole(request, id, 'editor');
    session.requireWriteScope(request);
    const user = request.authUser!;

    if (rateLimited('page-timer', user.id, ACTIONS_PER_MINUTE, 60_000)) throw tooManyRequests('too many timer actions, wait a moment');
    const change = applyTimerAction(id, body, user.id);

    if (change.changed) void fanOutTimer({ key: id, space: entry.space, entry, timer: change.timer, rev: change.rev });

    return respond(change.timer, true, change.rev);
  });

  app.get('/api/spaces/:space/timer', async (request) => {
    const { space } = request.params as { space: string };
    const role = await session.requireSpaceRole(request, space, 'viewer');

    return respond(readTimer(spaceTimerKey(space)), session.roleAtLeast(role, 'editor') && mayWrite(request));
  });

  app.post('/api/spaces/:space/timer', async (request) => {
    const { space } = request.params as { space: string };
    const body = parseBody(pageTimerActionBodySchema, request.body);
    await session.requireSpaceRole(request, space, 'editor');
    session.requireWriteScope(request);
    const user = request.authUser!;

    if (rateLimited('page-timer', user.id, ACTIONS_PER_MINUTE, 60_000)) throw tooManyRequests('too many timer actions, wait a moment');
    const key = spaceTimerKey(space);
    const change = applyTimerAction(key, body, user.id);

    if (change.changed) void fanOutTimer({ key, space, timer: change.timer, rev: change.rev });

    return respond(change.timer, true, change.rev);
  });
}
