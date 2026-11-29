import { z } from 'zod';

// ---------- the shared page timer ----------
// A countdown that belongs to a PAGE (or to a folder listing of a space): everybody who has
// that page open sees the same one. Server-authoritative, in memory, never in
// the page file / git / Yjs / audit (server/pageTimer.ts explains the whole
// mechanism). The wire speaks in SERVER epoch milliseconds so that every
// client can correct for its own clock (`serverNow` rides on each response and
// frame) and all of them reach 00:00 together.

/** The longest a timer may run or be topped up to — 3 hours. */
export const PAGE_TIMER_MAX_MS = 180 * 60_000;

/** The shortest custom timer. */
export const PAGE_TIMER_MIN_MS = 1000;

/** How long a timer that has run out stays visible before it clears itself (server prunes it, clients stop showing it). */
export const PAGE_TIMER_FINISHED_LINGER_MS = 5 * 60_000;

/** `key` of a timer: the page id, or `space:<slug>` for the timer of a folder listing of a space. */
export const SPACE_TIMER_KEY_PREFIX = 'space:';

export interface PageTimerState {
  /** The length the timer was started with (grows with «+1 min») — for a progress display. */
  durationMs: number;
  /** Server epoch ms the countdown reaches zero; null while paused. */
  endsAt: number | null;
  /** The time left, frozen, while paused; null while running. */
  pausedRemainingMs: number | null;
  /** Display name of the person who started it (never an id or an e-mail). */
  startedByName: string;
  /** Server epoch ms of the last change. */
  updatedAt: number;
}

/**
 * GET/POST /api/pages/:id/timer and /api/spaces/:space/timer. `rev` is a
 * per-process counter that only grows: a response or frame older than what a
 * client already holds is dropped (two quick clicks can fan out out of order).
 */
export interface PageTimerResponse {
  timer: PageTimerState | null;
  rev: number;
  serverNow: number;
  /** The caller may start/pause/reset (editor+ on the page, and not a read-only token). */
  canControl: boolean;
}

export const pageTimerActionBodySchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('start'), durationMs: z.number().int().min(PAGE_TIMER_MIN_MS).max(PAGE_TIMER_MAX_MS) }),
  z.object({ action: z.literal('pause') }),
  z.object({ action: z.literal('resume') }),
  z.object({ action: z.literal('add'), ms: z.number().int().min(PAGE_TIMER_MIN_MS).max(PAGE_TIMER_MAX_MS) }),
  z.object({ action: z.literal('reset') }),
]);

export type PageTimerActionBody = z.infer<typeof pageTimerActionBodySchema>;
