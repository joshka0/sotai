/**
 * Receivers that are down or silent never hurt a request (FAILURE-LIST T10): real OTLP exporters, two real
 * receivers on 127.0.0.1 (one closed port, one that accepts and never answers), and a request served meanwhile.
 * Memory growth under a long outage is not examined here.
 */
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { flushTelemetry, initTelemetry } from './telemetry.js';

let app: FastifyInstance;

let base: string;

let silent: net.Server;

const held = new Set<net.Socket>();

const unhandled: unknown[] = [];

const onUnhandled = (reason: unknown) => unhandled.push(reason);

async function closedPort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));

  return port;
}

beforeAll(async () => {
  process.on('unhandledRejection', onUnhandled);
  silent = net.createServer((socket) => {
    held.add(socket); // reads, never answers
    socket.on('error', () => undefined);
  });
  await new Promise<void>((resolve) => silent.listen(0, '127.0.0.1', resolve));
  const silentPort = (silent.address() as AddressInfo).port;
  expect(
    initTelemetry({
      SENTRY_TRACES_SAMPLE_RATE: '1',
      OTEL_EXPORTER_OTLP_ENDPOINT: `http://127.0.0.1:${silentPort}`,
      SENTRY_DSN: `http://abc123@127.0.0.1:${await closedPort()}/42`,
    }),
  ).toBe(true);
  const { default: Fastify } = await import('fastify');
  app = Fastify();
  app.get('/api/pages/:id', async () => ({ ok: true }));
  await app.listen({ port: 0, host: '127.0.0.1' });
  base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  process.off('unhandledRejection', onUnhandled);
  await app?.close();

  for (const socket of held) socket.destroy();
  await new Promise((resolve) => silent?.close(resolve));
});

describe('unreachable receivers', () => {
  it('answer requests at their usual speed, and make flushTelemetry return within its timeout', async () => {
    const latencies: number[] = [];

    for (let i = 0; i < 30; i++) {
      const begin = performance.now();
      const response = await fetch(`${base}/api/pages/p-${i}`);
      latencies.push(performance.now() - begin);
      expect(response.status).toBe(200);
    }

    expect(Math.max(...latencies)).toBeLessThan(1000);
    const begin = Date.now();
    await expect(flushTelemetry(500)).resolves.toBeUndefined();
    expect(Date.now() - begin).toBeLessThan(2500);
    expect(held.size, 'the silent receiver must have been tried').toBeGreaterThan(0);
    // The process is alive and still serving after the failed exports.
    expect((await fetch(`${base}/api/pages/p-after`)).status).toBe(200);
    expect(unhandled).toEqual([]);
  });
});
