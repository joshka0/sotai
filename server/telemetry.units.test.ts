/**
 * Background units with tracing on (FAILURE-LIST U2-U9, L1, L2): spans captured at the exporter boundary, real
 * PostgreSQL for the pg child spans and the jobs that only touch the database, a real Fastify server for log lines.
 * Jobs whose work is external or heavy (Entra, reminders, OCR, index) run through their real scheduler with the
 * work function replaced by a probe that records the span it runs in. The tracer provider is global to the process,
 * so this file starts it once; modules that load pg, ioredis and fastify are imported after that, as in
 * server/instrument.ts.
 *
 * Run: DATABASE_URL=postgres://... npx vitest run server/telemetry.units.test.ts
 */
import net from 'node:net';
import { Writable } from 'node:stream';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { trace } from '@opentelemetry/api';
import { InMemorySpanExporter, type ReadableSpan } from '@opentelemetry/sdk-trace';
import type { FastifyInstance } from 'fastify';
import { flushTelemetry, initTelemetry, logTraceFields, withUnitSpan } from './telemetry.js';

/** Names of the span that is active when a probe runs, in order. */
const seen: Record<string, string[]> = {};

const activeName = () => (trace.getActiveSpan() as unknown as { name?: string } | undefined)?.name ?? 'no span';

const probe = (key: string) => {
  (seen[key] ??= []).push(activeName());
};

vi.mock('./auth/config.js', () => ({ authConfig: () => ({ entra: { syncIntervalMinutes: 1 } }) }));

vi.mock('./entraSync/run.js', () => ({ runSync: async () => probe('entra') }));

vi.mock('./taskReminders/scanner.js', () => ({ scanDueTasks: async () => probe('scan') }));

vi.mock('./taskReminders/worker.js', () => ({ deliverReminders: async () => probe('worker') }));

vi.mock('./ocr/scratch.js', () => ({ sweepOcrScratch: async () => probe('ocr-sweep') }));

let ocrJobs = 1;

vi.mock('./ocr/store.js', () => ({
  recoverOcrJobs: async () => probe('ocr-recover'),
  claimOcrJob: async () => {
    probe('ocr-claim');

    return ocrJobs-- > 0 ? { page_id: 'p1', blob_sha256: 'x', deadline_at: new Date(Date.now() + 60_000) } : undefined;
  },
  finishOcrJob: async () => undefined,
  retryOcrJob: async () => undefined,
}));

vi.mock('./assets.js', () => ({ getAsset: async () => ({ data: Buffer.from('pdf') }) }));

vi.mock('./ocr/extract.js', () => ({
  ocrMaxPages: () => 1,
  extractPdfText: async () => {
    probe('ocr-job');

    return 'text';
  },
}));

vi.mock('./indexV2/indexPage.js', () => ({
  indexPage: async () => {
    probe('index');

    return { status: 'committed' };
  },
}));

let claimable = false;

vi.mock('./indexV2/indexRun.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./indexV2/indexRun.js')>()),
  withIndexRun: async (_deadline: number, fn: (run: unknown) => unknown) =>
    fn({ transaction: async (_n: string, f: (db: unknown) => unknown) => f({ query: async () => ({ rows: claimable ? [{ page_id: 'p1', rev: '1', token: 't' }] : [] }) }) }),
}));

const exporter = new InMemorySpanExporter();

let tearDown: () => Promise<void>;

const spansOf = async (): Promise<ReadableSpan[]> => {
  await flushTelemetry(5000);

  return exporter.getFinishedSpans();
};

const named = (spans: ReadableSpan[], name: string) => spans.filter((s) => s.name === name);

const tracer = () => trace.getTracer('test');

beforeAll(async () => {
  expect(initTelemetry({ SENTRY_TRACES_SAMPLE_RATE: '1' }, [exporter])).toBe(true);
  const { setUpTestSchema } = await import('./db/testSchema.js');
  tearDown = await setUpTestSchema();
});

afterAll(async () => {
  await tearDown?.();
});

beforeEach(async () => {
  await flushTelemetry(5000); // spans of the previous test must not land in this one
  exporter.reset();

  for (const key of Object.keys(seen)) delete seen[key];
});

describe('the span of one unit', () => {
  it('is a root: it joins neither the trace of a request nor of another unit (U2)', async () => {
    let outerTrace = '';
    await tracer().startActiveSpan('request-like', async (outer) => {
      outerTrace = outer.spanContext().traceId;
      await withUnitSpan('u.inner', async () => undefined);
      await withUnitSpan('u.outer', () => withUnitSpan('u.nested', async () => undefined));
      outer.end();
    });
    const spans = await spansOf();

    for (const name of ['u.inner', 'u.outer', 'u.nested']) {
      const span = named(spans, name)[0];
      expect(span, name).toBeDefined();
      expect(span.parentSpanContext, `${name} has a parent`).toBeUndefined();
      expect(span.spanContext().traceId, `${name} joined the request trace`).not.toBe(outerTrace);
    }

    expect(named(spans, 'u.nested')[0].spanContext().traceId).not.toBe(named(spans, 'u.outer')[0].spanContext().traceId);
  });

  it('gives a pg call inside it a child span, and a pg call outside any span none (U3)', async () => {
    const { query } = await import('./db/pool.js');
    await query('SELECT 1 AS outside');
    await withUnitSpan('u.pg', async () => {
      await query('SELECT 2 AS inside');
    });
    const spans = await spansOf();
    const unit = named(spans, 'u.pg')[0];
    const children = spans.filter((s) => s.parentSpanContext?.spanId === unit.spanContext().spanId);
    expect(children.length, 'pg call inside the unit makes no child span').toBeGreaterThan(0);
    expect(children.every((c) => c.spanContext().traceId === unit.spanContext().traceId)).toBe(true);
    expect(spans.filter((s) => s !== unit && !s.parentSpanContext), 'a pg call outside a span made a root span').toEqual([]);
  });

  it('gives an ioredis call inside it a child span (U3)', async () => {
    // The app's only client is getRedis(); a receiver that speaks just enough RESP answers every command with nil.
    const sockets = new Set<net.Socket>();

    const server = net.createServer((socket) => {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
      socket.on('data', (chunk) => socket.write('$-1\r\n'.repeat(String(chunk).split('\r\n*').length - (String(chunk).startsWith('*') ? 0 : 1))));
      socket.on('error', () => undefined);
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    process.env.REDIS_URL = `redis://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const { getRedis, closeRedis } = await import('./db/redis.js');

    try {
      await withUnitSpan('u.redis', async () => {
        await getRedis().get('k').catch(() => undefined);
      });
    } finally {
      await closeRedis();
      delete process.env.REDIS_URL;

      for (const socket of sockets) socket.destroy();
      await new Promise((resolve) => server.close(resolve));
    }

    const spans = await spansOf();
    const unit = named(spans, 'u.redis')[0];
    expect(spans.some((s) => s.parentSpanContext?.spanId === unit.spanContext().spanId), 'ioredis call makes no child span').toBe(true);
  });

  it('resolves with the value of work (U4)', async () => {
    await expect(withUnitSpan('u.ok', async () => 42)).resolves.toBe(42);
  });

  it('rejects with the very error work threw, and still exports its span (U4, U6)', async () => {
    const boom = new Error('boom');
    await expect(withUnitSpan('u.fail', async () => { throw boom; })).rejects.toBe(boom);
    const spans = await spansOf();
    expect(named(spans, 'u.fail'), 'the span of a rejected unit never ended').toHaveLength(1);
  });

  it('records only the outcome: no error text, event, page id or path (U5)', async () => {
    const secret = new Error('cannot read /srv/spaces/acme/pages/page-0123456789abcdef.md for page-0123456789abcdef');
    await withUnitSpan('u.secret', async () => { throw secret; }).catch(() => undefined);
    await withUnitSpan('u.fine', async () => 'ok');
    const spans = await spansOf();

    for (const span of [named(spans, 'u.secret')[0], named(spans, 'u.fine')[0]]) {
      expect(Object.keys(span.attributes)).toEqual(['sotai.unit.outcome']);
      expect(span.events).toEqual([]);
      expect(span.status.message).toBeUndefined();
    }

    expect(JSON.stringify(spans.map((s) => [s.name, s.attributes, s.events, s.status]))).not.toMatch(/page-0123456789abcdef|\/srv|cannot read/);
  });

  it('has outcome ok for a resolved unit and error for a rejected one (U7)', async () => {
    await withUnitSpan('u.ok', async () => 1);
    await withUnitSpan('u.fail', async () => { throw new Error('x'); }).catch(() => undefined);
    const spans = await spansOf();
    expect(named(spans, 'u.ok')[0].attributes['sotai.unit.outcome']).toBe('ok');
    expect(named(spans, 'u.fail')[0].attributes['sotai.unit.outcome']).toBe('error');
  });
});

describe('each background job runs in its span (U8, U9)', () => {
  it('audit retention runs its delete inside sotai.audit.retention', async () => {
    const { AuditRetention } = await import('./activity/retention.js');
    const retention = new AuditRetention({ error: () => undefined });
    await retention.start();
    await retention.stop();
    const spans = await spansOf();
    const unit = named(spans, 'sotai.audit.retention')[0];
    expect(unit, 'no sotai.audit.retention span').toBeDefined();
    expect(spans.some((s) => s.parentSpanContext?.spanId === unit.spanContext().spanId), 'the delete ran outside the span').toBe(true);
  });

  it('asset transfer cleanup runs its statements inside sotai.asset_transfer.cleanup', async () => {
    const { startTransferCleanup } = await import('./assetTransfer/cleanup.js');
    const stop = await startTransferCleanup();
    stop();
    const spans = await spansOf();
    const unit = named(spans, 'sotai.asset_transfer.cleanup')[0];
    expect(unit, 'no sotai.asset_transfer.cleanup span').toBeDefined();
    expect(spans.some((s) => s.parentSpanContext?.spanId === unit.spanContext().spanId), 'the cleanup ran outside the span').toBe(true);
  });

  it('the Entra scheduled sync runs inside sotai.entra.sync', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });

    try {
      const { startEntraSync } = await import('./entraSync/schedule.js');
      const stop = startEntraSync();
      expect(stop).toBeDefined();
      await vi.advanceTimersByTimeAsync(60_000);
      stop?.();
    } finally {
      vi.useRealTimers();
    }

    expect(seen.entra).toEqual(['sotai.entra.sync']);
  });

  it('the task reminder scan and worker run inside their spans', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });

    try {
      const { startTaskReminders } = await import('./taskReminders/schedule.js');
      const stop = startTaskReminders({ timeZone: 'UTC' } as never);
      await vi.advanceTimersByTimeAsync(300_000);
      stop();
    } finally {
      vi.useRealTimers();
    }

    expect(new Set(seen.scan)).toEqual(new Set(['sotai.task_reminders.scan']));
    expect(new Set(seen.worker)).toEqual(new Set(['sotai.task_reminders.worker']));
    expect(seen.scan.length).toBeGreaterThan(0);
    expect(seen.worker.length).toBeGreaterThan(0);
  });

  it('OCR recovery and the OCR job run inside their spans, and an idle tick makes none', async () => {
    const { startOcrWorker } = await import('./ocr/worker.js');
    ocrJobs = 1;
    const stop = startOcrWorker({ warn: () => undefined });
    await vi.waitFor(() => expect(seen['ocr-job']).toHaveLength(1), { timeout: 5000 });
    expect(seen['ocr-sweep']).toEqual(['sotai.ocr.recover']);
    expect(seen['ocr-recover']).toEqual(['sotai.ocr.recover']);
    expect(seen['ocr-job']).toEqual(['sotai.ocr.job']);
    // Second tick: the sweep is not due, no job is claimed.
    await vi.waitFor(() => expect(seen['ocr-claim'].length).toBeGreaterThanOrEqual(2), { timeout: 5000 });
    await stop();
    const spans = await spansOf();
    expect(spans.map((s) => s.name).sort(), 'an idle OCR tick made a span').toEqual(['sotai.ocr.job', 'sotai.ocr.recover']);
  });

  it('the index sweeper runs one page inside sotai.index.page, and an idle poll makes no span', async () => {
    const { sweepOnce } = await import('./indexV2/sweeper.js');
    claimable = false;
    expect(await sweepOnce()).toBe(false);
    expect(await spansOf(), 'an idle sweeper poll made a span').toEqual([]);
    claimable = true;
    expect(await sweepOnce()).toBe(true);
    claimable = false;
    expect(seen.index).toEqual(['sotai.index.page']);
    expect(named(await spansOf(), 'sotai.index.page')).toHaveLength(1);
  });
});

describe('log lines', () => {
  let app: FastifyInstance;
  let base: string;
  const lines: Array<Record<string, unknown>> = [];
  const handlerIds: Array<{ trace_id: string; span_id: string }> = [];

  beforeAll(async () => {
    const { default: Fastify } = await import('fastify');

    const stream = new Writable({
      write(chunk, _enc, cb) {
        for (const line of String(chunk).split('\n').filter(Boolean)) lines.push(JSON.parse(line));
        cb();
      },
    });

    app = Fastify({ logger: { level: 'info', mixin: logTraceFields, stream } });
    app.get('/api/pages/:id', async (request) => {
      const ctx = trace.getActiveSpan()!.spanContext();
      handlerIds.push({ trace_id: ctx.traceId, span_id: ctx.spanId });
      request.log.info('inside the request');

      return { ok: true };
    });
    await app.listen({ port: 0, host: '127.0.0.1' });
    base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await app?.close();
  });

  it('carries the trace and span id of the active span inside a sampled request (L1)', async () => {
    expect((await fetch(`${base}/api/pages/p-1`)).status).toBe(200);
    const line = lines.find((l) => l.msg === 'inside the request');
    expect(line).toBeDefined();
    expect(line).toMatchObject(handlerIds[0]);
    const spans = await spansOf();
    const server = spans.find((s) => s.attributes['http.route'] === '/api/pages/:id' || s.spanContext().spanId === handlerIds[0].span_id);
    expect(server?.spanContext().traceId).toBe(handlerIds[0].trace_id);
  });

  it('carries a unit span id inside a unit and no ids outside any span (L2)', async () => {
    let inside: Record<string, unknown> = {};
    let ids = { trace_id: '', span_id: '' };
    await withUnitSpan('u.log', async () => {
      const ctx = trace.getActiveSpan()!.spanContext();
      ids = { trace_id: ctx.traceId, span_id: ctx.spanId };
      inside = logTraceFields();
    });
    expect(inside).toEqual(ids);
    expect(logTraceFields()).toEqual({});
    app.log.info('outside any span');
    const outside = lines.find((l) => l.msg === 'outside any span');
    expect(outside).toBeDefined();
    expect(outside).not.toHaveProperty('trace_id');
    expect(outside).not.toHaveProperty('span_id');
  });
});
