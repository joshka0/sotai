/**
 * The uncaughtException handler of server/index.ts (FAILURE-LIST C1, C2): the real server runs in a child process
 * (tsx server/index.ts, in a throw-away database schema), and a preload module makes one span, lets it end, then
 * throws from a timer once the handler is installed. Receivers are real sockets on 127.0.0.1: the OTLP "collector",
 * a "Sentry project" behind a DSN, a closed port and a silent one. Nothing real is contacted.
 *
 * Run: DATABASE_URL=postgres://... npx vitest run server/telemetry.crash.test.ts
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setUpTestSchema } from './db/testSchema.js';

const root = path.resolve(import.meta.dirname, '..');

const SPAN = 'sotai.crash.probe';

let tearDown: () => Promise<void>;

let dir: string;

const cleanup: Array<() => void> = [];

interface Receiver { port: number; bodies: Array<{ url?: string; body: Buffer }> }

async function receiver(): Promise<Receiver> {
  const bodies: Receiver['bodies'] = [];

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      bodies.push({ url: req.url, body: Buffer.concat(chunks) });
      res.setHeader('content-type', 'application/json');
      res.end('{}');
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  cleanup.push(() => server.closeAllConnections());
  cleanup.push(() => server.close());

  return { port: (server.address() as AddressInfo).port, bodies };
}

/** A port that accepts and never answers. */
async function silentPort(): Promise<number> {
  const server = net.createServer((socket) => socket.on('error', () => undefined));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  cleanup.push(() => server.close());

  return (server.address() as AddressInfo).port;
}

async function closedPort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));

  return port;
}

interface Outcome { code: number | null; signal: NodeJS.Signals | null; msToExit: number; stderr: string }

/** Runs the server until the probe throws, and reports how it ended. */
function crash(env: Record<string, string>): Promise<Outcome> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--import', 'tsx', '--import', pathToFileURL(path.join(dir, 'preload.mjs')).href, 'server/index.ts'], {
      cwd: root,
      env: {
        ...process.env,
        FOLIO_SECRET: 'vitest-only-sotai-secret-0123456789abcdef',
        PORT: String(20_000 + Math.floor(Math.random() * 20_000)),
        SENTRY_TRACES_SAMPLE_RATE: '1',
        NODE_ENV: 'test',
        ...env,
      },
    });

    let thrownAt = 0;
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      const m = /CRASH_AT (\d+)/.exec(String(chunk));

      if (m) thrownAt = Number(m[1]);
    });
    child.stderr.on('data', (chunk) => { stderr += String(chunk); });
    const guard = setTimeout(() => { child.kill('SIGKILL'); reject(new Error(`the server did not crash in time\n${stderr.slice(-2000)}`)); }, 60_000);
    child.on('exit', (code, signal) => {
      clearTimeout(guard);
      resolve({ code, signal, msToExit: Date.now() - thrownAt, stderr });
    });
  });
}

beforeAll(async () => {
  tearDown = await setUpTestSchema();
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sotai-crash-'));
  // Waits until tracing is on and server/index.ts has installed its handler, ends one span, then throws.
  fs.writeFileSync(
    path.join(dir, 'preload.mjs'),
    `const t = await import(${JSON.stringify(pathToFileURL(path.join(root, 'server/telemetry.ts')).href)});
const timer = setInterval(async () => {
  const installed = process.listeners('uncaughtException').some((f) => String(f).includes('flushTelemetry'));
  if (!t.telemetryEnabled() || !installed) return;
  clearInterval(timer);
  await t.withUnitSpan(${JSON.stringify(SPAN)}, async () => undefined);
  console.log('CRASH_AT ' + Date.now());
  setTimeout(() => { throw new Error('crash probe'); }, 0);
}, 20);
`,
  );
}, 60_000);

afterAll(async () => {
  for (const fn of cleanup) fn();
  fs.rmSync(dir, { recursive: true, force: true });
  await tearDown?.();
});

describe('after an uncaught exception', () => {
  it('sends the ended spans before the process exits with code 1 (C1)', async () => {
    const collector = await receiver();
    const outcome = await crash({ OTEL_EXPORTER_OTLP_ENDPOINT: `http://127.0.0.1:${collector.port}` });
    expect(outcome.stderr).toContain('uncaught exception');
    expect(outcome.code).toBe(1);
    const spans = collector.bodies.filter((b) => b.url === '/v1/traces');
    expect(spans.some((b) => b.body.includes(Buffer.from(SPAN))), 'the ended span was not flushed before exit').toBe(true);
  }, 90_000);

  it('does not wait much longer than 2 s for a receiver that never answers (C1)', async () => {
    const outcome = await crash({ OTEL_EXPORTER_OTLP_ENDPOINT: `http://127.0.0.1:${await silentPort()}` });
    expect(outcome.code).toBe(1);
    expect(outcome.msToExit).toBeLessThan(3500);
  }, 90_000);

  it('exits with code 1 although the telemetry flush fails against a closed port (C2)', async () => {
    const outcome = await crash({ OTEL_EXPORTER_OTLP_ENDPOINT: `http://127.0.0.1:${await closedPort()}` });
    expect(outcome.stderr).toContain('crash probe');
    expect(outcome.code).toBe(1);
    expect(outcome.signal).toBeNull();
  }, 90_000);

  it('still sends the error to Sentry when the telemetry flush fails (C2)', async () => {
    const sentry = await receiver();

    const outcome = await crash({
      OTEL_EXPORTER_OTLP_ENDPOINT: `http://127.0.0.1:${await closedPort()}`,
      SENTRY_DSN: `http://abc123@127.0.0.1:${sentry.port}/42`,
    });

    expect(outcome.stderr).toContain('crash probe');
    expect(outcome.code).toBe(1);
    const envelopes = sentry.bodies.filter((b) => b.url?.startsWith('/api/42/envelope/'));
    expect(envelopes.some((b) => b.body.includes(Buffer.from('crash probe'))), 'the uncaught error did not reach Sentry').toBe(true);
  }, 90_000);
});
