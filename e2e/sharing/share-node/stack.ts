// One disposable Sotai server per call: the repository's own `server/index.ts` as a child process,
// on a free port, against a fresh database inside the PostgreSQL that `run.ts` (or you) provides.
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { Pool } from 'pg';

/** The checkout whose server is under test. Point `SHARE_NODE_ROOT` at the other build's checkout to run the same gate against it. */
export const ROOT = path.resolve(process.env.SHARE_NODE_ROOT ?? path.resolve(import.meta.dirname, '../../..'));

export const BOOTSTRAP_EMAIL = 'bootstrap@example.com';

export interface RunningServer {
  base: string;
  databaseUrl: string;
  /** Opens a pool on the server's own database. */
  pool: Pool;
  stop(): Promise<void>;
}

async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as net.AddressInfo;
  await new Promise((resolve) => probe.close(resolve));

  return port;
}

function withDatabase(url: string, database: string): string {
  const next = new URL(url);
  next.pathname = `/${database}`;

  return next.href;
}

/** `reuseDatabaseUrl` starts a second server on the database of a first one (a second replica with its own configuration). */
export async function startServer(extraEnv: Record<string, string> = {}, logFile?: string, reuseDatabaseUrl?: string): Promise<RunningServer> {
  const admin = process.env.DATABASE_URL;
  const redis = process.env.REDIS_URL;

  if (!admin || !redis) throw new Error('DATABASE_URL and REDIS_URL must name a disposable PostgreSQL and Redis (npm run gate:share-node starts them)');
  const database = `sn_${randomBytes(5).toString('hex')}`;

  if (!reuseDatabaseUrl) {
    const adminPool = new Pool({ connectionString: admin });
    await adminPool.query(`CREATE DATABASE ${database}`);
    await adminPool.end();
  }

  const databaseUrl = reuseDatabaseUrl ?? withDatabase(admin, database);
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const dataDir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'share-node-home-'));

  const env: Record<string, string> = {
    PATH: process.env.PATH ?? '', HOME: dataDir, TMPDIR: process.env.TMPDIR ?? '/tmp',
    PORT: String(port), PUBLIC_URL: base, ASSET_BACKEND: 'local',
    FOLIO_BOOTSTRAP_ADMIN_EMAIL: BOOTSTRAP_EMAIL, FOLIO_SESSION_TTL_SECONDS: '3600',
    DATABASE_URL: databaseUrl, REDIS_URL: redis,
    FOLIO_SECRET: 'share-node-gate-local-fixture-only-32-bytes-minimum',
    SENTRY_DSN: '', SENTRY_AUTH_TOKEN: '', POSTHOG_API_KEY: '',
    ...extraEnv,
  };

  const child: ChildProcess = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  const log = logFile ? fs.createWriteStream(logFile) : undefined;
  const redact = (text: string) => text.replace(/(Bearer\s+)[^\s"]+/gi, '$1[redacted]').replace(/sotai_(pat|oat)_[A-Za-z0-9_-]+/g, 'sotai_$1_[redacted]');

  for (const stream of [child.stdout, child.stderr]) { stream?.setEncoding('utf8'); stream?.on('data', (chunk: string) => log?.write(redact(chunk))); }

  const deadline = Date.now() + 420_000;

  for (;;) {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error(`server exited during startup (${child.exitCode ?? child.signalCode})`);

    if (Date.now() > deadline) { child.kill('SIGTERM'); throw new Error('server did not start in 420 s'); }

    try { if ((await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(1500) })).ok) break; } catch { /* not listening yet */ }

    await delay(500);
  }

  const pool = new Pool({ connectionString: databaseUrl, max: 4 });

  return {
    base, databaseUrl, pool,
    async stop() {
      await pool.end().catch(() => undefined);

      if (child.exitCode === null && child.signalCode === null) { child.kill('SIGTERM'); await Promise.race([once(child, 'exit'), delay(10_000)]); }

      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      log?.end();

      if (!reuseDatabaseUrl) {
        const cleanup = new Pool({ connectionString: admin });
        await cleanup.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`).catch(() => undefined);
        await cleanup.end();
      }

      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}
