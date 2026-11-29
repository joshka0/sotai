// Workload run: a fixed, scripted mix of page operations against one server on a private stack, for
// comparing builds. It writes one wide record per run, `out/<stamp>/run.json`, and the server exports its
// spans with `service.version` = the build and `sotai.run.id` = this run (server/telemetry.ts).
//
//   npm run workload                                            no span export
//   OTEL_EXPORTER_OTLP_ENDPOINT=<otlp base url> npm run workload  spans to that receiver
//   npm run workload -- --iterations=80                         more samples
//
// The failure list is FAILURE-LIST.md (W1-W6). `npm run score` reads the record and the spans.

import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';

const ROOT = path.resolve(import.meta.dirname, '../..');

const DATA = path.join(ROOT, 'data');

const BOOTSTRAP_EMAIL = 'bootstrap@example.com';

const PASSWORD = 'Workload-local-pw-5521!';

const START_TIMEOUT_MS = 300_000;

const BUDGET_MS = 30 * 60_000;

const { values } = parseArgs({ args: process.argv.slice(2), options: { iterations: { type: 'string', default: '40' } } });

const iterations = Number(values.iterations);

assert.ok(Number.isInteger(iterations) && iterations > 0, '--iterations must be a positive whole number');

const git = (...args: string[]) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();

const sha = git('rev-parse', 'HEAD');

const dirty = git('status', '--porcelain', '--untracked-files=no') !== '';

// A build with uncommitted changes is a different build: its spans must not mix with the commit's.
const version = `${sha.slice(0, 12)}${dirty ? '-dirty' : ''}`;

const runId = randomUUID();

const stamp = `${Date.now()}-${process.pid}`;

const folder = path.join(import.meta.dirname, 'out', stamp);

fs.mkdirSync(folder, { recursive: true });

const otlp = (process.env.OTEL_EXPORTER_OTLP_ENDPOINT ?? '').trim();

const command = `${otlp ? 'OTEL_EXPORTER_OTLP_ENDPOINT=<receiver> ' : ''}npm run workload -- --iterations=${iterations}`;

interface Op {
  count: number;
  errors: number;
  statuses: Record<string, number>;
  ms: number[];
}

const ops: Record<string, Op> = {};

/** Product signals the answers carry: a save whose index missed its foreground deadline answers indexPending. */
const signals = { saveIndexPending: 0 };

const started = Date.now();

let status: 'PASS' | 'FAIL' = 'FAIL';

let failure: string | undefined;

let serverStartMs: number | undefined;

let cleanupDone = false;

function percentile(sorted: number[], p: number) {
  if (!sorted.length) return null;

  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

function writeRecord() {
  const operations = Object.fromEntries(
    Object.entries(ops).map(([name, op]) => {
      const sorted = [...op.ms].sort((a, b) => a - b);

      return [
        name,
        {
          count: op.count,
          errors: op.errors,
          statuses: op.statuses,
          p50Ms: percentile(sorted, 50),
          p95Ms: percentile(sorted, 95),
          maxMs: sorted.at(-1) ?? null,
        },
      ];
    }),
  );

  const record = {
    schema: 1,
    kind: 'workload',
    status,
    ...(failure ? { failure } : {}),
    sha,
    dirty,
    version,
    runId,
    command,
    iterations,
    started: new Date(started).toISOString(),
    elapsedMs: Date.now() - started,
    serverStartMs,
    spans: otlp ? { exported: true, serviceNamespace: 'sotai-workload', serviceVersion: version, runId } : { exported: false },
    cleanupDone,
    signals,
    operations,
  };

  fs.writeFileSync(path.join(folder, 'run.json'), JSON.stringify(record, null, 2) + '\n');
}

async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as net.AddressInfo;
  await new Promise((resolve) => probe.close(resolve));

  return port;
}

class Stack {
  readonly project = `sotai-workload-${process.pid}-${randomUUID().slice(0, 8)}`;
  private readonly password = randomBytes(24).toString('base64url');
  private readonly compose = ['compose', '-p', this.project, '-f', path.join(import.meta.dirname, 'compose.yaml')];
  private composeStarted = false;
  private ownData = false;
  private child?: ChildProcess;
  ports = { server: 0, postgres: 0, redis: 0 };
  get base() {
    return `http://127.0.0.1:${this.ports.server}`;
  }
  private env() {
    return {
      ...process.env,
      WORKLOAD_DATABASE_PASSWORD: this.password,
      WORKLOAD_PG_PORT: String(this.ports.postgres),
      WORKLOAD_REDIS_PORT: String(this.ports.redis),
    };
  }
  async open() {
    assert.ok(!fs.existsSync(path.join(ROOT, '.env')), '.env exists; the workload refuses to read local credentials');
    assert.ok(!fs.existsSync(DATA), 'data/ exists; the workload refuses to touch it');
    this.ports = { server: await freePort(), postgres: await freePort(), redis: await freePort() };
    this.composeStarted = true;
    execFileSync('docker', [...this.compose, 'up', '-d', '--wait', '--wait-timeout', '120'], { stdio: 'pipe', timeout: 180_000, env: this.env() });
    this.ownData = true;
    const db = new URL(`postgresql://127.0.0.1:${this.ports.postgres}/workload`);
    db.username = 'workload';
    db.password = this.password;

    const env: Record<string, string | undefined> = {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      TMPDIR: process.env.TMPDIR,
      NODE_ENV: 'production',
      PORT: String(this.ports.server),
      PUBLIC_URL: this.base,
      FOLIO_BOOTSTRAP_ADMIN_EMAIL: BOOTSTRAP_EMAIL,
      FOLIO_SESSION_TTL_SECONDS: '3600',
      DATABASE_URL: db.href,
      REDIS_URL: `redis://127.0.0.1:${this.ports.redis}`,
      FOLIO_SECRET: 'workload-local-fixture-only-secret-32-bytes-minimum',
      SENTRY_DSN: '',
      SENTRY_AUTH_TOKEN: '',
      POSTHOG_API_KEY: '',
      OTEL_EXPORTER_OTLP_ENDPOINT: otlp,
      SENTRY_TRACES_SAMPLE_RATE: '1',
      SENTRY_ENVIRONMENT: 'workload',
      FOLIO_RELEASE: version,
      FOLIO_RUN_ID: runId,
      FOLIO_SERVICE_NAMESPACE: 'sotai-workload',
    };

    const begin = Date.now();
    const log = fs.createWriteStream(path.join(folder, 'server.txt'));
    this.child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });

    for (const stream of [this.child.stdout, this.child.stderr]) {
      stream?.setEncoding('utf8');
      stream?.on('data', (chunk: string) => log.write(chunk.replaceAll(this.password, '[redacted]')));
    }

    const deadline = Date.now() + START_TIMEOUT_MS;

    while (Date.now() < deadline) {
      if (this.child.exitCode !== null) throw new Error(`server exited during startup (${this.child.exitCode}); see server.txt`);

      try {
        if ((await fetch(`${this.base}/api/health`, { signal: AbortSignal.timeout(1000) })).ok) {
          serverStartMs = Date.now() - begin;

          return;
        }
      } catch {
        /* not listening yet */
      }

      await delay(250);
    }

    throw new Error(`server start timed out after ${START_TIMEOUT_MS / 1000} s`);
  }
  async close() {
    const child = this.child;

    if (child && child.exitCode === null && child.signalCode === null) {
      // SIGTERM runs the server's shutdown, which flushes the spans that ended (FAILURE-LIST T13).
      child.kill('SIGTERM');
      const exited = await Promise.race([once(child, 'exit').then(() => true), delay(30_000).then(() => false)]);

      if (!exited) {
        child.kill('SIGKILL');
        await once(child, 'exit');
      }
    }

    if (this.composeStarted) {
      this.composeStarted = false;
      execFileSync('docker', [...this.compose, 'down', '--volumes', '--remove-orphans'], { stdio: 'ignore', timeout: 90_000, env: this.env() });
    }

    if (this.ownData) {
      fs.rmSync(DATA, { recursive: true, force: true });
      this.ownData = false;
    }
  }
}

class Client {
  cookie = '';
  constructor(readonly base: string) {}
  /** One measured call: counted under `op`, whatever the outcome. */
  async call(op: string, route: string, method = 'GET', body?: unknown): Promise<any> {
    const headers: Record<string, string> = { Origin: this.base, Accept: 'application/json' };

    if (this.cookie) headers.Cookie = this.cookie;

    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const begin = performance.now();

    const response = await fetch(new URL(route, this.base), {
      method,
      headers,
      redirect: 'manual',
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });

    const text = await response.text();
    const ms = performance.now() - begin;
    const row = (ops[op] ??= { count: 0, errors: 0, statuses: {}, ms: [] });
    row.count++;
    row.ms.push(Math.round(ms * 10) / 10);
    row.statuses[response.status] = (row.statuses[response.status] ?? 0) + 1;

    if (response.status >= 400) row.errors++;

    if (op === 'sign-up')
      this.cookie = response.headers
        .getSetCookie()
        .map((c) => c.split(';')[0])
        .join('; ');

    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }
}

/** Deterministic page text: the same iteration gives the same words and size on every run (W6). */
function markdown(i: number) {
  const words = ['harbor', 'lantern', 'meadow', 'quartz', 'ripple', 'summit', 'timber', 'velvet'];
  const lines = [`# Note ${i}`, ''];

  for (let p = 0; p < 4 + (i % 5); p++) lines.push(Array.from({ length: 40 }, (_, w) => words[(i + p + w) % words.length]).join(' '), '');

  if (i > 0) lines.push(`See [[Note ${i - 1}]].`);

  return lines.join('\n');
}

const stack = new Stack();

let finishing = false;

async function finish(reason?: string) {
  if (finishing) return;
  finishing = true;

  if (reason) {
    status = 'FAIL';
    failure = reason;
  }

  try {
    await stack.close();
    cleanupDone = true;
  } catch (error) {
    failure = `${failure ? `${failure}; ` : ''}cleanup failed: ${String(error)}`;
    status = 'FAIL';
  }

  writeRecord();
}

const timer = setTimeout(() => void finish('budget of 30 minutes exhausted').then(() => process.exit(1)), BUDGET_MS);

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void finish(`interrupted by ${signal}`).then(() => process.exit(1)));

try {
  await stack.open();
  const api = new Client(stack.base);
  await api.call('sign-up', '/api/auth/sign-up/email', 'POST', { email: BOOTSTRAP_EMAIL, name: 'Dana Whitfield', password: PASSWORD });
  assert.ok(api.cookie, 'bootstrap sign-up must set a session cookie');
  const space = await api.call('space-create', '/api/spaces', 'POST', { name: 'Workload' });
  const slug = String(space?.slug ?? '');
  assert.ok(slug, 'the space needs a slug');

  for (let i = 0; i < iterations; i++) {
    const page = await api.call('page-create', '/api/pages', 'POST', { space: slug, parentPath: '', title: `Note ${i}` });
    const id = String(page?.id ?? '');
    assert.ok(id, `page ${i} was not created`);
    const saved = await api.call('page-save', `/api/pages/${id}`, 'PUT', { markdown: markdown(i) });

    if (saved?.indexPending === true) signals.saveIndexPending++;
    await api.call('page-read', `/api/pages/${id}`);
    await api.call('page-meta', `/api/pages/${id}/meta`);
    await api.call('backlinks', `/api/pages/${id}/backlinks`);

    if (i % 4 === 3) {
      await api.call('tree', `/api/spaces/${slug}/tree`);
      await api.call('sotai_search', `/api/search?q=lantern&space=${encodeURIComponent(slug)}&limit=50`);
    }
  }

  status = Object.values(ops).some((op) => op.errors > 0) ? 'FAIL' : 'PASS';

  if (status === 'FAIL') failure = 'some calls answered 4xx or 5xx; see operations';
} catch (error) {
  failure = error instanceof Error ? error.message : String(error);
  status = 'FAIL';
} finally {
  clearTimeout(timer);
  await finish();
}

console.log(`${status} ${version} run ${runId}${failure ? `: ${failure}` : ''}`);

console.log(`Record: ${path.relative(ROOT, path.join(folder, 'run.json'))}`);

console.log(`Reproduce: ${command}`);

process.exit(status === 'PASS' ? 0 : 1);
