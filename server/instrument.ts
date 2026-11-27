/**
 * Imported FIRST by server/index.ts: tracing and error reporting must start before the app's own modules (fastify,
 * pg, ioredis) load, or their instrumentation cannot see them. With no OTEL_EXPORTER_OTLP_ENDPOINT and no SENTRY_DSN
 * this does nothing.
 */
import { loadEnv } from './env.js';
import { initTelemetry } from './telemetry.js';
import { initSentry } from './sentry.js';

loadEnv();

initTelemetry();

initSentry();
