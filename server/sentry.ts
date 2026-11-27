/**
 * Optional error reporting (Sentry). OFF by default: an ordinary instance never contacts anybody, and the public
 * documentation promises exactly that. It is switched on by the operator with
 *
 *   SENTRY_DSN                  the project DSN (a public key, but it is the on-switch). Without it nothing below does anything.
 *   SENTRY_ENVIRONMENT          the environment tag; default "production" when NODE_ENV=production, else "development".
 *   SENTRY_TRACES_SAMPLE_RATE   0..1, the share of requests traced (default 0.1; 0 turns tracing off). Server spans are
 *                               OpenTelemetry's (server/telemetry.ts), which also sends them to this project.
 *   SENTRY_PROFILES             1/true to profile the server process continuously (default off; needs @sentry/profiling-node).
 *   SENTRY_RELEASE              the release name; default SOTAI_RELEASE, which the image build sets to the short git sha.
 *   SENTRY_REPLAY               Session Replay in the browser, all text/inputs/media masked: default on when SENTRY_DSN is set; 0/false/off disables.
 *   SENTRY_REPLAY_ON_ERROR      0..1, the share of sessions with an error whose last minute is sent (default 1).
 *   SENTRY_REPLAY_SESSION_RATE  0..1, the share of whole sessions recorded and sent (default 0: only the error buffer and "Report a problem").
 *
 * The same DSN, environment, release and sample rate are handed to the web app by GET /api/auth/state, which then
 * loads @sentry/react and offers the "Report a problem" dialog (web/src/sentry).
 *
 * Captured: unhandled exceptions and rejections, and requests that end in 5xx, each on the trace of the active
 * OpenTelemetry span. Not captured: the 4xx answers the app
 * gives on purpose (not found, forbidden, validation, rate limits).
 * Never sent: request bodies, cookies, Authorization and other headers, query strings (they carry share and OAuth
 * tokens), page content, titles, search text, e-mail addresses, names. The user is the internal id and nothing else.
 * See shared/sentryScrub.ts for the exact rules. Instrumentation is loaded before the app (server/instrument.ts).
 */
import { subscribe } from 'node:diagnostics_channel';
import { createRequire } from 'node:module';
import * as Sentry from '@sentry/node';
import type { SentryWebConfig } from '../shared/contracts.js';
import { scrubEvent } from '../shared/sentryScrub.js';
import { clampRate, environmentOf, releaseOf, tracesSampleRate } from './telemetry.js';

const OFF_RE = /^(0|false|no|off)$/i;

export interface SentryServerConfig extends SentryWebConfig {
  profiles: boolean;
}

type Env = Record<string, string | undefined>;

type Integration = Extract<NonNullable<Sentry.NodeOptions['integrations']>, unknown[]>[number];

/** The configuration, or undefined when error reporting is not switched on. */
export function sentryConfig(env: Env = process.env): SentryServerConfig | undefined {
  const dsn = (env.SENTRY_DSN ?? '').trim();

  if (!dsn) return undefined;

  try {
    const url = new URL(dsn);

    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
  } catch {
    return undefined;
  }

  const environment = environmentOf(env);
  const release = releaseOf(env);
  const profiles = /^(1|true|yes|on)$/i.test((env.SENTRY_PROFILES ?? '').trim());

  return {
    dsn,
    environment,
    ...(release ? { release } : {}),
    tracesSampleRate: tracesSampleRate(env),
    replay: {
      enabled: !OFF_RE.test((env.SENTRY_REPLAY ?? '').trim()),
      sessionSampleRate: clampRate(env.SENTRY_REPLAY_SESSION_RATE, 0),
      onErrorSampleRate: clampRate(env.SENTRY_REPLAY_ON_ERROR, 1),
    },
    profiles,
  };
}

/** What the browser needs (no server-only switches), or undefined when off. For GET /api/auth/state. */
export function sentryWebConfig(env: Env = process.env): SentryWebConfig | undefined {
  const cfg = sentryConfig(env);

  if (!cfg) return undefined;
  const { profiles: _profiles, ...web } = cfg;

  return web;
}

/** Whether a failed request is worth a report: server faults only. The 4xx answers are the app working as intended. */
export function shouldCaptureStatus(status: number): boolean {
  return status >= 500;
}

function errorStatus(error: unknown, replyStatus: number): number {
  if (replyStatus !== 200) return replyStatus;
  const e = error as { statusCode?: unknown; status?: unknown } | null;
  const raw = Number(e?.statusCode ?? e?.status);

  return raw >= 400 ? raw : 500;
}

/**
 * Fastify publishes every request-handler failure on this channel. Sentry.fastifyIntegration listens here too, but it
 * also installs its own copy of @fastify/otel, which adds the same `opentelemetry` request decorator as ours
 * (server/telemetry.ts) and makes Fastify refuse to start. So we listen ourselves and leave the spans to OpenTelemetry.
 */
const FASTIFY_HANDLER_ERROR = 'tracing:fastify.request.handler:error';

const captured = new WeakSet<object>();

function captureHandlerError(message: unknown): void {
  const { error, request, reply } = message as { error: unknown; request: object; reply: { statusCode: number } };

  if (captured.has(request) || !shouldCaptureStatus(errorStatus(error, reply.statusCode))) return;
  captured.add(request);
  Sentry.captureException(error, { mechanism: { handled: false, type: 'auto.function.fastify' } });
}

/** Errors that mean "the client went away", not "the server broke". */
const IGNORED_ERRORS = [/aborted/i, /ECONNRESET/, /EPIPE/, /socket hang up/i];

let enabled = false;

/** True once initSentry has switched reporting on in this process. */
export function sentryEnabled(): boolean {
  return enabled;
}

/** Loads the optional profiler. A missing or broken native module only turns profiling off. */
function profilingIntegration(): Integration | undefined {
  try {
    const require = createRequire(import.meta.url);
    const mod = require('@sentry/profiling-node') as { nodeProfilingIntegration: () => Integration };

    return mod.nodeProfilingIntegration();
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[sentry] profiling requested but @sentry/profiling-node is unavailable:', err instanceof Error ? err.message : err);

    return undefined;
  }
}

export interface InitOverrides {
  /** Tests inject a transport that records envelopes instead of sending them. */
  transport?: Sentry.NodeOptions['transport'];
}

/** Starts Sentry when SENTRY_DSN is set; otherwise does nothing at all. Idempotent. Returns whether reporting is on. */
export function initSentry(env: Env = process.env, overrides: InitOverrides = {}): boolean {
  if (enabled) return true;
  const cfg = sentryConfig(env);

  if (!cfg) return false;
  const profiler = cfg.profiles ? profilingIntegration() : undefined;
  Sentry.init({
    dsn: cfg.dsn,
    environment: cfg.environment,
    ...(cfg.release ? { release: cfg.release } : {}),
    // No tracesSampleRate: OpenTelemetry owns spans (server/telemetry.ts); Sentry sends errors on their trace.
    ...(profiler ? { profileSessionSampleRate: 1, profileLifecycle: 'manual' as const } : {}),
    // Collect only what the scrubber below would let through anyway; the user id is set by hand (setSentryUser).
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    },
    maxBreadcrumbs: 30,
    // Our own outgoing calls (git hosts, S3, AI providers) must stay untouched: no trace headers to third parties.
    tracePropagationTargets: [],
    ignoreErrors: IGNORED_ERRORS,
    // Our versions replace the defaults of the same name. The default Fastify integration is dropped: see FASTIFY_HANDLER_ERROR.
    integrations: (defaults) => {
      const ours = [
        Sentry.httpIntegration({ maxRequestBodySize: 'none', breadcrumbs: false, sessions: false, tracePropagation: false }),
        Sentry.nativeNodeFetchIntegration({ breadcrumbs: false }),
        Sentry.openTelemetryIntegration(),
        ...(profiler ? [profiler] : []),
      ];

      return [...defaults.filter((d) => d.name !== 'Fastify' && !ours.some((o) => o.name === d.name)), ...ours];
    },
    beforeSend: (event) => scrubEvent(event),
    beforeBreadcrumb: (crumb) => (crumb.category === 'console' ? null : crumb),
    ...(overrides.transport ? { transport: overrides.transport } : {}),
  });
  subscribe(FASTIFY_HANDLER_ERROR, captureHandlerError);
  // Feedback events skip beforeSend; the processor covers every event type.
  Sentry.addEventProcessor((event) => scrubEvent(event));

  if (profiler) Sentry.profiler.startProfiler();
  enabled = true;

  return true;
}

/** Tags the current request's events with the signed-in user's id. No e-mail, no name. A no-op while reporting is off. */
export function setSentryUser(userId: string | undefined): void {
  if (!enabled) return;
  Sentry.setUser(userId ? { id: userId } : null);
}

/** Sends an error the code handled itself but wants to know about. A no-op while reporting is off. */
export function captureServerException(err: unknown): void {
  if (enabled) Sentry.captureException(err);
}

/** Waits (at most `timeoutMs`) for queued events to leave, so a restart does not eat the last error. */
export async function flushSentry(timeoutMs = 2000): Promise<void> {
  if (!enabled) return;
  await Sentry.flush(timeoutMs).catch(() => false);
}

/** For tests: leaves the "on" state and closes the client. */
export async function __resetSentryForTests(): Promise<void> {
  if (enabled) await Sentry.close(0).catch(() => false);
  enabled = false;
}
