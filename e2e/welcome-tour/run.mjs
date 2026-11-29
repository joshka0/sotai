import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import Redis from 'ioredis';

const root = path.resolve(import.meta.dirname, '../..');
const evidence = path.resolve(process.env.TOUR_TESTS_EVIDENCE ?? path.join(os.tmpdir(), 'effect-folio-tour-tests'));
const database = process.env.TOUR_TESTS_DATABASE ?? 'effect_folio_tour_tests';
const prefix = process.env.TOUR_TESTS_REDIS_PREFIX ?? 'effect-folio:tour-tests:';

if (!/^[a-z0-9_]+$/.test(database)) throw new Error('TOUR_TESTS_DATABASE: lowercase letters, digits and _ only');
if (!fs.existsSync(path.join(root, 'web/dist/index.html'))) throw new Error('web/dist is missing: run npm run build first');

fs.mkdirSync(evidence, { recursive: true });
fs.rmSync(path.join(evidence, 'seed.json'), { force: true });
fs.rmSync(path.join(evidence, 'tours-seed.json'), { force: true });

const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer();
  server.once('error', reject);
  server.listen(0, '127.0.0.1', () => {
    const address = server.address();
    server.close(() => resolve(address.port));
  });
});

const api = await freePort();
const origin = `http://127.0.0.1:${api}`;
const env = {
  ...process.env,
  TOUR_TESTS_ORIGIN: origin,
  TOUR_TESTS_EVIDENCE: evidence,
  DATABASE_URL: `postgres://postgres@127.0.0.1:5432/${database}`,
  REDIS_URL: `redis://127.0.0.1:6379/?keyPrefix=${encodeURIComponent(prefix)}`,
  PUBLIC_URL: origin,
  PORT: String(api),
  ASSET_BACKEND: 'local',
  FOLIO_SECRET: randomBytes(32).toString('hex'),
  FOLIO_BOOTSTRAP_ADMIN_EMAIL: 'admin@acme.example',
  NODE_ENV: 'production',
};

const children = [];
const logs = [];

async function command(args, label, executable = process.execPath) {
  const fd = fs.openSync(path.join(evidence, `${label}.log`), 'w');
  logs.push(fd);
  const child = spawn(executable, args, { cwd: root, env, stdio: ['ignore', fd, fd] });
  children.push(child);
  child.on('error', error => fs.appendFileSync(path.join(evidence, `${label}.log`), String(error)));
  return child;
}

async function start(args, label, url) {
  const child = await command(args, label);
  const until = Date.now() + 180_000;

  while (Date.now() < until) {
    if (child.exitCode !== null) throw new Error(`${label} exited ${child.exitCode}; see ${label}.log`);
    try { if ((await fetch(url, { signal: AbortSignal.timeout(1000) })).ok) return; } catch { /* not ready yet */ }
    await delay(300);
  }

  throw new Error(`${label} did not become ready; see ${label}.log`);
}

async function run(args, label, executable) {
  const child = await command(args, label, executable);
  return new Promise(resolve => child.once('exit', code => resolve(code ?? 1)));
}

const admin = new pg.Client({ connectionString: 'postgres://postgres@127.0.0.1:5432/postgres' });
const redis = new Redis('redis://127.0.0.1:6379');
let created = false;
let exit = 1;

try {
  await admin.connect();
  if ((await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [database])).rowCount) throw new Error(`Refuse existing database ${database}`);
  if ((await redis.keys(`${prefix}*`)).length) throw new Error(`Refuse existing Redis keys under ${prefix}`);

  await admin.query(`CREATE DATABASE ${database}`);
  created = true;

  await start(['--import', 'tsx', 'server/index.ts'], 'server', `${origin}/api/health`);
  exit = await run(
    ['test', '--config', 'e2e/welcome-tour/playwright.config.ts', ...process.argv.slice(2)],
    'playwright',
    path.join(root, 'node_modules/.bin/playwright'),
  );
} catch (error) {
  fs.writeFileSync(path.join(evidence, 'runner-error.txt'), String(error?.stack ?? error));
  process.stderr.write(`${error}\n`);
} finally {
  for (const child of children.reverse()) {
    if (child.exitCode !== null) continue;
    child.kill('SIGTERM');
    await Promise.race([new Promise(resolve => child.once('exit', resolve)), delay(5000)]);
    if (child.exitCode === null) {
      child.kill('SIGKILL');
      await new Promise(resolve => child.once('exit', resolve));
    }
  }

  for (const fd of logs) {
    try { fs.closeSync(fd); } catch { /* ignore */ }
  }

  if (created) {
    const keys = await redis.keys(`${prefix}*`);
    if (keys.length) await redis.del(...keys);
    await admin.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1', [database]);
    await admin.query(`DROP DATABASE ${database}`);
  }

  await redis.quit();
  await admin.end();
}

process.exitCode = exit;
