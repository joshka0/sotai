// Disposable stack, adapted from the live-session gate for real process faults.
// PostgreSQL 17 and Redis 7 in a new Compose project, and the repository
// server (`server/index.ts`) as a child process. The stack refuses occupied
// ports, an existing `data/` and an existing `.env`, and removes everything
// it started on close. Same isolation rules as `e2e/auth/run.ts`.

import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { randomBytes, randomUUID } from 'node:crypto';

export const ROOT = path.resolve(import.meta.dirname, '../..');

export const DATA = path.join(ROOT, 'data');

export const BOOTSTRAP_EMAIL = 'bootstrap@example.com';

export interface Ports { server: number; postgres: number; redis: number }

// Defaults avoid the ports of e2e/auth and e2e/authz-http (4880-4884, 5480, 6380, 8088).
export const DEFAULT_PORTS: Ports = { server: 5299, postgres: 5899, redis: 6799 };

async function freePort(port: number) {
  const probe = net.createServer();
  await new Promise<void>((resolve, reject) => {
    probe.once('error', () => reject(new Error(`port ${port} is in use; the gate does not stop its owner`)));
    probe.listen(port, '127.0.0.1', () => probe.close(() => resolve()));
  });
}

async function exited(child: ChildProcess, ms: number) {
  if (child.exitCode !== null || child.signalCode !== null) return true;

  return Promise.race([once(child, 'exit').then(() => true), delay(ms).then(() => false)]);
}

export function redact(text: string) {
  return text
    .replace(/(\/api\/invite\/)[^/\s"?]+/g, '$1[redacted]')
    .replace(/((?:S3_SECRET_KEY|secretAccessKey)["']?\s*[:=]\s*["']?)[^\s,"']+/gi, '$1[redacted]')
    .replace(/(postgres(?:ql)?:\/\/[^:\s]+:)[^@\s]+@/gi, '$1[redacted]@')
    .replaceAll(ROOT, '<repository>')
    .replace(/("url":\s*"[^"?]*)\?[^"\n]*/g, '$1?[redacted]')
    .replace(/(share=)[^&\s"]+/g, '$1[redacted]')
    .replace(/(\/(?:api\/)?share\/)[^/\s"?]+/g, '$1[redacted]')
    .replace(/(Bearer\s+)[^\s"]+/gi, '$1[redacted]')
    .replace(/((?:access_token|refresh_token|client_secret|password|cookie|authorization|token)["']?\s*[:=]\s*["']?)[^\s,"']+/gi, '$1[redacted]');
}

export class Stack {
  readonly project = `sotai-removal-regression-${process.pid}-${randomUUID().slice(0, 8)}`;
  readonly ports = DEFAULT_PORTS;
  readonly base: string;
  private compose: string[];
  private password = randomBytes(24).toString('base64url');
  private server: ChildProcess | undefined;
  private composeStarted = false;
  private ownData = false;
  private log: fs.WriteStream | undefined;
  serverPids: number[] = [];

  constructor(readonly logFile: string) {
    this.base = `http://127.0.0.1:${this.ports.server}`;
    this.compose = ['compose', '-p', this.project, '-f', path.join(ROOT, 'e2e/user-removal/regression-compose.yaml')];
  }

  private composeEnv() {
    return {
      ...process.env,
      REMOVAL_REGRESSION_DATABASE_PASSWORD: this.password,
      REMOVAL_REGRESSION_PG_PORT: String(this.ports.postgres),
      REMOVAL_REGRESSION_REDIS_PORT: String(this.ports.redis),
      REMOVAL_REGRESSION_S3_SECRET: this.password,
    };
  }

  async open(startServer = true) {
    assert.ok(!fs.existsSync(DATA), 'data/ already exists; the gate needs a clean worktree');
    assert.ok(!fs.existsSync(path.join(ROOT, '.env')), '.env exists; the gate refuses to read local credentials');

    for (const port of [this.ports.server, this.ports.postgres, this.ports.redis, 5999]) await freePort(port);
    fs.mkdirSync(path.dirname(this.logFile), { recursive: true });
    this.log = fs.createWriteStream(this.logFile);
    this.ownData = true;
    this.composeStarted = true;

    try {
      execFileSync('docker', [...this.compose, 'up', '-d', '--wait', '--wait-timeout', '120'], { stdio: 'pipe', timeout: 180_000, env: this.composeEnv() });
    } catch (error) {
      const stderr = error instanceof Error && 'stderr' in error && Buffer.isBuffer(error.stderr) ? error.stderr.toString() : String(error);
      throw new Error(`private Compose startup failed: ${redact(stderr.replaceAll(this.password, '[redacted]'))}`);
    }

    fs.mkdirSync(DATA, { recursive: true });

    if (startServer) await this.start();
  }

  assetEnv() {
    return { ASSET_BACKEND: 's3', S3_ENDPOINT: 'http://127.0.0.1:5999', S3_REGION: 'us-east-1', S3_ACCESS_KEY: 'theme-gate', S3_SECRET_KEY: this.password, S3_BUCKET: 'theme-gate', OCR_MAX_PAGES: '8' };
  }

  databaseUrl() {
    const url = new URL(`postgresql://127.0.0.1:${this.ports.postgres}/live_gate`);
    url.username = 'gate';
    url.password = this.password;

    return url.href;
  }

  async start(themeFile?: string, pollMs = 250, validationProbe = false) {
    const env = {
      PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR,
      NODE_ENV: 'production',
      PORT: String(this.ports.server), PUBLIC_URL: this.base,
      FOLIO_BOOTSTRAP_ADMIN_EMAIL: BOOTSTRAP_EMAIL,
      FOLIO_SESSION_TTL_SECONDS: '3600',
      DATABASE_URL: this.databaseUrl(),
      REDIS_URL: `redis://127.0.0.1:${this.ports.redis}`,
      FOLIO_SECRET: 'authz-live-gate-local-fixture-only-32-bytes-minimum',
      SENTRY_DSN: '', SENTRY_AUTH_TOKEN: '', POSTHOG_API_KEY: '',
      ...this.assetEnv(),
      ...(themeFile ? { THEME_FILE: themeFile } : {}),
      CHROMIUM_PATH: process.env.CHROMIUM_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    };

    const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    this.server = child;

    if (child.pid) this.serverPids.push(child.pid);
    this.log?.write(`START pid=${child.pid}\n`);

    for (const stream of [child.stdout, child.stderr]) if (stream) createInterface({ input: stream, crlfDelay: Infinity }).on('line', (line: string) => this.log?.write(redact(line.replaceAll(this.password, '[redacted]')) + '\n'));
    const deadline = Date.now() + 180_000;

    while (Date.now() < deadline) {
      if (child.exitCode !== null || child.signalCode !== null) {
        if (validationProbe) return { ready: false, code: child.exitCode, signal: child.signalCode };
        throw new Error(`server exited during startup (${child.exitCode ?? child.signalCode}); see the server log`);
      }

      try {
        const r = await fetch(`${this.base}/api/health`, { signal: AbortSignal.timeout(1000) });

        if (r.ok) return { ready: true, code: null, signal: null };
      } catch {
        // The server has not opened its listener yet.
      }

      await delay(pollMs);
    }

    throw new Error('server start timed out after 180 s; see the server log');
  }

  async stop(signal: 'SIGTERM' | 'SIGKILL' = 'SIGTERM') {
    const child = this.server;

    if (!child) return;

    if (child.exitCode === null && child.signalCode === null) {
      child.kill(signal);
      assert.ok(await exited(child, 10_000), `owned server ${child.pid} did not stop`);
    }

    for (const stream of [child.stdout, child.stderr]) if (stream && !stream.closed) await once(stream, 'close');
    const log = this.log;

    if (log) await new Promise<void>(resolve => log.write('', () => resolve()));
  }

  get alive() { return Boolean(this.server && this.server.exitCode === null && this.server.signalCode === null); }

  postgres(action: 'stop' | 'start') {
    execFileSync('docker', [...this.compose, action, 'postgres'], { stdio: 'ignore', timeout: 30_000, env: this.composeEnv() });
  }

  releaseData() {
    assert.ok(!this.alive, 'stop the server before releasing its data');

    if (this.ownData) { fs.rmSync(DATA, { recursive: true, force: true }); this.ownData = false; }
  }

  async close() {
    const child = this.server;
    this.server = undefined;

    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM');

      if (!(await exited(child, 8000))) { child.kill('SIGKILL'); await exited(child, 3000); }
    }

    if (this.composeStarted) {
      execFileSync('docker', [...this.compose, 'down', '--volumes', '--remove-orphans'], { stdio: 'ignore', timeout: 90_000, env: this.composeEnv() });

      // A failed Compose up can finish sibling create calls after down returns.
      for (let pass = 0; pass < 3; pass++) {
        await delay(400);

        for (const [kind, format] of [['container', '{{.ID}}'], ['volume', '{{.Name}}'], ['network', '{{.ID}}']] as const) {
          const ids = execFileSync('docker', [kind, 'ls', ...(kind === 'container' ? ['-a'] : []), '--filter', `label=com.docker.compose.project=${this.project}`, '--format', format], { encoding: 'utf8', timeout: 30_000 }).trim().split('\n').filter(Boolean);

          if (ids.length) execFileSync('docker', [kind, 'rm', ...(kind === 'container' ? ['-f'] : []), ...ids], { stdio: 'ignore', timeout: 30_000 });
        }
      }

      for (const kind of ['container', 'volume', 'network']) {
        const ids = execFileSync('docker', [kind, 'ls', ...(kind === 'container' ? ['-a'] : []), '--filter', `label=com.docker.compose.project=${this.project}`, '-q'], { encoding: 'utf8', timeout: 30_000 }).trim();
        assert.equal(ids, '', `owned ${kind} resources remain after cleanup`);
      }

      this.composeStarted = false;
    }

    if (this.ownData) { fs.rmSync(DATA, { recursive: true, force: true }); this.ownData = false; }

    const log = this.log;
    this.log = undefined;

    if (log) await new Promise<void>((resolve) => log.end(resolve));
  }
}
