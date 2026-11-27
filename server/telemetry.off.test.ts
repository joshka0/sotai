/**
 * An ordinary instance contacts nobody (FAILURE-LIST T1), and a sample rate of 0 switches tracing off (T11).
 * This file never starts tracing: it proves that an unconfigured process stays untouched. Tracing that is on
 * lives in telemetry*.test.ts, one file each, because the tracer provider is global to the process.
 */
import http from 'node:http';
import { describe, expect, it } from 'vitest';
import { trace } from '@opentelemetry/api';
import * as Sentry from '@sentry/node';
import { initTelemetry, telemetryEnabled, telemetryTargets } from './telemetry.js';

const SENTRY_DSN = 'https://abc123@o1.ingest.de.sentry.io/42';

describe('tracing that is not switched on', () => {
  it('registers no provider and patches no module when neither OTLP endpoint nor DSN is set', () => {
    expect(initTelemetry({})).toBe(false);
    expect(telemetryEnabled()).toBe(false);
    expect(trace.getTracer('probe').startSpan('probe').isRecording()).toBe(false);
    // @opentelemetry/instrumentation-http would mark the server's emit as wrapped.
    expect((http.Server.prototype.emit as { __wrapped?: boolean }).__wrapped).toBeUndefined();
  });

  it.each([
    ['a run id alone', { SOTAI_RUN_ID: 'run-1', SOTAI_RELEASE: '0f425d6a1b2c' }],
    ['a blank endpoint', { OTEL_EXPORTER_OTLP_ENDPOINT: '   ' }],
    ['a DSN that is not a URL', { SENTRY_DSN: 'not-a-dsn' }],
    ['a sample rate with no target', { SENTRY_TRACES_SAMPLE_RATE: '1' }],
  ])('has no export target for %s', (_name, env) => {
    expect(telemetryTargets(env)).toEqual([]);
    expect(initTelemetry(env)).toBe(false);
    expect(telemetryEnabled()).toBe(false);
  });

  it.each([
    ['the OTLP endpoint', { OTEL_EXPORTER_OTLP_ENDPOINT: 'http://otel.example.com:4318' }],
    ['the Sentry DSN', { SENTRY_DSN }],
    ['both', { OTEL_EXPORTER_OTLP_ENDPOINT: 'http://otel.example.com:4318', SENTRY_DSN }],
  ])('exports nothing when the sample rate is 0, whatever sets %s', (_name, target) => {
    const env = { ...target, SENTRY_TRACES_SAMPLE_RATE: '0' };
    expect(telemetryTargets(env)).toEqual([]);
    expect(initTelemetry(env)).toBe(false);
    expect(telemetryEnabled()).toBe(false);
    expect(trace.getTracer('probe').startSpan('probe').isRecording()).toBe(false);
  });
});

describe('telemetryTargets', () => {
  it('sends spans to <endpoint>/v1/traces, and to the Sentry OTLP endpoint with its auth header', () => {
    const targets = telemetryTargets({ OTEL_EXPORTER_OTLP_ENDPOINT: 'http://otel.example.com:4318///', SENTRY_DSN });
    expect(targets).toHaveLength(2);
    expect(targets[0]).toEqual({ url: 'http://otel.example.com:4318/v1/traces' });
    expect(targets[1]).toEqual(Sentry.getOtlpTracesEndpoint(SENTRY_DSN));
  });
});
