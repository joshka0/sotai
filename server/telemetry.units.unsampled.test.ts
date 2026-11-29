/**
 * Log lines inside a span that was not sampled (FAILURE-LIST L2): tracing is on, but the sample rate is so low that
 * every trace is dropped, so no span of this process is ever exported. A log line must not name a trace nobody can
 * find. The tracer provider is global to the process, so this file starts its own.
 */
import { describe, expect, it } from 'vitest';
import { trace } from '@opentelemetry/api';
import { InMemorySpanExporter } from '@opentelemetry/sdk-trace';
import { flushTelemetry, initTelemetry, logTraceFields, withUnitSpan } from './telemetry.js';

describe('a span that the sampler dropped', () => {
  it('adds no trace_id or span_id to a log line (L2)', async () => {
    const exporter = new InMemorySpanExporter();
    expect(initTelemetry({ SENTRY_TRACES_SAMPLE_RATE: '0.0000000001' }, [exporter])).toBe(true);
    let sampled: boolean | undefined;
    let fields: Record<string, unknown> = {};
    await withUnitSpan('u.dropped', async () => {
      sampled = ((trace.getActiveSpan()?.spanContext().traceFlags ?? 0) & 1) === 1;
      fields = logTraceFields();
    });
    await flushTelemetry(2000);
    expect(sampled, 'the sampler should have dropped this unit').toBe(false);
    expect(exporter.getFinishedSpans()).toEqual([]);
    expect(fields).toEqual({});
  });
});
