// `npm run gate:share-node`: starts a disposable PostgreSQL and Redis (unique container names, free ports),
// runs the whole gate with one worker against the server of this checkout (or SHARE_NODE_ROOT), writes
// artifacts/report.json, and removes the containers. Set DATABASE_URL and REDIS_URL to use your own services instead.
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const here = import.meta.dirname;

const root = path.resolve(here, '../../..');

const artifacts = path.join(here, 'artifacts');

fs.mkdirSync(artifacts, { recursive: true });

async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as net.AddressInfo;
  await new Promise((resolve) => probe.close(resolve));

  return port;
}

const docker = (...args: string[]) => execFileSync('docker', args, { stdio: ['ignore', 'pipe', 'pipe'], timeout: 600_000 }).toString().trim();

const owned: string[] = [];

let env: NodeJS.ProcessEnv = { ...process.env };

try {
  if (!process.env.DATABASE_URL || !process.env.REDIS_URL) {
    const suffix = randomBytes(4).toString('hex');
    const password = randomBytes(12).toString('hex');
    const pgPort = await freePort(); const redisPort = await freePort();
    const pg = `sharenode-pg-${suffix}`; const redis = `sharenode-redis-${suffix}`;
    owned.push(pg, redis);
    docker('run', '-d', '--name', pg, '-e', 'POSTGRES_USER=gate', '-e', `POSTGRES_PASSWORD=${password}`, '-e', 'POSTGRES_DB=live_gate', '-p', `127.0.0.1:${pgPort}:5432`, '--tmpfs', '/var/lib/postgresql/data', 'postgres:17-alpine');
    docker('run', '-d', '--name', redis, '-p', `127.0.0.1:${redisPort}:6379`, 'redis:7-alpine', 'redis-server', '--save', '', '--appendonly', 'no');

    for (let i = 0; i < 120; i++) {
      try { docker('exec', pg, 'pg_isready', '-U', 'gate', '-d', 'live_gate'); docker('exec', redis, 'redis-cli', 'ping'); break; } catch { await new Promise((r) => setTimeout(r, 1000)); }
    }

    env = { ...env, DATABASE_URL: `postgresql://gate:${password}@127.0.0.1:${pgPort}/live_gate`, REDIS_URL: `redis://127.0.0.1:${redisPort}` };
  }

  const report = path.join(artifacts, 'vitest-report.json');
  fs.rmSync(report, { force: true });
  const args = ['vitest', 'run', '--config', 'e2e/sharing/share-node/vitest.config.ts', ...process.argv.slice(2)];
  const run = spawnSync('npx', args, { cwd: root, env, stdio: 'inherit' });
  const raw = fs.existsSync(report) ? JSON.parse(fs.readFileSync(report, 'utf8')) : null;

  const cases = (raw?.testResults ?? []).flatMap((file: any) => file.assertionResults.map((t: any) => {
    const id = /^(?:A\d{2}|PR\d|C\d)\b/.exec(t.title)?.[0] ?? '';

    return { id, title: t.title, status: t.status, failure: (t.failureMessages?.[0] ?? '').split('\n')[0].slice(0, 400), file: path.basename(file.name) };
  })).sort((a: any, b: any) => a.id.localeCompare(b.id));

  const count = (status: string) => cases.filter((c: any) => c.status === status).length;
  fs.writeFileSync(path.join(artifacts, 'report.json'), JSON.stringify({
    command: `npm run gate:share-node${process.argv.length > 2 ? ` -- ${process.argv.slice(2).join(' ')}` : ''}`,
    build: process.env.SHARE_NODE_BUILD ?? 'default', checkout: process.env.SHARE_NODE_ROOT ?? '.',
    totals: { passed: count('passed'), failed: count('failed'), todo: count('todo') + count('skipped'), total: cases.length },
    cases,
  }, null, 2));
  process.exitCode = run.status ?? 1;
} finally {
  for (const name of owned) { try { docker('rm', '-f', name); } catch { /* already gone */ } }
}
