import { EXPECTED_PRINCIPAL_QUERY, EXPECTED_PRINCIPAL_CLOSE_CODE } from '@shared/expectedPrincipal';
import { capturePrincipal } from '../expectedPrincipal';
import { captureSession, isCurrentSession, signalUnauthorized } from '../fk/session/unauthorized';
import type { NotificationSocketEvent } from '@shared/contracts';
import { Option, Schema } from 'effect';
import { EventFrame } from '../fk/events/frame';

/**
 * The client half of the `/events` socket (round 31) — a subscription PER
 * USER: the Foldkit session owns one socket per private application lifetime.
 *
 * Authorization is the cookie: a raw WebSocket carries the same-origin
 * `Cookie` by itself, like `/collab`, so there is no separate token here. The
 * URL is built the same way as for collab in routes/PageContent.tsx: the same
 * host, ws/wss by protocol.
 *
 * Reconnection is in the style of assistant/stream.ts: a growing pause (1.5 s,
 * 3 s, 5 s, then 10 s) and no attempts to "wait for" a particular event. There
 * is one difference: the agent's stream catches up on what it missed by `seq`,
 * and here there are no numbers, so after EVERY reopening `onReopen` is called
 * — "re-read the feed", because anything could have happened in it during the
 * break. The first opening does not do this: the feed has just been loaded by
 * the GET /api/notifications request itself.
 */

const RECONNECT_DELAYS_MS = [1500, 3000, 5000, 10_000];
const socketClosed = (socket: WebSocket): boolean => socket.readyState === WebSocket.CLOSED;

export interface SubscribeNotificationsOptions {
  /** A `ping` frame does not reach here — it only keeps the connection alive. */
  onEvent: (event: Exclude<NotificationSocketEvent, { type: 'ping' }>) => void;
  /** The socket opened AGAIN (after a break) — the fallback path: re-read the feed. */
  onReopen?: () => void;
  onUnauthorized?: () => void;
  signal: AbortSignal;
}

/** ws/wss on the same host — separate, so that a test can check the address without opening a socket. */
export function notificationsSocketUrl(expected = capturePrincipal()): string {
  const url = new URL(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/events`);
  url.searchParams.set(EXPECTED_PRINCIPAL_QUERY, expected);
  return url.href;
}

/**
 * Keeps the socket open until `signal` is aborted. Resolves after the last
 * socket closes and the reconnect timer is removed.
 */
export function subscribeNotifications({ onEvent, onReopen, onUnauthorized, signal }: SubscribeNotificationsOptions): Promise<void> {
  // An environment without WebSocket (SSR, a test without a stub) — the feed
  // simply stays on the request + refetch on focus, deliberately not a failure.
  if (typeof WebSocket === 'undefined' || signal.aborted) return Promise.resolve();

  const stamp = captureSession();
  const url = notificationsSocketUrl();
  let attempt = 0;
  let everOpened = false;
  let socket: WebSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let finished = () => {};
  const closed = new Promise<void>(resolve => { finished = resolve; });

  function scheduleReconnect(): void {
    if (signal.aborted || (stamp !== null && !isCurrentSession(stamp)) || timer !== null) return;
    const delay = RECONNECT_DELAYS_MS[Math.min(attempt, RECONNECT_DELAYS_MS.length - 1)];
    attempt += 1;
    timer = setTimeout(() => {
      timer = null;
      connect();
    }, delay);
  }

  function connect(): void {
    if (signal.aborted || (stamp !== null && !isCurrentSession(stamp))) return;
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      // Even the constructor can throw (mixed content, for example) — that is
      // also just "did not work now", so the next attempt follows the pause.
      scheduleReconnect();
      return;
    }
    socket = ws;

    ws.onopen = () => {
      if (signal.aborted || socket !== ws) return;
      attempt = 0;
      if (everOpened) onReopen?.();
      everOpened = true;
    };

    ws.onmessage = (event: MessageEvent) => {
      if (signal.aborted || socket !== ws) return;
      let parsed: unknown;
      try {
        parsed = JSON.parse(String(event.data));
      } catch {
        return; // garbage in a frame must not break the subscription
      }
      const frame = Option.getOrNull(Schema.decodeUnknownOption(EventFrame)(parsed));
      if (!frame || frame.type === 'ping') return;
      onEvent(frame);
    };

    // An error is always followed by `close`, so reconnection is scheduled by
    // it — otherwise one break would produce two attempts.
    ws.onerror = () => undefined;
    ws.onclose = (event) => {
      if (signal.aborted || socket !== ws) return;
      socket = null;
      if (event?.code === EXPECTED_PRINCIPAL_CLOSE_CODE) { signalUnauthorized(stamp); return; }
      if (event?.code === 4401 && onUnauthorized) { onUnauthorized(); return; }
      scheduleReconnect();
    };
  }

  signal.addEventListener(
    'abort',
    () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      const open = socket;
      socket = null;
      if (!open || socketClosed(open)) { finished(); return; }
      open.onopen = open.onmessage = open.onerror = null;
      open.onclose = () => { open.onclose = null; finished(); };
      try {
        open.close();
        if (socketClosed(open)) { open.onclose = null; finished(); }
      } catch (error) {
        // eslint-disable-next-line no-console
        console.warn('[notifications] could not close the events socket:', error);
      }
    },
    { once: true },
  );

  connect();
  return closed;
}
