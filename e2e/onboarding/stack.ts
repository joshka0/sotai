// Disposable stack, adapted from e2e/theme/stack.ts. PostgreSQL 17, Redis 7
// and MinIO in a new Compose project, and the repository server as a child.
// `instance()` gives an empty instance: a new database, an empty `data/` and
// a flushed Redis, so each first-run scenario starts with no space at all.

import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { randomBytes, randomUUID } from 'node:crypto';
import { redact as baseRedact } from '../theme/stack.ts';
import { OIDC } from './mocks.ts';

export const ROOT = path.resolve(import.meta.dirname, '../..');

export const DATA = path.join(ROOT, 'data');

export const BOOTSTRAP_EMAIL = 'admin@example.com';

export const SCIM_TOKEN = 'onboarding-gate-scim-fixture-token';

// Distinct from every other gate (4870-4994, 5094-5998, 6379-6698, 8088).
export const PORTS = { server: 5310, postgres: 5810, redis: 6710, s3: 5910, oidc: 8310, confluence: 8311 };

export const redact = (text: string) => baseRedact(text).replaceAll(SCIM_TOKEN, '[redacted]');

export async function freePort(port: number) {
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

export class Stack {
  readonly project = `sotai-onboarding-gate-${process.pid}-${randomUUID().slice(0, 8)}`;
  readonly base = `http://127.0.0.1:${PORTS.server}`;
  private compose: string[];
  private password = randomBytes(24).toString('base64url');
  private server: ChildProcess | undefined;
  private composeStarted = false;
  private ownData = false;
  private log: fs.WriteStream | undefined;
  private database = 'onboarding_gate';
  private databases = 0;
  serverPids: number[] = [];
  startMs: number[] = [];

  constructor(readonly logFile: string) {
    this.compose = ['compose', '-p', this.project, '-f', path.join(ROOT, 'e2e/onboarding/compose.yaml')];
  }
  private composeEnv() {
    return {
      ...process.env,
      ONBOARDING_GATE_DATABASE_PASSWORD: this.password,
      ONBOARDING_GATE_PG_PORT: String(PORTS.postgres),
      ONBOARDING_GATE_REDIS_PORT: String(PORTS.redis),
      ONBOARDING_GATE_S3_PORT: String(PORTS.s3),
      ONBOARDING_GATE_S3_SECRET: this.password,
    };
  }
  private docker(args: string[], timeout = 60_000) {
    return execFileSync('docker', [...this.compose, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout, env: this.composeEnv() });
  }
  async open() {
    assert.ok(!fs.existsSync(DATA), 'data/ already exists; the gate needs a clean worktree');
    assert.ok(!fs.existsSync(path.join(ROOT, '.env')), '.env exists; the gate refuses to read local credentials');

    for (const port of Object.values(PORTS)) await freePort(port);
    fs.mkdirSync(path.dirname(this.logFile), { recursive: true });
    this.log = fs.createWriteStream(this.logFile);
    this.composeStarted = true;

    try {
      this.docker(['up', '-d', '--wait', '--wait-timeout', '120'], 180_000);
    } catch (error) {
      const stderr = error instanceof Error && 'stderr' in error ? String(error.stderr) : String(error);
      throw new Error(`private Compose startup failed: ${redact(stderr.replaceAll(this.password, '[redacted]'))}`);
    }
  }
  assetEnv() {
    return {
      ASSET_BACKEND: 's3',
      S3_ENDPOINT: `http://127.0.0.1:${PORTS.s3}`,
      S3_REGION: 'us-east-1',
      S3_ACCESS_KEY: 'onboarding-gate',
      S3_SECRET_KEY: this.password,
      S3_BUCKET: 'onboarding-gate',
    };
  }
  databaseUrl(name = this.database) {
    const url = new URL(`postgresql://127.0.0.1:${PORTS.postgres}/${name}`);
    url.username = 'gate';
    url.password = this.password;

    return url.href;
  }
  /** Stop the server and start it on an empty instance: new database, empty data/, flushed Redis. */
  async instance(label: string, env: Record<string, string> = {}) {
    await this.stop();
    this.database = `onboarding_${++this.databases}`;
    this.docker(['exec', '-T', 'postgres', 'createdb', '-U', 'gate', this.database]);
    this.docker(['exec', '-T', 'redis', 'redis-cli', 'FLUSHALL']);

    if (this.ownData) fs.rmSync(DATA, { recursive: true, force: true });
    fs.mkdirSync(DATA, { recursive: true });
    this.ownData = true;
    this.log?.write(`INSTANCE ${label} database=${this.database}\n`);
    await this.start(env);
  }
  /** Restart the server on the current database, with changed settings. */
  async restart(env: Record<string, string> = {}) {
    await this.stop();
    await this.start(env);
  }
  private async start(extra: Record<string, string>) {
    const env = {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      TMPDIR: process.env.TMPDIR,
      NODE_ENV: 'production',
      PORT: String(PORTS.server),
      PUBLIC_URL: this.base,
      SOTAI_BOOTSTRAP_ADMIN_EMAIL: BOOTSTRAP_EMAIL,
      SOTAI_SESSION_TTL_SECONDS: '3600',
      DATABASE_URL: this.databaseUrl(),
      REDIS_URL: `redis://127.0.0.1:${PORTS.redis}`,
      SOTAI_SECRET: 'onboarding-gate-local-fixture-only-32-bytes-minimum',
      SOTAI_SCIM_TOKEN: SCIM_TOKEN,
      ENTRA_TENANT_ID: OIDC.tenant,
      ENTRA_CLIENT_ID: OIDC.client,
      ENTRA_CLIENT_SECRET: OIDC.secret,
      ENTRA_ISSUER: `http://127.0.0.1:${PORTS.oidc}`,
      SENTRY_DSN: '',
      SENTRY_AUTH_TOKEN: '',
      POSTHOG_API_KEY: '',
      ...this.assetEnv(),
      ...extra,
    };

    const begin = Date.now();
    const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    this.server = child;

    if (child.pid) this.serverPids.push(child.pid);
    this.log?.write(`START pid=${child.pid}\n`);

    for (const stream of [child.stdout, child.stderr])
      createInterface({ input: stream, crlfDelay: Infinity }).on('line', (line) =>
        this.log?.write(redact(line.replaceAll(this.password, '[redacted]')) + '\n'),
      );
    const deadline = Date.now() + 180_000;

    while (Date.now() < deadline) {
      if (child.exitCode !== null || child.signalCode !== null)
        throw new Error(`server exited during startup (${child.exitCode ?? child.signalCode}); see the server log`);

      try {
        if ((await fetch(`${this.base}/api/health`, { signal: AbortSignal.timeout(1000) })).ok) {
          this.startMs.push(Date.now() - begin);

          return;
        }
      } catch {
        /* not listening yet */
      }

      await delay(250);
    }

    throw new Error('server start timed out after 180 s; see the server log');
  }
  async stop() {
    const child = this.server;
    this.server = undefined;

    if (!child) return;

    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM');

      if (!(await exited(child, 10_000))) {
        child.kill('SIGKILL');
        assert.ok(await exited(child, 3000), `owned server ${child.pid} did not stop`);
      }
    }
  }
  async close() {
    await this.stop();

    if (this.composeStarted) {
      execFileSync('docker', [...this.compose, 'down', '--volumes', '--remove-orphans'], { stdio: 'ignore', timeout: 90_000, env: this.composeEnv() });

      for (let pass = 0; pass < 3; pass++) {
        await delay(400);

        for (const [kind, format] of [
          ['container', '{{.ID}}'],
          ['volume', '{{.Name}}'],
          ['network', '{{.ID}}'],
        ] as const) {
          const ids = execFileSync(
            'docker',
            [kind, 'ls', ...(kind === 'container' ? ['-a'] : []), '--filter', `label=com.docker.compose.project=${this.project}`, '--format', format],
            { encoding: 'utf8', timeout: 30_000 },
          )
            .trim()
            .split('\n')
            .filter(Boolean);

          if (ids.length) execFileSync('docker', [kind, 'rm', ...(kind === 'container' ? ['-f'] : []), ...ids], { stdio: 'ignore', timeout: 30_000 });
        }
      }

      for (const kind of ['container', 'volume', 'network']) {
        const ids = execFileSync(
          'docker',
          [kind, 'ls', ...(kind === 'container' ? ['-a'] : []), '--filter', `label=com.docker.compose.project=${this.project}`, '-q'],
          { encoding: 'utf8', timeout: 30_000 },
        ).trim();

        assert.equal(ids, '', `owned ${kind} resources remain after cleanup`);
      }

      this.composeStarted = false;
    }

    if (this.ownData) {
      fs.rmSync(DATA, { recursive: true, force: true });
      this.ownData = false;
    }

    const log = this.log;
    this.log = undefined;

    if (log) await new Promise<void>((resolve) => log.end(resolve));
  }
}
