
import type { Client, Notification } from 'pg';
import { setTimeout as delay } from 'node:timers/promises';
import * as authStore from './auth/store.js';
import { closeConnection, newListenClient, query } from './db/pool.js';
import * as notificationSocket from './notifications/socket.js';
import * as propertiesSignal from './propertiesSignal.js';

/** The NOTIFY channel the triggers in migration 031 write to. */
export const TREE_SIGNAL_CHANNEL = 'sotai_tree_changed';

/**
 * The production timings. Exported so the tests (and anything that wants the
 * same behaviour) take their numbers from one place.
 */
export const COALESCER_DEFAULTS = {
  /** A calm space: a change is flushed this long after the last note of its burst. */
  quietMs: 250,
  /** A space that flushed less than `calmMs` ago is "in a run": the quiet window is longer, so the next burst's notes join ONE flush. */
  busyQuietMs: 1200,
  /** A calm space's first burst never waits longer than this for its first flush, however dense it is. */
  maxWaitMs: 5000,
  /** Progress flushes of a burst that does not go quiet: at least this long after the previous flush, then double, up to `maxGapMs`. */
  minGapMs: 2000,
  maxGapMs: 10_000,
  /** No flush for this long ends a run (the space is calm again: 0.25 s quiet window, pacing starts over). Longer than `maxGapMs`, so a paced run never looks calm in between. */
  calmMs: 15_000,
} as const;

const HEARTBEAT_MS = 30_000;

const HEARTBEAT_TIMEOUT_MS = 10_000;

const RECONNECT_DELAYS_MS = [1000, 2000, 5000, 10_000, 30_000];

export interface CoalescerOptions {
  /** See COALESCER_DEFAULTS for what each number means. `busyQuietMs` and below default to "off". */
  quietMs: number;
  maxWaitMs: number;
  busyQuietMs?: number;
  minGapMs?: number;
  maxGapMs?: number;
  calmMs?: number;
  onFlush: (key: string) => void;
}

export interface Coalescer {
  note(key: string): void;
  cancelAll(): void;
}

/**
 * Per-key coalescing (see the header, point 3, for the promises it keeps).
 * Every note recomputes when the key is due and replaces its timer:
 *
 *   due = min( lastNote + quiet,                 // the burst went quiet -> flush, whatever the pacing says
 *              progress )                         // a burst that does not -> flush on the paced schedule
 *   quiet    = the key flushed < calmMs ago ? busyQuietMs : quietMs
 *   progress = the key flushed < calmMs ago ? max(lastFlush + gap(run length), firstNote + quietMs)
 *                                           : firstNote + maxWaitMs
 *
 * Keys do not delay each other.
 */
export function createCoalescer(options: CoalescerOptions): Coalescer {
  const { quietMs, maxWaitMs, busyQuietMs = quietMs, minGapMs = 0, maxGapMs = 0, calmMs = 0, onFlush } = options;
  const pending = new Map<string, { firstAt: number; timer: ReturnType<typeof setTimeout> }>();
  /** The last flush per key and how many flushes in a row (each less than `calmMs` after the one before) the current run has had, that one included. */
  const history = new Map<string, { lastFlushAt: number; count: number }>();

  function gapAfter(count: number): number {
    if (minGapMs <= 0) return 0;

    return Math.min(minGapMs * 2 ** (count - 1), Math.max(maxGapMs, minGapMs));
  }

  function fire(key: string): void {
    pending.delete(key);
    const now = Date.now();
    const last = history.get(key);
    history.set(key, { lastFlushAt: now, count: last && now - last.lastFlushAt < calmMs ? last.count + 1 : 1 });
    onFlush(key);
  }

  return {
    note(key) {
      const now = Date.now();
      const existing = pending.get(key);

      if (existing) clearTimeout(existing.timer);
      const firstAt = existing?.firstAt ?? now;
      const last = history.get(key);
      const busy = last !== undefined && now - last.lastFlushAt < calmMs;
      const quietDue = now + (busy ? busyQuietMs : quietMs);
      // Never earlier than a calm quiet window after the burst's FIRST note, so a flush that is already "due" does not fire on a lone note's heels.
      const progressDue = busy ? Math.max(last.lastFlushAt + gapAfter(last.count), firstAt + quietMs) : firstAt + maxWaitMs;
      const timer = setTimeout(() => fire(key), Math.max(0, Math.min(quietDue, progressDue) - now));
      // A pending flush must not keep the process alive by itself.
      timer.unref?.();
      pending.set(key, { firstAt, timer });
    },
    cancelAll() {
      for (const entry of pending.values()) clearTimeout(entry.timer);
      pending.clear();
      history.clear();
    },
  };
}

export type TreeSignalOptions = Partial<Omit<CoalescerOptions, 'onFlush'>> & {
  /** The timings of the page-properties signal (propertiesSignal.ts), which rides the same LISTEN connection. */
  properties?: Partial<Omit<CoalescerOptions, 'onFlush'>>;
};

interface Running {
  coalescer: Coalescer;
  /** Per space, for propertiesSignal.ts (the page ids themselves wait there). */
  propertiesCoalescer: Coalescer;
  client: Client | null;
  schema: string;
  stopped: boolean;
  everConnected: boolean;
  attempt: number;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  heartbeatTimer: ReturnType<typeof setInterval> | null;
  versions: Map<string, number>;
}

let running: Running | null = null;

/** Tells the readers of `space` that its tree changed; the one and only fan-out. */
async function flush(state: Running, space: string): Promise<void> {
  try {
    const tokens = notificationSocket.openSessionTokens();

    if (tokens.length === 0) return;
    const allowed = await authStore.sessionsThatCanReadSpace(space, tokens);

    if (allowed.size === 0 || state.stopped) return;
    const v = (state.versions.get(space) ?? 0) + 1;
    state.versions.set(space, v);
    notificationSocket.sendToSessions(allowed, { type: 'tree', space, v });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(`[tree-signal] could not fan out a change of "${space}": ${(err as Error).message}`);
  }
}

function onNotification(state: Running, message: Notification): void {
  if (message.channel === propertiesSignal.PROPERTIES_SIGNAL_CHANNEL) {
    onPropertiesNotification(state, message);

    return;
  }

  if (message.channel !== TREE_SIGNAL_CHANNEL || !message.payload) return;
  let parsed: unknown;

  try {
    parsed = JSON.parse(message.payload);
  } catch {
    return; // not ours, or garbage: a signal must never throw into the pg client
  }

  if (typeof parsed !== 'object' || parsed === null) return;
  const { schema, space } = parsed as { schema?: unknown; space?: unknown };

  if (typeof schema !== 'string' || typeof space !== 'string' || schema !== state.schema) return;
  state.coalescer.note(space);
}

/** `{schema, space, id}` from migration 049: the page id waits in propertiesSignal, the space is coalesced here. */
function onPropertiesNotification(state: Running, message: Notification): void {
  if (!message.payload) return;
  let parsed: unknown;

  try {
    parsed = JSON.parse(message.payload);
  } catch {
    return;
  }

  if (typeof parsed !== 'object' || parsed === null) return;
  const { schema, space, id } = parsed as { schema?: unknown; space?: unknown; id?: unknown };

  if (typeof schema !== 'string' || typeof space !== 'string' || typeof id !== 'string' || schema !== state.schema) return;
  propertiesSignal.recordChange(space, id);
  state.propertiesCoalescer.note(space);
}

function scheduleReconnect(state: Running): void {
  if (state.stopped || state.reconnectTimer) return;
  const delay = RECONNECT_DELAYS_MS[Math.min(state.attempt, RECONNECT_DELAYS_MS.length - 1)];
  state.attempt += 1;
  state.reconnectTimer = setTimeout(() => {
    state.reconnectTimer = null;
    void connect(state);
  }, delay);
  state.reconnectTimer.unref?.();
}

function dropClient(state: Running, client: Client): void {
  if (state.client !== client) return;
  state.client = null;

  if (state.heartbeatTimer) {
    clearInterval(state.heartbeatTimer);
    state.heartbeatTimer = null;
  }

  client.removeAllListeners();
  // Late errors of a half-dead socket must not become an unhandled 'error' event.
  client.on('error', () => undefined);
  void client.end().catch(() => undefined);
  scheduleReconnect(state);
}

/** After a gap nobody replays what was missed: note every space once; the coalescer and the client do the rest. */
async function resync(state: Running): Promise<void> {
  try {
    const rows = await query<{ slug: string }>('SELECT slug FROM spaces');

    for (const row of rows) {
      state.coalescer.note(row.slug);
      propertiesSignal.recordSpace(row.slug);
      state.propertiesCoalescer.note(row.slug);
    }
  } catch {
    // The database is not answering either; the next successful connect resyncs again.
  }
}

async function connect(state: Running): Promise<void> {
  if (state.stopped) return;
  const client = newListenClient();
  client.on('notification', (message) => onNotification(state, message));
  client.on('error', (err) => {
    // eslint-disable-next-line no-console
    if (state.client === client) console.warn(`[tree-signal] listen connection error: ${err.message}`);
    dropClient(state, client);
  });
  client.on('end', () => dropClient(state, client));

  try {
    await client.connect();
    const { rows } = await client.query<{ schema: string }>('SELECT current_schema() AS schema');
    state.schema = rows[0].schema;
    await client.query(`LISTEN ${TREE_SIGNAL_CHANNEL}`);
    await client.query(`LISTEN ${propertiesSignal.PROPERTIES_SIGNAL_CHANNEL}`);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(`[tree-signal] cannot listen yet, the sidebar falls back to refetch on focus and the poll: ${(err as Error).message}`);
    state.client = client;
    dropClient(state, client);

    return;
  }

  if (state.stopped) {
    client.removeAllListeners();
    void client.end().catch(() => undefined);

    return;
  }

  state.client = client;
  state.attempt = 0;
  const reconnected = state.everConnected;
  state.everConnected = true;

  // A connection that died without a FIN (a proxy, a sleeping VM) is found by asking it something.
  state.heartbeatTimer = setInterval(() => {
    let timeout: ReturnType<typeof setTimeout> | undefined;

    const dead = new Promise<never>((_resolve, reject) => {
      timeout = setTimeout(() => reject(new Error('heartbeat timed out')), HEARTBEAT_TIMEOUT_MS);
    });

    Promise.race([client.query('SELECT 1'), dead])
      .catch(() => dropClient(state, client))
      .finally(() => clearTimeout(timeout));
  }, HEARTBEAT_MS);
  state.heartbeatTimer.unref?.();

  if (reconnected) await resync(state);
}

/**
 * Starts listening. Resolves once the first attempt has finished — LISTEN is
 * active if it worked; if it did not, a warning was logged and retries are
 * scheduled (never throws: the sidebar still has its fallbacks).
 */
export async function startTreeSignal(options: TreeSignalOptions = {}): Promise<void> {
  if (running) return;
  const { properties: propertiesOptions, ...treeOptions } = options;

  const state: Running = {
    coalescer: createCoalescer({
      ...COALESCER_DEFAULTS,
      ...treeOptions,
      onFlush: (space) => void flush(state, space),
    }),
    propertiesCoalescer: createCoalescer({
      ...propertiesSignal.PROPERTIES_COALESCER_DEFAULTS,
      ...propertiesOptions,
      onFlush: (space) => {
        if (!state.stopped) void propertiesSignal.flushSpace(space);
      },
    }),
    client: null,
    schema: 'public',
    stopped: false,
    everConnected: false,
    attempt: 0,
    reconnectTimer: null,
    heartbeatTimer: null,
    versions: new Map(),
  };

  running = state;
  await connect(state);
}

/**
 * Stops the listener. Given `by` (shutdown's process deadline, epoch ms), the LISTEN connection that has not ended by
 * then is closed at once: a server that does not answer must not hold the exit.
 */
export async function stopTreeSignal(by?: number): Promise<void> {
  const state = running;

  if (!state) return;
  running = null;
  state.stopped = true;
  state.coalescer.cancelAll();
  state.propertiesCoalescer.cancelAll();
  propertiesSignal.clearPending();

  if (state.reconnectTimer) clearTimeout(state.reconnectTimer);

  if (state.heartbeatTimer) clearInterval(state.heartbeatTimer);
  const client = state.client;
  state.client = null;

  if (client) {
    client.removeAllListeners();
    client.on('error', () => undefined);
    const ended = client.end().then(() => true, () => true);

    if (by === undefined) {
      await ended;

      return;
    }

    const pause = new AbortController();
    const inTime = await Promise.race([ended, delay(Math.max(0, by - Date.now()), false, { signal: pause.signal })]);
    pause.abort();

    if (!inTime) closeConnection(client, new Error('server shutdown: the LISTEN connection did not end in time'));
  }
}
