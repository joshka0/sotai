// Offline open blocked by another tab gate runner. It builds the web client when its sources
// changed, starts PostgreSQL and Redis in a disposable Compose project, serves the
// built client from the real server, and runs the Playwright cases. A local reset
// controller gives every case an empty instance. See README.md.
import assert from 'node:assert/strict';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { base, controlPort, harnessPort, serverPort, bootstrapEmail } from './env.js';

const root = path.resolve(import.meta.dirname, '../..');

const folder = path.join(root, 'e2e/offline-open-blocked');

const artifacts = path.join(folder, 'artifacts');

const data = path.join(root, 'data');

const dist = path.join(root, 'web/dist');

const stampFile = path.join(dist, '.offline-gate-stamp');

const project = `sotai-gates2-openblocked-${process.pid}-${randomUUID().slice(0, 8)}`;

const extra = process.argv.slice(2); // passed to `playwright test`, for example --grep '\[10\]'

const command = `npm run gate:offline-open-blocked${extra.length ? ` -- ${extra.map((a) => `'${a}'`).join(' ')}` : ''}`;

const databaseURL = new URL('postgresql://127.0.0.1:5492/open_blocked_gate');

databaseURL.username = 'gate';

databaseURL.password = randomBytes(24).toString('base64url');

process.env.OPEN_BLOCKED_GATE_DATABASE_PASSWORD = databaseURL.password;

const compose = ['compose', '-p', project, '-f', path.join(folder, 'compose.yaml')];

let server: ChildProcess | undefined;

let runner: ChildProcess | undefined;

let controller: http.Server | undefined;

let composeStarted = false;

let ownData = false;

let shuttingDown = false;

let log: fs.WriteStream | undefined;

const started = new Date().toISOString();

const resets: { reset: number; pid: number | undefined }[] = [];

function sourceRevision() {
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const dirty = execFileSync('git', ['status', '--porcelain', '--', 'web', 'server', 'shared'], { cwd: root, encoding: 'utf8' }).trim();

  return { head, dirty: dirty ? dirty.split('\n') : [] };
}

// The client build is reused only when every input file is byte-identical.
function clientStamp() {
  const hash = createHash('sha256');

  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        if (full !== dist) walk(full);
      } else {
        hash.update(path.relative(root, full));
        hash.update(fs.readFileSync(full));
      }
    }
  };

  walk(path.join(root, 'web'));
  walk(path.join(root, 'shared'));
  hash.update(fs.readFileSync(path.join(root, 'package-lock.json')));

  return hash.digest('hex');
}

function buildClient() {
  const stamp = clientStamp();

  if (fs.existsSync(stampFile) && fs.readFileSync(stampFile, 'utf8') === stamp) return { stamp, rebuilt: false };
  console.log('Building the web client (inputs changed) ...');
  execFileSync('npm', ['run', 'build'], {
    cwd: root,
    stdio: ['ignore', 'inherit', 'inherit'],
    env: { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR },
  });
  fs.writeFileSync(stampFile, stamp);

  return { stamp, rebuilt: true };
}

async function freePort(port: number) {
  const probe = net.createServer();
  await new Promise<void>((resolve, reject) => {
    probe.once('error', () => reject(new Error(`port ${port} is occupied; its owner was not stopped`)));
    probe.listen(port, '127.0.0.1', () => probe.close(() => resolve()));
  });
}

async function exited(child: ChildProcess, ms: number) {
  if (child.exitCode !== null || child.signalCode !== null) return true;

  return Promise.race([once(child, 'exit').then(() => true), delay(ms).then(() => false)]);
}

async function stopServer() {
  if (!server) return;
  const child = server;
  server = undefined;

  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGTERM');

    if (!(await exited(child, 5000))) {
      child.kill('SIGKILL');
      await exited(child, 3000);
    }
  }
}

function redact(line: string) {
  return line
    .replaceAll(root, '<repository>')
    .replace(/(\/api\/invite\/)[^/\s"?]+/g, '$1[redacted]')
    .replace(/((?:password|cookie|authorization|token)["']?\s*[:=]\s*["']?)[^\s,"']+/gi, '$1[redacted]');
}

function capture(child: ChildProcess) {
  for (const stream of [child.stdout, child.stderr]) {
    let pending = '';
    stream?.setEncoding('utf8');
    stream?.on('data', (chunk) => {
      pending += chunk;
      const lines = pending.split('\n');
      pending = lines.pop()!;

      for (const line of lines) log?.write(redact(line) + '\n');
    });
  }
}

async function reset() {
  await stopServer();
  // Only the containers of THIS Compose project are reachable from here.
  execFileSync(
    'docker',
    [
      ...compose,
      'exec',
      '-T',
      'postgres',
      'psql',
      '-U',
      'gate',
      '-d',
      'open_blocked_gate',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      'DROP SCHEMA public CASCADE; CREATE SCHEMA public;',
    ],
    { stdio: 'ignore' },
  );
  execFileSync('docker', [...compose, 'exec', '-T', 'redis', 'redis-cli', 'FLUSHDB'], { stdio: 'ignore' });

  if (ownData) fs.rmSync(data, { recursive: true, force: true });

  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    TMPDIR: process.env.TMPDIR,
    NODE_ENV: 'production',
    PORT: String(serverPort),
    PUBLIC_URL: base,
    SOTAI_BOOTSTRAP_ADMIN_EMAIL: bootstrapEmail,
    DATABASE_URL: databaseURL.href,
    REDIS_URL: 'redis://127.0.0.1:6392',
    SOTAI_SECRET: 'offline-gate-local-fixture-only-32-bytes-minimum',
    SENTRY_DSN: '',
    SENTRY_AUTH_TOKEN: '',
    POSTHOG_API_KEY: '',
  };

  const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  server = child;
  capture(child);
  resets.push({ reset: resets.length + 1, pid: child.pid });
  log?.write(`RESET ${resets.length} pid=${child.pid}\n`);
  const deadline = Date.now() + 300_000; // a loaded machine starts the server slowly

  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null)
      throw new Error(`server exited during startup (${child.exitCode ?? child.signalCode}); see artifacts/server.log`);

    try {
      const r = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(500) });

      if (r.ok) {
        ownData = true;

        return;
      }
    } catch {
      /* The listener is not open yet. */
    }

    await delay(150);
  }

  throw new Error('server readiness timed out; see artifacts/server.log');
}

async function cleanup() {
  if (shuttingDown) return;
  shuttingDown = true;

  if (runner && runner.exitCode === null && runner.signalCode === null) {
    runner.kill('SIGTERM');
    await exited(runner, 5000);
  }

  await stopServer();

  if (controller) await new Promise<void>((resolve) => controller!.close(() => resolve()));

  if (composeStarted) execFileSync('docker', [...compose, 'down', '--volumes', '--remove-orphans'], { stdio: 'ignore', timeout: 60_000 });

  if (ownData) fs.rmSync(data, { recursive: true, force: true });

  if (log) await new Promise<void>((resolve) => log!.end(resolve));
}

interface CaseResult {
  item: string;
  title: string;
  status: string;
  error: string;
  attachments: string[];
}

function collect(): CaseResult[] {
  const file = path.join(artifacts, 'results.json');

  if (!fs.existsSync(file)) return [];
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const out: CaseResult[] = [];

  const walk = (suite: any) => {
    for (const spec of suite.specs ?? [])
      for (const test of spec.tests ?? []) {
        const result = test.results?.at(-1) ?? {};

        const error = String(result.error?.message ?? '')
          .replace(/\u001b\[[0-9;]*m/g, '')
          .split('\n')
          .filter(Boolean)
          .slice(0, 3)
          .join(' ');

        out.push({
          item: /^\[(\d+)\]/.exec(spec.title)?.[1] ?? '?',
          title: spec.title,
          status: result.status ?? 'not run',
          error,
          attachments: (result.attachments ?? []).filter((a: any) => a.path).map((a: any) => path.relative(folder, a.path)),
        });
      }

    for (const child of suite.suites ?? []) walk(child);
  };

  for (const suite of raw.suites ?? []) walk(suite);

  return out.sort((a, b) => Number(a.item) - Number(b.item));
}

function report(exitCode: number, source: ReturnType<typeof sourceRevision>, build: { stamp: string; rebuilt: boolean } | undefined, infra: string) {
  const cases = collect();
  const passed = cases.filter((c) => c.status === 'passed').length;
  const cell = (s: string) => s.replace(/\|/g, '\\|').slice(0, 300);

  const lines = [
    '# Offline open blocked by another tab gate',
    '',
    `Run: ${started}`,
    '',
    `Source under test: \`${source.head}\`${source.dirty.length ? ` with uncommitted changes: ${source.dirty.map((d) => `\`${d.trim()}\``).join(', ')}` : ' (clean web, server and shared)'}.`,
    '',
    `Client build stamp: \`${build?.stamp ?? 'none'}\`${build?.rebuilt ? ' (rebuilt for this run)' : ' (reused)'}.`,
    '',
    `Reproduce: \`${command}\``,
    '',
    `Exit code: ${exitCode}. Cases: ${cases.length}. Passed: ${passed}. Failed: ${cases.length - passed}.`,
    '',
    ...(infra ? [`Infrastructure error: ${infra}`, ''] : []),
    'Each case has a Playwright trace and screenshots under `artifacts/test-results/`.',
    'Open a trace with `npx playwright show-trace <path>/trace.zip`. The server log is `artifacts/server.log`.',
    '',
    '| Item | Case | Result | First failure |',
    '|---|---|---|---|',
    ...cases.map((c) => `| ${c.item} | ${cell(c.title)} | ${c.status === 'passed' ? 'PASS' : 'FAIL'} | ${cell(c.error)} |`),
    '',
  ];

  fs.writeFileSync(path.join(folder, 'report.md'), lines.join('\n'));
  fs.writeFileSync(
    path.join(artifacts, 'run.json'),
    JSON.stringify({ started, source, build, project, resets, exitCode, infra, cleanedUp: !server && !controller?.listening }, null, 2) + '\n',
  );
}

async function main() {
  for (const port of [serverPort, controlPort, harnessPort, 5492, 6392]) await freePort(port);
  assert.ok(!fs.existsSync(data), "refusing to run: data/ exists and may hold another run's pages");
  fs.rmSync(artifacts, { recursive: true, force: true });
  fs.mkdirSync(artifacts, { recursive: true });
  log = fs.createWriteStream(path.join(artifacts, 'server.log'));
  const source = sourceRevision();
  let build: { stamp: string; rebuilt: boolean } | undefined;
  let exitCode = 1;
  let infra = '';

  try {
    build = buildClient();
    composeStarted = true;
    execFileSync('docker', [...compose, 'up', '-d', '--wait'], { stdio: 'inherit', timeout: 180_000 });
    controller = http.createServer((req, res) => {
      if (req.method !== 'POST' || req.url !== '/reset') {
        res.writeHead(404).end();

        return;
      }

      reset().then(
        () => res.writeHead(200).end('ok'),
        (error: Error) => res.writeHead(500).end(String(error.stack ?? error)),
      );
    });
    await new Promise<void>((resolve) => controller!.listen(controlPort, '127.0.0.1', resolve));
    await reset(); // start the server once before any case, so a slow first start is an infrastructure error, not a red case
    runner = spawn(path.join(root, 'node_modules/.bin/playwright'), ['test', '--config', path.join(folder, 'playwright.config.ts'), ...extra], {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, OPEN_BLOCKED_GATE_DATABASE_PASSWORD: '' },
    });
    const [code] = (await once(runner, 'exit')) as [number | null];
    exitCode = code ?? 1;
  } catch (error) {
    infra = String((error as Error).message ?? error);
    console.error(infra);
  } finally {
    await cleanup();
    report(exitCode, source, build, infra);
  }

  console.log(`\nReport: e2e/offline-open-blocked/report.md\nReproduce: ${command}`);
  process.exit(exitCode);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => {
    void cleanup().then(() => process.exit(130));
  });

await main();
