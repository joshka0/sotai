import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { randomBytes } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const evidence = process.env.FOLDKIT_TEST_EVIDENCE;

if (!evidence) throw new Error('Set FOLDKIT_TEST_EVIDENCE');

fs.mkdirSync(evidence, { recursive: true });

const root = path.resolve(import.meta.dirname, '../..');

const overrides = path.join(evidence, 'compose.override.yaml');

const envFile = path.join(root, '.env');

if (fs.existsSync(envFile)) throw new Error('Refuse to replace an existing .env');

const children = [];

const logs = [];

const freePort = () => new Promise((resolve, reject) => {
  const socket = net.createServer(); socket.once('error', reject);
  socket.listen(0, '127.0.0.1', () => { const address = socket.address(); socket.close(() => resolve(address.port)); });
});

const [pg, redis, api, web] = await Promise.all(Array.from({ length: 4 }, freePort));

const env = { ...process.env, FOLDKIT_TEST_API_PORT: String(api), FOLDKIT_TEST_PORT: String(web),
  DATABASE_URL: `postgres://sotai:sotai@127.0.0.1:${pg}/sotai`, REDIS_URL: `redis://127.0.0.1:${redis}`,
  PUBLIC_URL: `http://127.0.0.1:${web}`, PORT: String(api), ASSET_BACKEND: 'local',
  SOTAI_SECRET: randomBytes(32).toString('hex'), SOTAI_BOOTSTRAP_ADMIN_EMAIL: 'admin@example.com', NODE_ENV: 'development' };

fs.writeFileSync(path.join(evidence, 'ports.json'), JSON.stringify({ api, web, pg, redis }));

let template = fs.readFileSync(path.join(root, '.env.dev.example'), 'utf8');

for (const key of ['PORT', 'PUBLIC_URL', 'DATABASE_URL', 'REDIS_URL', 'SOTAI_SECRET']) {
  const pattern = new RegExp(`^${key}=.*$`, 'm');

  if (!pattern.test(template)) throw new Error(`Missing template key ${key}`);
  template = template.replace(pattern, `${key}=${env[key]}`);
}

fs.writeFileSync(envFile, template, { mode: 0o600 });

fs.writeFileSync(overrides, `services:\n  postgres:\n    ports: !override\n      - "127.0.0.1:${pg}:5432"\n  redis:\n    ports: !override\n      - "127.0.0.1:${redis}:6379"\n`);

const compose = ['compose', '-p', 'shrike', '-f', 'docker-compose.dev.yml', '-f', overrides];

const docker = args => { const r = spawnSync('docker', [...compose, ...args], { cwd: root, encoding: 'utf8' });
  fs.appendFileSync(path.join(evidence, 'compose.log'), (r.stdout ?? '') + (r.stderr ?? ''));

  if (r.status !== 0) throw new Error(`Compose ${args[0]} exited ${r.status}`); };

async function start(args, label, url) {
  const fd = fs.openSync(path.join(evidence, `${label}.log`), 'w'); logs.push(fd);
  const child = spawn(process.execPath, args, { cwd: root, env, stdio: ['ignore', fd, fd] }); children.push(child);
  fs.appendFileSync(path.join(evidence, 'pids.txt'), `${label} ${child.pid}\n`);

  for (let i = 0; i < 1200; i++) {
    if (child.exitCode !== null) throw new Error(`${label} exited ${child.exitCode}`);

    try { if ((await fetch(url, { signal: AbortSignal.timeout(1000) })).ok) return; } catch {}

    await delay(500);
  }

  throw new Error(`${label} did not start`);
}

let exit = 1;

try {
  docker(['up', '-d', '--wait', 'postgres', 'redis']);
  await start(['--import', 'tsx', 'server/index.ts'], 'server', `http://127.0.0.1:${api}/api/health`);
  await start(['--import', 'tsx', 'e2e/expected-principal-foldkit/serve.ts'], 'vite', `${env.PUBLIC_URL}/@vite/client`);
  const args = process.argv.slice(2);

  const child = process.env.FOLDKIT_TEST_MUTATE === '1'
    ? spawn(process.execPath, ['e2e/expected-principal-foldkit/mutants.mjs', ...args], { cwd: root, env, stdio: 'inherit' })
    : spawn(path.join(root, 'node_modules/.bin/playwright'), ['test', '--config', 'e2e/expected-principal-foldkit/playwright.config.ts', ...args], { cwd: root, env, stdio: 'inherit' });

  exit = await new Promise(resolve => child.on('exit', code => resolve(code ?? 1)));
  fs.writeFileSync(path.join(evidence, 'browser.exit'), `${exit}\n`);

  if (process.env.FOLDKIT_TEST_STAY === '1') {
    process.stdout.write('Stack stays open for focused reruns; create stop-stack to finish.\n');

    while (!fs.existsSync(path.join(evidence, 'stop-stack'))) await delay(1000);
  }
} finally {
  for (const child of children.reverse()) {
    if (child.exitCode !== null) continue;
    child.kill('SIGTERM');
    await Promise.race([new Promise(resolve => child.once('exit', resolve)), delay(5000)]);

    if (child.exitCode === null) child.kill('SIGKILL');
  }

  for (const fd of logs) fs.closeSync(fd);
  docker(['down', '-v']);
  // The calling shell removes .env and the override after inspecting these exact paths.
}

process.exitCode = exit;
