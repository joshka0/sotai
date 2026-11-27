/**
 * Spans that ended are sent by flushTelemetry, within its timeout, even when an exporter hangs (FAILURE-LIST T13,
 * and the in-process part of T10). The resource of a minimally configured instance has its defaults (T3).
 * server/shutdown.ts calls flushTelemetry on SIGTERM; the signal itself is out of reach of this file.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { trace } from '@opentelemetry/api';
import { InMemorySpanExporter, type ReadableSpan, type SpanExporter } from '@opentelemetry/sdk-trace';
import type { ExportResult } from '@opentelemetry/core';
import { flushTelemetry, initTelemetry } from './telemetry.js';

/** An exporter that, once told to hang, takes spans and never answers: a receiver that accepts and stays silent. */
class HangingExporter implements SpanExporter {
  hang = false;
  readonly seen: string[] = [];
  export(spans: ReadableSpan[], done: (result: ExportResult) => void): void {
    this.seen.push(...spans.map((s) => s.name));

    if (!this.hang) done({ code: 0 });
  }
  async shutdown(): Promise<void> {}
}

const memory = new InMemorySpanExporter();

const silent = new HangingExporter();

const tracer = () => trace.getTracer('probe');

beforeEach(() => {
  silent.hang = false;
  memory.reset();
});

describe('flushTelemetry', () => {
  it('starts with the default resource when only the sample rate is set (T3)', async () => {
    expect(initTelemetry({ SENTRY_TRACES_SAMPLE_RATE: '1' }, [memory, silent])).toBe(true);
    tracer().startSpan('first').end();
    await flushTelemetry(2000);
    const resource = memory.getFinishedSpans()[0]?.resource.attributes;
    expect(resource).toMatchObject({ 'service.name': 'sotai', 'service.namespace': 'sotai', 'deployment.environment': 'development' });
    expect(resource).not.toHaveProperty('sotai.run.id');
    expect(resource).not.toHaveProperty('service.version');
  });

  it('sends the spans that ended before the call, and not before it (T13)', async () => {
    tracer().startSpan('saved-page').end();
    expect(memory.getFinishedSpans(), 'spans wait for the batch timer until a flush').toHaveLength(0);
    const begin = Date.now();
    await flushTelemetry(2000);
    expect(memory.getFinishedSpans().map((s) => s.name)).toEqual(['saved-page']);
    expect(Date.now() - begin).toBeLessThan(1500);
  });

  it('returns at its timeout when a receiver never answers, with the other receiver served (T13, T10)', async () => {
    silent.hang = true;
    tracer().startSpan('during-outage').end();
    const begin = Date.now();
    await expect(flushTelemetry(400)).resolves.toBeUndefined();
    const took = Date.now() - begin;
    expect(took).toBeGreaterThanOrEqual(350);
    expect(took).toBeLessThan(2000);
    expect(memory.getFinishedSpans().map((s) => s.name)).toEqual(['during-outage']);
  });

  it('keeps taking spans after a flush that timed out (T10)', async () => {
    tracer().startSpan('after-outage').end();
    await flushTelemetry(400);
    expect(memory.getFinishedSpans().map((s) => s.name)).toContain('after-outage');
  });
});
