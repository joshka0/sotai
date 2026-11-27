/**
 * Optional request tracing (OpenTelemetry). OFF by default: an ordinary instance never contacts anybody. It is
 * switched on by the operator with either of
 *
 *   OTEL_EXPORTER_OTLP_ENDPOINT  base URL of an OTLP/HTTP receiver (spans go to <url>/v1/traces).
 *   SENTRY_DSN                   spans also go to the Sentry OTLP endpoint of that project.
 *
 * and shaped by
 *
 *   SENTRY_TRACES_SAMPLE_RATE    0..1, the share of requests traced (default 0.1; 0 turns tracing off). The browser
 *                                uses the same share (GET /api/auth/state).
 *   SOTAI_RELEASE                service.version: the build (short git sha) the image was built from.
 *   OTEL_SERVICE_NAME            service.name (default "sotai").
 *   SOTAI_SERVICE_NAMESPACE      service.namespace (default "sotai"); tells instances apart in a shared receiver.
 *   SOTAI_RUN_ID                 sotai.run.id: set by a scripted run (e2e/workload) so its spans can be selected.
 *
 * OpenTelemetry owns every server span; Sentry (server/sentry.ts) keeps errors and attaches them to the active span.
 * Never exported: query strings, tokens in paths, headers, cookies, bodies, bound SQL parameters (see scrubSpan and
 * shared/sentryScrub.ts). No trace header leaves the process and none is accepted: no propagator is registered.
 * Must run before fastify, pg and ioredis load (server/instrument.ts).
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { context, SpanStatusCode, TraceFlags, trace } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import { registerInstrumentations } from '@opentelemetry/instrumentation';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { IORedisInstrumentation } from '@opentelemetry/instrumentation-ioredis';
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg';
import { UndiciInstrumentation } from '@opentelemetry/instrumentation-undici';
import { resourceFromAttributes } from '@opentelemetry/resources';
import {
  BatchSpanProcessor,
  ParentBasedSampler,
  TraceIdRatioBasedSampler,
  TracerProvider,
  type ReadableSpan,
  type SpanExporter,
} from '@opentelemetry/sdk-trace';
import type { Attributes } from '@opentelemetry/api';
import type { ExportResult } from '@opentelemetry/core';
import FastifyOtelInstrumentation from '@fastify/otel';
import * as Sentry from '@sentry/node';
import { scrubRecord, scrubText, scrubUrl } from '../shared/sentryScrub.js';

type Env = Record<string, string | undefined>;

const DEFAULT_TRACES_SAMPLE_RATE = 0.1;

/** Maple Local rejects an OTLP request with more than 200 spans. */
const MAX_EXPORT_BATCH = 200;

const EXPORT_TIMEOUT_MS = 5_000;

/** Paths whose requests are never traced: probes and static files. */
const UNTRACED_PATHS = [/^\/api\/health\b/, /^\/(assets|a|files)\//, /^\/(favicon|robots)/, /^\/og\//];

/** 0..1 from text; a missing or unreadable value gives the fallback. */
export function clampRate(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);

  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
}

/** The share of requests traced, server and browser alike. */
export function tracesSampleRate(env: Env = process.env): number {
  return clampRate(env.SENTRY_TRACES_SAMPLE_RATE, DEFAULT_TRACES_SAMPLE_RATE);
}

/** The deployment environment tag shared by spans and error reports. */
export function environmentOf(env: Env = process.env): string {
  return (env.SENTRY_ENVIRONMENT ?? '').trim() || (env.NODE_ENV === 'production' ? 'production' : 'development');
}

/** The release (short git sha), or undefined when the build did not set one. */
export function releaseOf(env: Env = process.env): string | undefined {
  return (env.SENTRY_RELEASE ?? '').trim() || (env.SOTAI_RELEASE ?? '').trim() || undefined;
}

export function untracedPath(rawUrl: string | undefined): boolean {
  const path = scrubUrl(rawUrl ?? '/') ?? '/';

  return UNTRACED_PATHS.some((re) => re.test(path));
}

interface Target {
  url: string;
  headers?: Record<string, string>;
}

/** Where spans go, or an empty list when tracing is off. */
export function telemetryTargets(env: Env = process.env): Target[] {
  if (tracesSampleRate(env) === 0) return [];
  const targets: Target[] = [];
  const base = (env.OTEL_EXPORTER_OTLP_ENDPOINT ?? '').trim();

  if (base) targets.push({ url: `${base.replace(/\/+$/, '')}/v1/traces` });
  const dsn = (env.SENTRY_DSN ?? '').trim();
  const sentry = dsn ? safeSentryEndpoint(dsn) : undefined;

  if (sentry) targets.push(sentry);

  return targets;
}

function safeSentryEndpoint(dsn: string): Target | undefined {
  try {
    return Sentry.getOtlpTracesEndpoint(dsn);
  } catch {
    return undefined;
  }
}

const HEADER_KEY = /^(http\.(request|response)\.header\.|db\.query\.parameter\.)/;

/** The caller's address is personal data; error reports leave it out too (userInfo: false in server/sentry.ts). */
const ADDRESS_KEYS = new Set(['client.address', 'client.port', 'network.peer.address', 'network.peer.port']);

/** @fastify/otel names a hook span after the hook's source text when the hook is anonymous. */
const MAX_NAME = 120;

const TEXT_KEYS = new Set(['exception.message', 'exception.stacktrace', 'db.query.text', 'db.statement']);

function scrubAttributes(attributes: Attributes): Attributes {
  const kept: Attributes = {};

  for (const [key, value] of Object.entries(attributes)) {
    if (HEADER_KEY.test(key) || ADDRESS_KEYS.has(key)) continue;
    kept[key] = TEXT_KEYS.has(key) && typeof value === 'string' ? scrubText(value) : value;
  }

  return (scrubRecord(kept) ?? {}) as Attributes;
}

/** A copy of the span that holds nothing shared/sentryScrub.ts would not let through. */
export function scrubSpan(span: ReadableSpan): ReadableSpan {
  return {
    name: scrubText(span.name).slice(0, MAX_NAME),
    kind: span.kind,
    spanContext: () => span.spanContext(),
    ...(span.parentSpanContext ? { parentSpanContext: span.parentSpanContext } : {}),
    startTime: span.startTime,
    endTime: span.endTime,
    status: span.status.message ? { ...span.status, message: scrubText(span.status.message) } : span.status,
    attributes: scrubAttributes(span.attributes),
    links: span.links,
    events: span.events.map((event) => ({ ...event, ...(event.attributes ? { attributes: scrubAttributes(event.attributes) } : {}) })),
    duration: span.duration,
    ended: span.ended,
    resource: span.resource,
    instrumentationScope: span.instrumentationScope,
    droppedAttributesCount: span.droppedAttributesCount,
    droppedEventsCount: span.droppedEventsCount,
    droppedLinksCount: span.droppedLinksCount,
  };
}

/** Scrubs every span before the wrapped exporter sees it. */
class ScrubbingExporter implements SpanExporter {
  constructor(private readonly inner: SpanExporter) {}
  export(spans: ReadableSpan[], done: (result: ExportResult) => void): void {
    this.inner.export(spans.map(scrubSpan), done);
  }
  shutdown(): Promise<void> {
    return this.inner.shutdown();
  }
  forceFlush(): Promise<void> {
    return this.inner.forceFlush?.() ?? Promise.resolve();
  }
}

let provider: TracerProvider | undefined;

/** True once initTelemetry has switched tracing on in this process. */
export function telemetryEnabled(): boolean {
  return provider !== undefined;
}

/** Starts tracing when a target is configured; otherwise registers and patches nothing. Idempotent. */
export function initTelemetry(env: Env = process.env, exporters?: SpanExporter[]): boolean {
  if (provider) return true;
  const targets = telemetryTargets(env);
  const sinks = exporters ?? targets.map((t) => new OTLPTraceExporter({ url: t.url, headers: t.headers ?? {}, timeoutMillis: EXPORT_TIMEOUT_MS }));

  if (sinks.length === 0) return false;
  const release = releaseOf(env);
  const runId = (env.SOTAI_RUN_ID ?? '').trim();
  provider = new TracerProvider({
    resource: resourceFromAttributes({
      'service.name': (env.OTEL_SERVICE_NAME ?? '').trim() || 'sotai',
      'service.namespace': (env.SOTAI_SERVICE_NAMESPACE ?? '').trim() || 'sotai',
      'deployment.environment': environmentOf(env),
      ...(release ? { 'service.version': release } : {}),
      ...(runId ? { 'sotai.run.id': runId } : {}),
    }),
    sampler: new ParentBasedSampler({ root: new TraceIdRatioBasedSampler(tracesSampleRate(env)) }),
    spanProcessors: sinks.map(
      (sink) => new BatchSpanProcessor({ exporter: new ScrubbingExporter(sink), maxExportBatchSize: MAX_EXPORT_BATCH, maxQueueSize: 2048, exportTimeoutMillis: EXPORT_TIMEOUT_MS }),
    ),
  });
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  trace.setGlobalTracerProvider(provider);
  registerInstrumentations({
    tracerProvider: provider,
    instrumentations: [
      new HttpInstrumentation({
        ignoreIncomingRequestHook: (request) => untracedPath(request.url),
        headersToSpanAttributes: {},
      }),
      new FastifyOtelInstrumentation({
        registerOnInitialization: true,
        ignorePaths: ({ url }) => untracedPath(url),
      }),
      new UndiciInstrumentation(),
      new PgInstrumentation({ requireParentSpan: true, enhancedDatabaseReporting: false, addSqlCommenterCommentToQueries: false }),
      new IORedisInstrumentation({ requireParentSpan: true }),
    ],
  });

  return true;
}

/** Log fields that tie a log line to an exported trace. Empty while tracing is off, outside a span, or in a span the sampler dropped. */
export function logTraceFields(): { trace_id?: string; span_id?: string } {
  if (!provider) return {};
  const ctx = trace.getActiveSpan()?.spanContext();

  if (!ctx || !trace.isSpanContextValid(ctx) || (ctx.traceFlags & TraceFlags.SAMPLED) === 0) return {};

  return { trace_id: ctx.traceId, span_id: ctx.spanId };
}

/**
 * Runs one unit of background work (a job, a sweep, a scheduled run) inside a root span named `name`, so the pg and
 * ioredis spans it causes have a parent and are kept. The span records only its name, duration and outcome
 * (`sotai.unit.outcome`: ok or error), never the error text. While tracing is off it only runs `work`.
 */
export async function withUnitSpan<T>(name: string, work: () => Promise<T>): Promise<T> {
  if (!provider) return work();

  return trace.getTracer('sotai').startActiveSpan(name, { root: true }, async (span) => {
    try {
      const result = await work();
      span.setAttribute('sotai.unit.outcome', 'ok');

      return result;
    } catch (error) {
      span.setAttribute('sotai.unit.outcome', 'error');
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}

/** Sends the spans that have ended, within `timeoutMs`. A no-op while tracing is off. */
export async function flushTelemetry(timeoutMs = 2000): Promise<void> {
  if (!provider) return;
  const done = provider.forceFlush().catch(() => undefined);
  await Promise.race([done, sleep(timeoutMs, undefined, { ref: false })]);
}
