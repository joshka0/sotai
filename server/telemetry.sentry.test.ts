/**
 * Spans and errors together, as server/instrument.ts starts them (FAILURE-LIST T7, T12): OpenTelemetry sends the
 * spans, Sentry sends the errors on the same trace, and no trace header leaves the process. The "Sentry project" is
 * a receiver on 127.0.0.1 behind a DSN that points to it; nothing real is contacted. The tracer provider is global
 * to the process, so this is the only file that starts tracing with a DSN.
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { trace } from '@opentelemetry/api';
import * as Sentry from '@sentry/node';
import type { FastifyInstance } from 'fastify';
import { __resetSentryForTests, flushSentry, initSentry } from './sentry.js';
import { flushTelemetry, initTelemetry } from './telemetry.js';

interface Received {
  method?: string;
  url?: string;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}

/** Listens on 127.0.0.1 and keeps every request. */
async function receiver(): Promise<{ server: http.Server; port: number; received: Received[] }> {
  const received: Received[] = [];

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      received.push({ method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks) });
      res.setHeader('content-type', 'application/json');
      res.end('{}');
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  return { server, port: (server.address() as AddressInfo).port, received };
}

let sentry: Awaited<ReturnType<typeof receiver>>;

let peer: Awaited<ReturnType<typeof receiver>>;

let app: FastifyInstance;

let base: string;

let dsn: string;

const failedTraceIds: string[] = [];

/** The events (errors) and transactions the fake Sentry project received. */
function envelopeItems(): Array<{ type: string; payload: any }> {
  const items: Array<{ type: string; payload: any }> = [];

  for (const r of sentry.received.filter((x) => x.url?.startsWith('/api/42/envelope/'))) {
    const lines = r.body.toString('utf8').split('\n').filter(Boolean);

    for (let i = 1; i + 1 < lines.length; i += 2) {
      const header = JSON.parse(lines[i]);
      items.push({ type: header.type, payload: JSON.parse(lines[i + 1]) });
    }
  }

  return items;
}

beforeAll(async () => {
  sentry = await receiver();
  peer = await receiver();
  dsn = `http://abc123@127.0.0.1:${sentry.port}/42`;
  const env = { SENTRY_DSN: dsn, SENTRY_TRACES_SAMPLE_RATE: '1', SOTAI_RELEASE: '0f425d6a1b2c', SENTRY_ENVIRONMENT: 'workload' };
  // The order of server/instrument.ts.
  expect(initTelemetry(env)).toBe(true);
  expect(initSentry(env)).toBe(true);
  const { default: Fastify } = await import('fastify');
  app = Fastify();
  app.get('/api/pages/:id', async () => ({ ok: true }));
  app.get('/api/boom', async () => {
    failedTraceIds.push(trace.getActiveSpan()?.spanContext().traceId ?? 'no active span');
    throw new Error('index worker lost its connection');
  });
  app.get('/api/outbound', async () => {
    await fetch(`http://127.0.0.1:${peer.port}/via-fetch`);
    await new Promise<void>((resolve, reject) => {
      http.get(`http://127.0.0.1:${peer.port}/via-http`, (res) => {
        res.resume();
        res.on('end', resolve);
      }).on('error', reject);
    });

    return { ok: true };
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await app?.close();
  await __resetSentryForTests();

  for (const r of [sentry, peer]) await new Promise((resolve) => { r?.server.closeAllConnections(); r?.server.close(resolve); });
});

describe('with a DSN', () => {
  it('sends spans to the Sentry OTLP endpoint of the DSN with the auth header the SDK names (T12)', async () => {
    expect((await fetch(`${base}/api/pages/p-17`)).status).toBe(200);
    await flushTelemetry(5000);
    const expected = Sentry.getOtlpTracesEndpoint(dsn);

    if (!expected) throw new Error('the DSN of this test must give an OTLP endpoint');
    const posts = sentry.received.filter((r) => r.method === 'POST' && r.url === new URL(expected.url).pathname);
    expect(posts.length, 'a span export request should reach the OTLP path of the DSN').toBeGreaterThan(0);

    for (const [name, value] of Object.entries(expected.headers)) expect(posts[0].headers[name.toLowerCase()]).toBe(value);
    expect(posts[0].headers['content-type']).toBe('application/x-protobuf');
    expect(posts[0].body.includes(Buffer.from('/api/pages/:id'))).toBe(true);
  });

  it('reports a failed request as an error on the trace id of that request span (T12)', async () => {
    expect((await fetch(`${base}/api/boom`)).status).toBe(500);
    await flushTelemetry(5000);
    await flushSentry(5000);
    const errors = envelopeItems().filter((i) => i.type === 'event' && i.payload.exception?.values?.[0]?.value === 'index worker lost its connection');
    expect(errors).toHaveLength(1);
    expect(failedTraceIds).toHaveLength(1);
    expect(errors[0].payload.contexts?.trace?.trace_id).toBe(failedTraceIds[0]);
    // The same trace id is in the spans that left for the OTLP endpoint.
    const traceBytes = Buffer.from(failedTraceIds[0], 'hex');
    const otlp = sentry.received.filter((r) => r.url === new URL(Sentry.getOtlpTracesEndpoint(dsn)?.url ?? '').pathname);
    expect(otlp.some((r) => r.body.includes(traceBytes))).toBe(true);
  });

  it('sends no transaction or span of its own through the envelope endpoint (T12)', () => {
    const types = envelopeItems().map((i) => i.type);
    expect(types).toContain('event');
    expect(types.filter((t) => t === 'transaction' || t === 'span')).toEqual([]);
  });

  it('puts no trace header on an outgoing request (T7)', async () => {
    expect((await fetch(`${base}/api/outbound`)).status).toBe(200);
    expect(peer.received.map((r) => r.url).sort()).toEqual(['/via-fetch', '/via-http']);

    for (const r of peer.received) {
      for (const header of ['traceparent', 'tracestate', 'baggage', 'sentry-trace']) expect(r.headers[header], `${r.url} ${header}`).toBeUndefined();
    }
  });
});
