import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { ports } from './ports.ts';
import { setTimeout as delay } from 'node:timers/promises';

export const ROOT = path.resolve(import.meta.dirname, '../..');

export const DATA = path.join(ROOT, 'data');

export const BASELINE = 'c40e571771f42d711b535098277695e8e88b2572';

export const redact = (text: string) =>
  text
    .replace(/((?:cookie|authorization|password|access_token|refresh_token|client_secret|guestToken)["']?\s*[:=]\s*["']?)[^\s,"']+/gi, '$1[redacted]')
    .replace(/(\/api\/invite\/)[^/\s"?]+/g, '$1[redacted]');

export class Stack {
  readonly project = `sotai-bedrock-gate-${process.pid}-${Date.now()}`;
  readonly base = `http://127.0.0.1:${ports.app}`;
  readonly pids: number[] = [];
  readonly password = randomBytes(24).toString('hex');
  private server: ChildProcess | undefined;
  private composeStarted = false;
  private ownData = false;
  private log: fs.WriteStream | undefined;
  constructor(
    readonly folder: string,
    readonly options: { environment?: Record<string, string>; preload?: string } = {},
  ) {}
  databaseUrl() {
    const url = new URL(`postgresql://127.0.0.1:${ports.db}/bedrock_gate`);
    url.username = 'gate';
    url.password = this.password;

    return url.href;
  }
  docker(args: string[]) {
    return execFileSync('docker', ['compose', '-p', this.project, '-f', path.join(import.meta.dirname, 'compose.yaml'), ...args], {
      encoding: 'utf8',
      timeout: 180_000,
      env: { ...process.env, BEDROCK_GATE_DB_PASSWORD: this.password, BEDROCK_GATE_DB_PORT: String(ports.db), BEDROCK_GATE_REDIS_PORT: String(ports.redis) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  }
  async open() {
    assert.ok(!fs.existsSync(DATA), 'data/ exists; do not touch another owner’s data');
    assert.ok(!fs.existsSync(path.join(ROOT, '.env')), '.env exists; refuse local secrets');

    for (const port of Object.values(ports)) {
      const probe = net.createServer();
      await new Promise<void>((resolve, reject) => {
        probe.once('error', reject);
        probe.listen(port, '127.0.0.1', () => probe.close(() => resolve()));
      });
    }

    this.composeStarted = true;
    this.docker(['up', '-d', '--wait', '--wait-timeout', '120']);
    fs.mkdirSync(path.join(DATA, 'gate-home'), { recursive: true });
    this.ownData = true;
    this.log = fs.createWriteStream(path.join(this.folder, 'server.txt'));
    await this.start();
  }
  async start(extra: Record<string, string> = {}, allowRefusal = false) {
    const child = spawn(
      process.execPath,
      ['--import', this.options.preload ?? path.join(import.meta.dirname, 'isolate.mjs'), '--import', 'tsx', 'server/index.ts'],
      {
        cwd: ROOT,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          PATH: process.env.PATH,
          TMPDIR: process.env.TMPDIR,
          HOME: path.join(DATA, 'gate-home'),
          NODE_ENV: 'test',
          PORT: String(ports.app),
          PUBLIC_URL: this.base,
          DATABASE_URL: this.databaseUrl(),
          REDIS_URL: `redis://127.0.0.1:${ports.redis}`,
          FOLIO_BOOTSTRAP_ADMIN_EMAIL: 'admin@example.com',
          FOLIO_SECRET: 'bedrock-gate-local-authentication-fixture-only',
          AWS_REGION: 'eu-west-1',
          AWS_ACCESS_KEY_ID: 'AKIDBEDROCKGATEFIXTURE',
          AWS_SECRET_ACCESS_KEY: 'invented-local-simulator-only',
          AWS_ENDPOINT_URL_BEDROCK_RUNTIME: `http://127.0.0.1:${ports.bedrock}`,
          AWS_EC2_METADATA_DISABLED: 'true',
          AWS_CONFIG_FILE: path.join(DATA, 'absent-config'),
          AWS_SHARED_CREDENTIALS_FILE: path.join(DATA, 'absent-credentials'),
          CURSOR_API_KEY: 'invented-cursor-environment-sentinel',
          SENTRY_DSN: '',
          SENTRY_AUTH_TOKEN: '',
          POSTHOG_API_KEY: '',
          BEDROCK_GATE_EGRESS_RECEIPT: path.join(this.folder, 'egress.jsonl'),
          ...this.options.environment,
          ...extra,
        },
      },
    );

    this.server = child;

    if (child.pid) this.pids.push(child.pid);

    for (const stream of [child.stdout, child.stderr])
      stream?.on('data', (chunk) => this.log?.write(redact(String(chunk).replaceAll(this.password, '[redacted]'))));
    const deadline = Date.now() + 600_000;

    while (Date.now() < deadline) {
      if (child.exitCode !== null || child.signalCode !== null) {
        if (allowRefusal && child.exitCode !== 0) return false;
        throw new Error(`server exited during setup: ${child.exitCode ?? child.signalCode}`);
      }

      try {
        if ((await fetch(`${this.base}/api/health`, { signal: AbortSignal.timeout(500) })).ok) return true;
      } catch {}

      await delay(100);
    }

    throw new Error('server setup timeout after 600 seconds');
  }
  async stop() {
    const child = this.server;
    this.server = undefined;

    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    child.kill('SIGTERM');

    for (let n = 0; n < 80 && child.exitCode === null && child.signalCode === null; n++) await delay(100);

    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL');

      for (let n = 0; n < 30 && child.exitCode === null && child.signalCode === null; n++) await delay(100);
    }

    assert.ok(child.exitCode !== null || child.signalCode !== null, 'owned server did not stop');
  }
  async restart(extra: Record<string, string> = {}, allowRefusal = false) {
    await this.stop();

    return this.start(extra, allowRefusal);
  }
  async close() {
    await this.stop();

    if (this.composeStarted) {
      this.docker(['down', '--volumes', '--remove-orphans']);

      for (const kind of ['container', 'volume', 'network']) {
        const remaining = execFileSync(
          'docker',
          [kind, 'ls', ...(kind === 'container' ? ['-a'] : []), '--filter', `label=com.docker.compose.project=${this.project}`, '-q'],
          { encoding: 'utf8' },
        ).trim();

        assert.equal(remaining, '', `owned ${kind} resources remain`);
      }
    }

    if (this.ownData) fs.rmSync(DATA, { recursive: true, force: true });
    const log = this.log;
    this.log = undefined;

    if (log) await new Promise<void>((resolve) => log.end(resolve));
  }
}
