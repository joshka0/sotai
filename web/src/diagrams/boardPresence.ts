import type { Awareness } from 'y-protocols/awareness';
import type { BoardAnonUser, BoardCollabSession } from './boardRoom';

/**
 * What a board publishes about its pointer. `tool` and `button` are what
 * Excalidraw needs to draw a peer's LASER trail rather than a plain cursor —
 * the owner's report (15.09: "this thing works without sockets", pointing at the laser
 * tool) came from publishing only x/y and hardcoding every peer to `tool:
 * 'pointer'` on the receiving side, so the trail never left the tab. Kept in
 * the same `cursor` awareness field: a peer on an older build still finds its
 * x/y there and simply ignores the rest.
 */
export interface BoardPointer {
  x: number;
  y: number;
  tool: 'pointer' | 'laser';
  button: 'up' | 'down';
}

export interface BoardPeer {
  clientId: number;
  user: BoardAnonUser;
  cursor: BoardPointer | null;
}

interface BoardAwarenessRecord {
  user?: Partial<BoardAnonUser>;
  cursor?: Partial<BoardPointer> | null;
}

const FALLBACK_USER: BoardAnonUser = { name: 'Someone', color: '#868e96', colorLight: '#868e9633' };

export function readBoardPeers(awareness: Awareness): BoardPeer[] {
  const out: BoardPeer[] = [];

  for (const [clientId, raw] of awareness.getStates()) {
    if (clientId === awareness.clientID) continue;

    if (!raw || typeof raw !== 'object') continue;
    const record = raw as BoardAwarenessRecord;
    const u = record.user;

    const user: BoardAnonUser =
      u && typeof u.name === 'string' && typeof u.color === 'string'
        ? { name: u.name, color: u.color, colorLight: typeof u.colorLight === 'string' ? u.colorLight : `${u.color}33`,
            ...(typeof u.id === 'string' ? { id: u.id } : {}),
            ...(typeof u.username === 'string' ? { username: u.username } : {}) }
        : FALLBACK_USER;

    const cursor: BoardPointer | null =
      record.cursor && typeof record.cursor.x === 'number' && Number.isFinite(record.cursor.x) &&
      typeof record.cursor.y === 'number' && Number.isFinite(record.cursor.y)
        ? {
            x: record.cursor.x,
            y: record.cursor.y,
            // Defensive defaults: an older peer publishes x/y only.
            tool: record.cursor.tool === 'laser' ? 'laser' : 'pointer',
            button: record.cursor.button === 'down' ? 'down' : 'up',
          }
        : null;

    out.push({ clientId, user, cursor });
  }

  out.sort((a, b) => a.clientId - b.clientId);

  return out;
}

/** Publishes this tab's current pointer position — call from Excalidraw's onPointerUpdate. Pass `null` to clear (e.g. the pointer leaving the canvas). */
export function publishBoardPointer(session: BoardCollabSession, cursor: BoardPointer | null): void {
  session.awareness.setLocalStateField('cursor', cursor);
}

/** Same interval the official multiplayer client throttles cursor broadcasts to (CURSOR_SYNC_TIMEOUT). */
export const CURSOR_SYNC_TIMEOUT_MS = 33;

/**
 * Wraps publishBoardPointer in a trailing-edge throttle: Excalidraw's own
 * onPointerUpdate fires on every raw pointermove, and broadcasting each of
 * those as its own awareness update turns "see a peer's cursor" into a
 * firehose competing with real scene traffic for the same socket — one of
 * the contributors to the "everything jumps" symptom this round fixes. At most one
 * publish per `intervalMs`, but the LAST position within a throttled window
 * always lands eventually (never silently dropped) — call `cancel()` on
 * teardown (session change/unmount) so a stale trailing call can't fire after
 * the session it closes over is gone.
 */
export function throttledPointerPublisher(
  session: BoardCollabSession,
  intervalMs: number = CURSOR_SYNC_TIMEOUT_MS,
): { publish: (cursor: BoardPointer | null) => void; cancel: () => void } {
  let lastSent = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: BoardPointer | null = null;

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  return {
    publish(cursor) {
      pending = cursor;
      const now = Date.now();
      const elapsed = now - lastSent;

      if (elapsed >= intervalMs) {
        clearTimer();
        lastSent = now;
        publishBoardPointer(session, cursor);

        return;
      }

      if (timer === null) {
        timer = setTimeout(() => {
          timer = null;
          lastSent = Date.now();
          publishBoardPointer(session, pending);
        }, intervalMs - elapsed);
      }
    },
    cancel: clearTimer,
  };
}
