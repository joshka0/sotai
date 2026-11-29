/**
 * SENTRY_TRACES_SAMPLE_RATE is the share of root requests exported, and a child span follows its root
 * (FAILURE-LIST T11; rates 0 and "no target" are in telemetry.off.test.ts).
 */
import { describe, expect, it } from 'vitest';
import { context, trace } from '@opentelemetry/api';
import { InMemorySpanExporter } from '@opentelemetry/sdk-trace';
import { flushTelemetry, initTelemetry } from './telemetry.js';

const ROOTS = 1000;

describe('a sample rate of 0.5', () => {
  it('exports about half of the root spans, each with all of its children and never a child alone', async () => {
    const memory = new InMemorySpanExporter();
    expect(initTelemetry({ SENTRY_TRACES_SAMPLE_RATE: '0.5' }, [memory])).toBe(true);
    const tracer = trace.getTracer('probe');

    for (let i = 0; i < ROOTS; i++) {
      const root = tracer.startSpan(`root-${i}`);
      const inRoot = trace.setSpan(context.active(), root);
      tracer.startSpan(`child-${i}-a`, {}, inRoot).end();
      tracer.startSpan(`child-${i}-b`, {}, inRoot).end();
      root.end();
    }

    await flushTelemetry(5000);
    const names = new Set(memory.getFinishedSpans().map((s) => s.name));
    const roots = [...names].filter((n) => n.startsWith('root-')).length;
    // 1000 draws at 0.5 have a standard deviation of 16; these bounds are six deviations wide.
    expect(roots).toBeGreaterThan(400);
    expect(roots).toBeLessThan(600);

    for (let i = 0; i < ROOTS; i++) {
      const family = [names.has(`root-${i}`), names.has(`child-${i}-a`), names.has(`child-${i}-b`)];
      expect(family.every(Boolean) || family.every((x) => !x), `trace ${i} must be exported whole or not at all`).toBe(true);
    }
  });
});
