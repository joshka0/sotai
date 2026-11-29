/**
 * Background units and log lines while tracing is off (FAILURE-LIST U1, L2). This file never starts tracing; the
 * tracer provider is global to the process, so tracing that is on lives in telemetry.units*.test.ts.
 */
import http from 'node:http';
import { describe, expect, it } from 'vitest';
import { trace } from '@opentelemetry/api';
import { initTelemetry, logTraceFields, telemetryEnabled, withUnitSpan } from './telemetry.js';

describe('withUnitSpan while tracing is off (U1)', () => {
  it('returns what work returns, and runs work at once, inside the call', async () => {
    let started = false;

    const pending = withUnitSpan('u.off', async () => {
      started = true;

      return { value: 7 };
    });

    expect(started, 'work was delayed past the call').toBe(true);
    await expect(pending).resolves.toEqual({ value: 7 });
  });

  it('rejects with the very error work threw (U1)', async () => {
    const boom = new Error('boom');
    await expect(withUnitSpan('u.off', async () => { throw boom; })).rejects.toBe(boom);
  });

  it('registers no tracer, no context manager and patches nothing', async () => {
    await withUnitSpan('u.off', async () => {
      expect(trace.getActiveSpan()).toBeUndefined();
      expect(trace.getTracer('probe').startSpan('probe').isRecording()).toBe(false);
    });
    expect(telemetryEnabled()).toBe(false);
    expect(initTelemetry({})).toBe(false);
    expect((http.Server.prototype.emit as { __wrapped?: boolean }).__wrapped).toBeUndefined();
    expect((trace.getTracerProvider() as unknown as { getDelegate(): { constructor: { name: string } } }).getDelegate().constructor.name).toBe('NoopTracerProvider');
  });
});

describe('log lines while tracing is off (L2)', () => {
  it('carry no trace_id or span_id, inside a unit or outside', async () => {
    expect(logTraceFields()).toEqual({});
    await withUnitSpan('u.off', async () => {
      expect(logTraceFields()).toEqual({});
    });
    expect(JSON.stringify({ ...logTraceFields() })).not.toMatch(/trace_id|span_id|0{16}/);
  });
});
