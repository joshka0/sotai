import assert from 'node:assert/strict';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { Client } from 'pg';

export const ROOT = path.resolve(import.meta.dirname, '../..');

export const DATA = path.join(ROOT, 'data');

export const audience = 'urn:example:task-reminder-service';

export const secret = 'task-reminder-invented-local-key-only';

export const instant = '2026-11-04T07:00:00.000Z';

const offset = z.coerce
  .number()
  .int()
  .min(0)
  .max(30000)
  .parse(process.env.TASK_GATE_PORT_OFFSET ?? 17000);

export const ports = { app: 5320 + offset, peer: 5321 + offset, db: 5820 + offset, redis: 6720 + offset };

export const redact = (s: string) =>
  s
    .replace(/"hostname":"[^"]*"/g, '"hostname":"gate-host"')
    .replace(/((?:cookie|authorization|password|access_token|refresh_token|client_secret)["']?\s*[:=]\s*["']?)[^\s,"']+/gi, '$1[redacted]');

const replySchema = z.object({ kind: z.literal('task-gate-reply'), id: z.string(), value: z.unknown().optional(), error: z.string().optional() });

export type Instance = { child: ChildProcess; port: number; log: string; barriers: Set<string> };

export class HarnessError extends Error {}

export class ProductMissing extends assert.AssertionError {
  constructor(message: string) {
    super({ message });
  }
}

export async function until(check: () => boolean | Promise<boolean>, label: string, ms = 6000) {
  const end = Date.now() + ms;

  while (Date.now() < end) {
    if (await check()) return;
    await delay(20);
  }

  assert.fail(`Timed out: ${label}`);
}

export class Stack {
  readonly project = `sotai-task-gate-${process.pid}-${Date.now()}`;
  readonly password = randomBytes(20).toString('hex');
  readonly base = `http://127.0.0.1:${ports.app}`;
  readonly instances: Instance[] = [];
  readonly pids: number[] = [];
  private composeStarted = false;
  private ownData = false;
  private clockDatabase: Client | undefined;
  now = Date.parse(instant);
  constructor(
    readonly folder: string,
    readonly service: string,
  ) {}
  databaseUrl() {
    const url = new URL(`postgres://gate@127.0.0.1:${ports.db}/task_gate`);
    url.password = this.password;

    return url.href;
  }
  docker(args: string[]) {
    return execFileSync('docker', ['compose', '-p', this.project, '-f', path.join(import.meta.dirname, 'compose.yaml'), ...args], {
      encoding: 'utf8',
      timeout: 180000,
      env: { ...process.env, TASK_GATE_PASSWORD: this.password, TASK_GATE_DB_PORT: String(ports.db), TASK_GATE_REDIS_PORT: String(ports.redis) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  }
  async open() {
    if (fs.existsSync(DATA) || fs.existsSync(path.join(ROOT, '.env'))) throw new HarnessError('Refuse unowned data/ or .env');

    for (const port of Object.values(ports)) {
      const probe = net.createServer();
      await new Promise<void>((resolve, reject) => {
        probe.once('error', reject);
        probe.listen(port, '127.0.0.1', () => probe.close(() => resolve()));
      });
    }

    this.composeStarted = true;
    this.docker(['up', '-d', '--wait', '--wait-timeout', '120']);
    this.clockDatabase = new Client({ connectionString: this.databaseUrl() });
    await this.clockDatabase.connect();
    await this.clockDatabase.query(
      'CREATE SCHEMA task_gate; CREATE TABLE task_gate.clock(singleton boolean PRIMARY KEY CHECK(singleton), instant timestamptz NOT NULL)',
    );
    await this.clockDatabase.query('INSERT INTO task_gate.clock VALUES(true,$1)', [new Date(this.now)]);
    await this.clockDatabase.query(
      'CREATE FUNCTION task_gate.now() RETURNS timestamptz LANGUAGE sql STABLE AS $$ SELECT instant FROM task_gate.clock WHERE singleton $$',
    );
    fs.mkdirSync(path.join(DATA, 'task-gate-home'), { recursive: true });
    this.ownData = true;
    fs.writeFileSync(path.join(DATA, '.task-gate-owner'), this.project);

    return this.start();
  }
  async start(extra: Record<string, string> = {}, port = ports.app, allowRefusal = false) {
    const log = path.join(this.folder, `server-${this.instances.length}-${this.pids.length}.txt`);

    const child = spawn(
      process.execPath,
      ['--import', path.join(import.meta.dirname, 'clock.mjs'), '--import', path.join(ROOT, 'node_modules/tsx/dist/loader.mjs'), 'server/index.ts'],
      {
        cwd: ROOT,
        stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
        env: {
          PATH: process.env.PATH,
          TMPDIR: process.env.TMPDIR,
          HOME: path.join(DATA, 'task-gate-home'),
          NODE_ENV: 'test',
          PORT: String(port),
          PUBLIC_URL: this.base,
          DATABASE_URL: this.databaseUrl(),
          REDIS_URL: `redis://127.0.0.1:${ports.redis}`,
          SOTAI_SECRET: secret,
          SOTAI_BOOTSTRAP_ADMIN_EMAIL: 'admin@example.com',
          AGENT_SERVICE_URL: this.service,
          AGENT_SERVICE_AUDIENCE: audience,
          TASK_REMINDER_TIME_ZONE: 'Europe/Helsinki',
          TASK_GATE_NOW: String(this.now),
          TASK_GATE_CLOCK_RECEIPT: path.join(this.folder, 'clock.jsonl'),
          TASK_GATE_SQL_RECEIPT: path.join(this.folder, 'sql.jsonl'),
          BEDROCK_GATE_EGRESS_RECEIPT: path.join(this.folder, 'egress.jsonl'),
          AWS_EC2_METADATA_DISABLED: 'true',
          SENTRY_DSN: '',
          SENTRY_AUTH_TOKEN: '',
          POSTHOG_API_KEY: '',
          ...extra,
        },
      },
    );

    const instance: Instance = { child, port, log, barriers: new Set() };
    this.instances.push(instance);

    if (child.pid) this.pids.push(child.pid);
    child.on('message', (value) => {
      const barrier = z.object({ kind: z.literal('barrier'), name: z.string() }).safeParse(value);

      if (barrier.success) instance.barriers.add(barrier.data.name);
    });

    for (const stream of [child.stdout, child.stderr])
      stream?.on('data', (chunk) => fs.appendFileSync(log, redact(String(chunk).replaceAll(this.password, '[redacted]'))));
    const end = Date.now() + 300000;

    while (Date.now() < end) {
      if (child.exitCode !== null || child.signalCode !== null) {
        if (allowRefusal) return instance;
        throw new HarnessError(`Server exited: ${child.exitCode ?? child.signalCode}; see ${log}`);
      }

      try {
        if ((await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(500) })).ok) return instance;
      } catch {}

      await delay(80);
    }

    throw new HarnessError(`Server startup timeout; see ${log}`);
  }
  async command(instance: Instance, op: string, args: Record<string, unknown> = {}): Promise<unknown> {
    const id = randomUUID();

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        instance.child.off('message', onMessage);
        instance.child.off('exit', onExit);
        reject(
          op === 'tick'
            ? new ProductMissing(`Product scheduled job did not finish within 65 seconds (${args.ms} ms interval)`)
            : new HarnessError(`Clock IPC ${op} timed out`),
        );
      }, 65000);

      const onExit = () => {
        clearTimeout(timer);
        instance.child.off('message', onMessage);
        instance.child.off('exit', onExit);
        reject(new HarnessError(`Server exited during ${op}`));
      };

      const onMessage = (message: unknown) => {
        const reply = replySchema.safeParse(message);

        if (!reply.success || reply.data.id !== id) return;
        clearTimeout(timer);
        instance.child.off('message', onMessage);
        instance.child.off('exit', onExit);

        if (reply.data.error)
          reject(op === 'tick' ? new ProductMissing(`Product scheduler callback failed: ${reply.data.error}`) : new HarnessError(reply.data.error));
        else resolve(reply.data.value);
      };

      instance.child.once('exit', onExit);
      instance.child.on('message', onMessage);
      instance.child.send({ kind: 'task-gate', id, op, ...args });
    });
  }
  async clock(value: string | number) {
    this.now = typeof value === 'number' ? value : Date.parse(value);

    if (!this.clockDatabase) throw new HarnessError('Clock database is not open');
    await this.clockDatabase.query('UPDATE task_gate.clock SET instant=$1 WHERE singleton', [new Date(this.now)]);

    for (const instance of this.live()) await this.command(instance, 'clock', { now: this.now });
  }
  live() {
    return this.instances.filter((i) => i.child.exitCode === null && i.child.signalCode === null);
  }
  async tick(ms: number, instance = this.live()[0]) {
    if (!instance) throw new HarnessError('No live instance');
    const inventory = z.array(z.number()).parse(await this.command(instance, 'inventory'));

    if (!inventory.includes(ms)) throw new ProductMissing(`No ${ms} ms product scheduler registered`);
    await this.command(instance, 'tick', { ms });
  }
  async stop(instance: Instance) {
    if (instance.child.exitCode !== null || instance.child.signalCode !== null) return;
    instance.child.kill('SIGTERM');

    for (let n = 0; n < 40 && instance.child.exitCode === null && instance.child.signalCode === null; n++) await delay(50);

    if (instance.child.exitCode === null && instance.child.signalCode === null) instance.child.kill('SIGKILL');
    await until(() => instance.child.exitCode !== null || instance.child.signalCode !== null, 'owned server exits');
  }
  async restart(extra: Record<string, string> = {}, allowRefusal = false) {
    for (const i of this.live()) await this.stop(i);

    return this.start(extra, ports.app, allowRefusal);
  }
  logs() {
    return this.instances.map((i) => (fs.existsSync(i.log) ? fs.readFileSync(i.log, 'utf8') : '')).join('\n');
  }
  async close() {
    for (const i of this.live()) await this.stop(i);
    await this.clockDatabase?.end();
    this.clockDatabase = undefined;

    if (this.composeStarted) {
      this.docker(['down', '--volumes', '--remove-orphans']);

      for (const kind of ['container', 'volume', 'network'])
        assert.equal(
          execFileSync('docker', [kind, 'ls', ...(kind === 'container' ? ['-a'] : []), '--filter', `label=com.docker.compose.project=${this.project}`, '-q'], {
            encoding: 'utf8',
          }).trim(),
          '',
          `${kind} cleanup`,
        );
    }

    if (this.ownData) {
      assert.equal(fs.readFileSync(path.join(DATA, '.task-gate-owner'), 'utf8'), this.project);
      assert.equal(this.live().length, 0);
      fs.rmSync(DATA, { recursive: true });
    }
  }
}
