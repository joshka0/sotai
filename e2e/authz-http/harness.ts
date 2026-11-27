// Targets of the HTTP gate. A target is something that listens on the
// sign-in gate's base URL (http://127.0.0.1:4880) and can be reset.
//
// - ServerTarget runs the repository server with PostgreSQL, Redis and the
//   OIDC mock of e2e/auth (same compose file, ports and environment), with
//   the gate clock preloaded. Compose projects are named sotai-http-gate-*.
// - The stub targets live in stub.ts.

import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { randomBytes, randomUUID } from 'node:crypto';
import { serverEnvironment } from '../auth/api.ts';
import * as auth from '../auth/client.ts';

export const ROOT = path.resolve(import.meta.dirname, '../..');

export const ARTIFACTS = path.join(ROOT, 'e2e/authz-http/artifacts');

export const SCIM_TOKEN = 'sotai-http-gate-scim-local-fixture-token';

export const CLOCK_PORT = 4884;

export interface Target {
  label: string;
  // Fresh instance: empty storage, server restarted.
  reset(): Promise<void>;
  // Sets the server clock (ms since epoch). The clock runs on from there.
  setClock(ms: number): Promise<void>;
  // Entra SSO sign-in of `email`. Returns the session cookie, or undefined
  // when the sign-in is refused.
  // With `oid`, the ID token carries that Entra object id (rule 98).
  sso(email: string, oid?: string): Promise<string | undefined>;
  close(): Promise<void>;
  // Lines for the report: what ran and how.
  describe(): string[];
}

export class GateSetupError extends Error {}

async function freePort(port: number) {
  const probe = net.createServer();
  await new Promise<void>((resolve, reject) => {
    probe.once('error', () => reject(new GateSetupError(`port ${port} is in use; another gate or server owns it`)));
    probe.listen(port, '127.0.0.1', () => probe.close(() => resolve()));
  });
}

export async function requirePorts(ports: number[]) {
  for (const port of ports) await freePort(port);
}

async function exited(child: ChildProcess, ms: number) {
  if (child.exitCode !== null || child.signalCode !== null) return true;

  return Promise.race([once(child, 'exit').then(() => true), delay(ms).then(() => false)]);
}

// Same redaction as the sign-in gate: no URL queries, secrets or tokens in logs.
function redact(text: string) {
  return text
    .replace(/(\/api\/invite\/)[^/\s"?]+/g, '$1[redacted]')
    .replaceAll(ROOT, '<repository>')
    .replace(/("url":\s*"[^"?]*)\?[^"\n]*/g, '$1?[redacted]')
    .replace(/(Bearer\s+)[^\s"]+/gi, '$1[redacted]')
    .replace(/((?:access_token|refresh_token|id_token|client_secret|password|cookie|authorization|token)["']?\s*[:=]\s*["']?)[^\s,"']+/gi, '$1[redacted]');
}

// Entra sign-in whose ID token carries `oid` (the opt-in claim of the OIDC
// mock). Same flow as auth.sso, which sends no oid.
async function microsoftSignIn(email: string, oid: string): Promise<auth.Browser> {
  auth.success(await auth.http(`${auth.issuer}/control`, 'POST', { email, mode: 'valid', tenant: auth.tenant, oid }), 'configure OIDC mock');
  const browser = new auth.Browser();
  const start = auth.success(await auth.http(auth.routes.sso, 'POST', auth.ssoBody(), {}, browser), 'start SSO');
  let url = auth.field(start.body, 'url');

  for (let i = 0; i < 8; i++) {
    const target = new URL(url, auth.base);

    if (![auth.base, auth.issuer].includes(target.origin)) throw new Error('SSO redirect left the local fixture');

    if (target.origin === auth.base && !target.pathname.startsWith('/api/auth/')) break;
    const step = await auth.http(target.href, 'GET', undefined, {}, browser);
    const location = step.headers.get('location');

    if (!location) break;
    url = new URL(location, target).href;
  }

  return browser;
}

export class ServerTarget implements Target {
  label = 'server';
  private project = `sotai-http-gate-${process.pid}-${randomUUID().slice(0, 8)}`;
  private compose = ['compose', '-p', this.project, '-f', path.join(ROOT, 'e2e/auth/compose.yaml')];
  private databaseURL = new URL('postgresql://127.0.0.1:5480/auth_gate');
  private server: ChildProcess | undefined;
  private log: fs.WriteStream | undefined;
  private started = false;
  private ownData = false;
  private resets = 0;
  private startupMs: number[] = [];
  private data = path.join(ROOT, 'data');

  async open() {
    assert.ok(!fs.existsSync(this.data), 'data/ already exists; use a clean worktree for the gate');
    assert.ok(!fs.existsSync(path.join(ROOT, '.env')), '.env exists; the gate refuses to read local credentials');
    await requirePorts([4880, 4881, 5480, 6380, 8088, CLOCK_PORT]);
    this.databaseURL.username = 'gate';
    this.databaseURL.password = randomBytes(24).toString('base64url');
    process.env.AUTH_GATE_DATABASE_PASSWORD = this.databaseURL.password;
    fs.mkdirSync(ARTIFACTS, { recursive: true });
    this.log = fs.createWriteStream(path.join(ARTIFACTS, 'server.txt'));
    this.ownData = true;
    this.started = true;
    execFileSync('docker', [...this.compose, 'up', '-d', '--wait', '--wait-timeout', '120'], { stdio: 'ignore', timeout: 180_000 });
  }

  describe() {
    const avg = this.startupMs.length ? (this.startupMs.reduce((a, b) => a + b, 0) / this.startupMs.length / 1000).toFixed(1) : '-';

    return [
      `Target: the repository server (\`server/index.ts\`) with PostgreSQL 17, Redis 7 and the OIDC mock of \`e2e/auth/compose.yaml\`, Compose project \`${this.project}\`.`,
      `Server resets: ${this.resets}. Mean start time: ${avg} s. Server log: \`e2e/authz-http/artifacts/server.txt\`.`,
    ];
  }

  private async stopServer() {
    const child = this.server;
    this.server = undefined;

    if (!child) return;

    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM');

      if (!(await exited(child, 5000))) {
        child.kill('SIGKILL');
        await exited(child, 3000);
      }
    }
  }

  async reset() {
    await this.stopServer();
    execFileSync('docker', [...this.compose, 'exec', '-T', 'postgres', 'psql', '-U', 'gate', '-d', 'auth_gate', '-v', 'ON_ERROR_STOP=1', '-c', 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;'], { stdio: 'ignore' });
    execFileSync('docker', [...this.compose, 'exec', '-T', 'redis', 'redis-cli', 'FLUSHDB'], { stdio: 'ignore' });

    if (this.ownData) fs.rmSync(this.data, { recursive: true, force: true });

    const env = {
      PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR,
      NODE_ENV: 'development', ...serverEnvironment(true),
      DATABASE_URL: this.databaseURL.href,
      REDIS_URL: 'redis://127.0.0.1:6380',
      SOTAI_SECRET: 'authz-http-gate-local-fixture-only-32-bytes-minimum',
      SOTAI_SCIM_TOKEN: SCIM_TOKEN,
      AUTHZ_HTTP_GATE_CLOCK_PORT: String(CLOCK_PORT),
      SENTRY_DSN: '', SENTRY_AUTH_TOKEN: '', POSTHOG_API_KEY: '',
    };

    const begin = Date.now();
    const child = spawn(process.execPath, ['--import', './e2e/authz-http/clock.mjs', '--import', 'tsx', 'server/index.ts'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    this.server = child;
    this.resets++;
    this.log?.write(`RESET ${this.resets} pid=${child.pid}\n`);

    for (const stream of [child.stdout, child.stderr]) {
      stream?.setEncoding('utf8');
      stream?.on('data', (chunk: string) => this.log?.write(redact(chunk)));
    }

    const deadline = Date.now() + 120_000;

    while (Date.now() < deadline) {
      if (child.exitCode !== null || child.signalCode !== null) throw new GateSetupError(`server exited during startup (${child.exitCode ?? child.signalCode}); see artifacts/server.txt`);

      try {
        const r = await fetch('http://127.0.0.1:4880/api/health', { signal: AbortSignal.timeout(1000) });

        if (r.ok) {
          this.startupMs.push(Date.now() - begin);

          return;
        }
      } catch {
        // The server has not opened its listener yet.
      }

      await delay(250);
    }

    throw new GateSetupError('server start timed out after 120 s; see artifacts/server.txt');
  }

  async setClock(ms: number) {
    const r = await fetch(`http://127.0.0.1:${CLOCK_PORT}/clock`, { method: 'PUT', body: JSON.stringify({ now: ms }), signal: AbortSignal.timeout(5000) });

    if (r.status !== 204) throw new GateSetupError(`gate clock refused: ${r.status}`);
  }

  async sso(email: string, oid?: string) {
    try {
      const browser = oid === undefined ? (await auth.sso(email)).browser : await microsoftSignIn(email, oid);
      const session = await auth.http('/api/auth/get-session', 'GET', undefined, { cookie: browser.cookie });

      return session.status === 200 && session.body?.user?.email === email ? browser.cookie : undefined;
    } catch {
      return undefined;
    }
  }

  async close() {
    await this.stopServer();

    if (this.started) {
      try {
        execFileSync('docker', [...this.compose, 'down', '--volumes', '--remove-orphans'], { stdio: 'ignore', timeout: 60_000 });
      } finally {
        this.started = false;
      }
    }

    if (this.ownData) fs.rmSync(this.data, { recursive: true, force: true });

    if (this.log) await new Promise<void>((resolve) => this.log!.end(resolve));
  }
}
