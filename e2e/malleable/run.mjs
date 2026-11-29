import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import Redis from 'ioredis';

const root = path.resolve(import.meta.dirname, '../..');

const evidence = path.resolve(process.env.MALLEABLE_EVIDENCE ?? '/share/effect-folio/malleable/gate-browser');

fs.mkdirSync(evidence, { recursive: true });

const database = process.env.MALLEABLE_DATABASE ?? 'effect_sotai_malleable_gate';

const prefix = process.env.MALLEABLE_REDIS_PREFIX ?? 'effect-folio:malleable-gate:';

if (!/^[a-z0-9_]+$/.test(database)) throw new Error('MALLEABLE_DATABASE: lowercase letters, digits and _ only');

const admin = new pg.Client({ connectionString: 'postgres://postgres@127.0.0.1:5432/postgres' });

const redis = new Redis('redis://127.0.0.1:6379');

const children = [];

const logs = [];

let created = false;

const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer(); server.once('error', reject);
  server.listen(0, '127.0.0.1', () => { const address = server.address(); server.close(() => resolve(address.port)); });
});

const [api, web] = await Promise.all([freePort(), freePort()]);

const env = { ...process.env, MALLEABLE_API_PORT: String(api), MALLEABLE_WEB_PORT: String(web), MALLEABLE_EVIDENCE: evidence,
  MALLEABLE_RUN_ID: randomBytes(8).toString('hex'),
  DATABASE_URL: `postgres://postgres@127.0.0.1:5432/${database}`,
  REDIS_URL: `redis://127.0.0.1:6379/?keyPrefix=${encodeURIComponent(prefix)}`,
  PUBLIC_URL: `http://127.0.0.1:${web}`, PORT: String(api), ASSET_BACKEND: 'local',
  FOLIO_SECRET: randomBytes(32).toString('hex'), FOLIO_BOOTSTRAP_ADMIN_EMAIL: 'admin@acme.example', NODE_ENV: 'development',
};

fs.writeFileSync(path.join(evidence, 'ports.json'), JSON.stringify({ api, web }));

async function command(args, label, executable = process.execPath) {
  const fd = fs.openSync(path.join(evidence, `${label}.log`), 'w'); logs.push(fd);
  const child = spawn(executable, args, { cwd: root, env, stdio: ['ignore', fd, fd] }); children.push(child);
  child.on('error', error => fs.appendFileSync(path.join(evidence, `${label}.log`), String(error)));

  return child;
}

async function start(args, label, url) {
  const child = await command(args, label);
  const until = Date.now() + 180_000;

  while (Date.now() < until) {
    if (child.exitCode !== null) throw new Error(`${label} exited ${child.exitCode}; see ${label}.log`);

    try { if ((await fetch(url, { signal: AbortSignal.timeout(1000) })).ok) return; } catch {}

    await delay(300);
  }

  throw new Error(`${label} did not become ready; see ${label}.log`);
}

async function run(args, label, executable) {
  const child = await command(args, label, executable);
  const code = await new Promise(resolve => child.once('exit', code => resolve(code ?? 1)));
  fs.writeFileSync(path.join(evidence, `${label}.exit`), `${code}\n`);

  return code;
}

let exit = 1;

try {
  await admin.connect();

  if ((await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [database])).rowCount) throw new Error(`Refuse existing database ${database}`);

  if ((await redis.keys(`${prefix}*`)).length) throw new Error(`Refuse existing Redis keys under ${prefix}`);
  await admin.query(`CREATE DATABASE ${database}`); created = true;
  await start(['--import', 'tsx', 'server/index.ts'], 'server', `http://127.0.0.1:${api}/api/health`);
  await start(['--import', 'tsx', 'e2e/malleable/serve.ts'], 'vite', `${env.PUBLIC_URL}/@vite/client`);
  exit = await run(['test', '--config', 'e2e/malleable/playwright.config.ts', ...process.argv.slice(2)], 'browser', path.join(root, 'node_modules/.bin/playwright'));

  if (!process.argv.includes('--grep')) {
    const surface = await run(['web/src/app/sidebar/page/proof/drive.mjs', env.PUBLIC_URL, `${evidence}/proof-surface`], 'proof-surface');
    const history = await run(['web/src/app/sidebar/page/proof/drive-history.mjs', env.PUBLIC_URL, `${evidence}/proof-history`], 'proof-history');
    const proofResults = JSON.parse(fs.readFileSync(`${evidence}/proof-surface/proof-results.json`, 'utf8'));
    const historyResults = JSON.parse(fs.readFileSync(`${evidence}/proof-history/history-results.json`, 'utf8'));

    const a15 = { surface, history, refusals: proofResults.refusals.length,
      refused: proofResults.refusals.filter(item => !item.ok).length, crossSpaceInView: proofResults.crossSpaceInView,
      checks: historyResults.checks.length, passed: historyResults.checks.filter(item => item.ok).length,
      errors: [...proofResults.errors, ...historyResults.errors] };

    fs.writeFileSync(`${evidence}/A15.json`, JSON.stringify(a15, null, 2));

    if (surface || history || a15.refusals !== 10 || a15.refused !== 10 || a15.checks !== 30 || a15.passed !== 30 || a15.errors.length || a15.crossSpaceInView.length) exit = 1;
  }
} catch (error) {
  exit = 1;
  fs.writeFileSync(path.join(evidence, 'runner-error.txt'), String(error));
  process.stderr.write(`${error}\n`);
} finally {
  for (const child of children.reverse()) {
    if (child.exitCode !== null) continue;
    child.kill('SIGTERM');
    await Promise.race([new Promise(resolve => child.once('exit', resolve)), delay(5000)]);

    if (child.exitCode === null) { child.kill('SIGKILL'); await new Promise(resolve => child.once('exit', resolve)); }
  }

  for (const fd of logs) fs.closeSync(fd);

  if (created) {
    const keys = await redis.keys(`${prefix}*`);

 if (keys.length) await redis.del(...keys);
    await admin.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1', [database]);
    await admin.query(`DROP DATABASE ${database}`);
    fs.writeFileSync(path.join(evidence, 'cleanup.json'), JSON.stringify({ databaseDropped: true, redisKeysRemoved: keys.length, redisKeysRemaining: (await redis.keys(`${prefix}*`)).length, childrenStopped: true }));
  }

  await redis.quit(); await admin.end();
}

process.exitCode = exit;
