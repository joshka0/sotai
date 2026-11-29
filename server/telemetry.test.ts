/**
 * What a served request exports when tracing is on (FAILURE-LIST T2-T6, T8, T9): a real Fastify server on 127.0.0.1,
 * real HTTP instrumentation, spans captured at the exporter boundary. The tracer provider is global to the process,
 * so this file starts it once; the other telemetry*.test.ts files each start theirs.
 *
 * The test client (global fetch) is itself instrumented in this process, so its client spans are left out of every
 * check: only spans of the server side are examined.
 */
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { trace } from '@opentelemetry/api';
import { InMemorySpanExporter, type ReadableSpan } from '@opentelemetry/sdk-trace';
import type { ExportResult } from '@opentelemetry/core';
import type { FastifyInstance } from 'fastify';
import { flushTelemetry, initTelemetry } from './telemetry.js';

/** Keeps the spans, and the size of every export request. */
class RecordingExporter extends InMemorySpanExporter {
  readonly batches: number[] = [];
  override export(spans: ReadableSpan[], done: (result: ExportResult) => void): void {
    this.batches.push(spans.length);
    super.export(spans, done);
  }
}

const RUN_ID = '7c1d3f0e-5a52-4d0c-9a53-0c0f0f1b9c11';

const RELEASE = '0f425d6a1b2c';

const exporter = new RecordingExporter();

let app: FastifyInstance;

let base: string;

/** Spans of the server side of a request; the in-process test client's own spans are excluded. */
async function exported(): Promise<ReadableSpan[]> {
  await flushTelemetry(5000);

  return exporter.getFinishedSpans().filter((s) => s.instrumentationScope.name !== '@opentelemetry/instrumentation-undici');
}

const serverSpan = (spans: ReadableSpan[], route: string) =>
  spans.find((s) => s.instrumentationScope.name === '@opentelemetry/instrumentation-http' && s.attributes['http.route'] === route);

const everything = (spans: ReadableSpan[]) =>
  JSON.stringify(spans.map((s) => ({ name: s.name, attributes: s.attributes, events: s.events, status: s.status, links: s.links })));

beforeAll(async () => {
  expect(
    initTelemetry(
      {
        SENTRY_TRACES_SAMPLE_RATE: '1',
        FOLIO_RELEASE: RELEASE,
        FOLIO_RUN_ID: RUN_ID,
        FOLIO_SERVICE_NAMESPACE: 'sotai-workload',
        SENTRY_ENVIRONMENT: 'workload',
      },
      [exporter],
    ),
  ).toBe(true);
  // Fastify loads after tracing starts, as in server/instrument.ts.
  const { default: Fastify } = await import('fastify');
  app = Fastify();
  app.get('/api/pages/:id', async () => ({ ok: true }));
  app.put('/api/pages/:id', async () => ({ ok: true }));
  app.post('/api/auth/sign-in', async () => ({ ok: true }));
  app.get('/share/:token', async () => ({ ok: true }));
  app.get('/api/share/:token', async () => ({ ok: true }));
  app.get('/invite/:token', async () => ({ ok: true }));
  app.get('/api/invite/:token', async () => ({ ok: true }));
  app.get('/oauth/authorize/:code', async () => ({ ok: true }));
  app.get('/oauth/token/:code', async () => ({ ok: true }));
  app.get('/api/fails', async () => {
    throw new Error('save failed for https://wiki.example.com/share/SECRET-TOKEN?token=SECRET-TOKEN');
  });

  for (const path of ['/api/health', '/assets/index-1a2b3c.js', '/a/avatar-9.png', '/files/report.pdf', '/favicon.ico', '/robots.txt', '/og/page-42.png']) {
    app.get(path, async () => ({ ok: true }));
  }

  await app.listen({ port: 0, host: '127.0.0.1' });
  base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await app?.close();
});

beforeEach(async () => {
  await flushTelemetry(5000);
  exporter.reset();
  exporter.batches.length = 0;
});

describe('a served request', () => {
  it('exports a server span with the route, status and the resource that identifies the build and the run (T2, T3)', async () => {
    const response = await fetch(`${base}/api/pages/p-17`);
    expect(response.status).toBe(200);
    const span = serverSpan(await exported(), '/api/pages/:id');
    expect(span).toBeDefined();
    expect(span?.name).toBe('GET /api/pages/:id');
    expect(span?.attributes['http.response.status_code']).toBe(200);
    expect(span?.resource.attributes).toMatchObject({
      'service.name': 'sotai',
      'service.namespace': 'sotai-workload',
      'service.version': RELEASE,
      'deployment.environment': 'workload',
      'sotai.run.id': RUN_ID,
    });
  });

  it('exports the route template, never the token or the query string that a request carried (T4)', async () => {
    const requests: Array<[path: string, route: string]> = [
      ['/share/SECRET-TOKEN', '/share/:token'],
      ['/api/share/SECRET-TOKEN', '/api/share/:token'],
      ['/invite/SECRET-TOKEN', '/invite/:token'],
      ['/api/invite/SECRET-TOKEN', '/api/invite/:token'],
      ['/oauth/authorize/SECRET-TOKEN', '/oauth/authorize/:code'],
      ['/oauth/token/SECRET-TOKEN', '/oauth/token/:code'],
    ];

    for (const [path] of requests) expect((await fetch(`${base}${path}?q=my+search&token=SECRET-TOKEN`)).status).toBe(200);
    const spans = await exported();

    for (const [path, route] of requests) expect(serverSpan(spans, route), path).toBeDefined();
    const text = everything(spans);

    for (const secret of ['SECRET-TOKEN', 'my+search', 'my%20search', 'token=']) expect(text).not.toContain(secret);
  });

  it('exports no header value, cookie, request body or caller address (T4)', async () => {
    const response = await fetch(`${base}/api/auth/sign-in`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer pat-secret',
        cookie: 'sotai_session=cookie-secret',
        'x-api-key': 'key-secret',
        'x-forwarded-for': '203.0.113.9',
      },
      body: JSON.stringify({ email: 'dana.whitfield@example.com', password: 'Workload-local-pw-5521!' }),
    });

    expect(response.status).toBe(200);
    const spans = await exported();
    expect(serverSpan(spans, '/api/auth/sign-in')).toBeDefined();
    const text = everything(spans);

    for (const secret of ['pat-secret', 'cookie-secret', 'key-secret', '203.0.113.9', 'dana.whitfield@example.com', 'Workload-local-pw-5521!']) {
      expect(text).not.toContain(secret);
    }

    for (const span of spans) {
      const keys = Object.keys(span.attributes);
      expect(keys.filter((k) => /^http\.(request|response)\.header\./.test(k) || /^(client|network\.peer)\./.test(k)), span.name).toEqual([]);
    }
  });

  it('scrubs the exception a failed request records (T4)', async () => {
    const response = await fetch(`${base}/api/fails?token=SECRET-TOKEN`);
    expect(response.status).toBe(500);
    const spans = await exported();
    const events = spans.flatMap((s) => s.events.filter((e) => e.name === 'exception'));
    expect(events.length, 'the failed request should record its exception').toBeGreaterThan(0);
    expect(everything(spans)).not.toContain('SECRET-TOKEN');
  });

  it('exports a database span as its statement with placeholders, never a bound value (T5)', async () => {
    // A real Postgres is out of reach here; a span carrying what pg's instrumentation can set stands in for it.
    const span = trace.getTracer('probe').startSpan('pg.query:SELECT sotai', {
      attributes: {
        'db.system.name': 'postgresql',
        'db.query.text': 'SELECT id FROM pages WHERE title = $1 AND owner = $2',
        'db.query.parameter.1': 'Quarterly plan for Dana Whitfield',
        'db.query.parameter.2': 'dana.whitfield@example.com',
      },
    });

    span.end();
    await flushTelemetry(5000);
    const out = exporter.getFinishedSpans().find((s) => s.name === 'pg.query:SELECT sotai');
    expect(out?.attributes['db.query.text']).toBe('SELECT id FROM pages WHERE title = $1 AND owner = $2');
    const text = everything(exporter.getFinishedSpans());
    expect(text).not.toContain('Quarterly plan');
    expect(text).not.toContain('dana.whitfield@example.com');
  });
});

describe('requests that are never traced (T6)', () => {
  it.each(['/api/health', '/assets/index-1a2b3c.js', '/a/avatar-9.png', '/files/report.pdf', '/favicon.ico', '/robots.txt', '/og/page-42.png'])(
    'exports no span for %s, and does export the next ordinary request',
    async (path) => {
      expect((await fetch(`${base}${path}?v=2`)).status).toBe(200);
      expect((await fetch(`${base}/api/pages/p-17`)).status).toBe(200);
      const spans = await exported();
      expect(serverSpan(spans, '/api/pages/:id'), 'the control request must be traced').toBeDefined();
      expect(everything(spans)).not.toContain(path);
    },
  );
});

describe('a caller-supplied trace (T8)', () => {
  it('starts its own trace and does not join the caller traceparent', async () => {
    const callerTrace = '0af7651916cd43dd8448eb211c80319c';
    await fetch(`${base}/api/pages/p-17`, { headers: { traceparent: `00-${callerTrace}-b7ad6b7169203331-01`, tracestate: 'vendor=1', baggage: 'user=dana' } });
    const spans = await exported();
    const span = serverSpan(spans, '/api/pages/:id');
    expect(span).toBeDefined();
    expect(span?.spanContext().traceId).not.toBe(callerTrace);
    expect(span?.parentSpanContext).toBeUndefined();
    expect(spans.some((s) => s.spanContext().traceId === callerTrace)).toBe(false);
  });
});

describe('export batches (T9)', () => {
  it('sends no more than 200 spans in one export request', async () => {
    const tracer = trace.getTracer('probe');

    for (let i = 0; i < 650; i++) tracer.startSpan(`bulk-${i}`).end();
    await flushTelemetry(5000);
    const bulk = exporter.getFinishedSpans().filter((s) => s.name.startsWith('bulk-'));
    expect(bulk).toHaveLength(650);
    expect(Math.max(...exporter.batches)).toBeLessThanOrEqual(200);
    expect(exporter.batches.reduce((n, size) => n + size, 0)).toBe(650);
  });
});
