// Viewer-refusal gate runner (ADR 0034, FAILURE-LIST.md). It builds the web client
// when its sources changed, starts PostgreSQL and Redis in a disposable Compose
// project, serves the built client from the real server, then runs three phases
// against that one server: wire cases and client-acknowledgement cases (Vitest),
// and browser cases (Playwright). Cases make their own users and spaces, so none
// resets the server. See README.md.
//
// Flags: --phase=server|client|browser (default: all). Arguments after `--` are
// regular expressions for the case titles (`-t` for Vitest, `--grep` for Playwright).
import assert from 'node:assert/strict';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { base, serverPort, postgresPort, redisPort, bootstrapEmail } from './env.ts';

const root = path.resolve(import.meta.dirname, '../..');

const folder = path.join(root, 'e2e/viewer-refusal');

const artifacts = path.join(folder, 'artifacts');

const data = path.join(root, 'data');

const dist = path.join(root, 'web/dist');

const stampFile = path.join(dist, '.viewer-refusal-gate-stamp');

const project = `sotai-viewer-refusal-${process.pid}-${randomUUID().slice(0, 8)}`;

const args = process.argv.slice(2);

const phaseArg = args.find((a) => a.startsWith('--phase='))?.slice('--phase='.length);

const filter = args.filter((a) => !a.startsWith('--phase='));

const phases = ['server', 'client', 'browser'].filter((p) => !phaseArg || phaseArg === p);

const command = `npm run gate:viewer-refusal${phaseArg || filter.length ? ` -- ${[...(phaseArg ? [`--phase=${phaseArg}`] : []), ...filter].join(' ')}` : ''}`;

const dbPassword = randomBytes(24).toString('base64url');

const databaseUrl = new URL(`postgresql://127.0.0.1:${postgresPort}/refusal_gate`);

databaseUrl.username = 'gate';

databaseUrl.password = dbPassword;

const compose = ['compose', '-p', project, '-f', path.join(folder, 'compose.yaml')];

const composeEnv = { ...process.env, VF_DATABASE_PASSWORD: dbPassword, VF_PG_PORT: String(postgresPort), VF_REDIS_PORT: String(redisPort) };

let server: ChildProcess | undefined;

let child: ChildProcess | undefined;

let composeStarted = false;

let ownData = false;

let closing = false;

let log: fs.WriteStream | undefined;

const started = new Date().toISOString();

function sourceRevision() {
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const branch = execFileSync('git', ['branch', '--show-current'], { cwd: root, encoding: 'utf8' }).trim();
  const dirty = execFileSync('git', ['status', '--porcelain', '--', 'web', 'server', 'shared'], { cwd: root, encoding: 'utf8' }).trim();

  return { head, branch, dirty: dirty ? dirty.split('\n') : [] };
}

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

async function exited(proc: ChildProcess, ms: number) {
  if (proc.exitCode !== null || proc.signalCode !== null) return true;

  return Promise.race([once(proc, 'exit').then(() => true), delay(ms).then(() => false)]);
}

async function stop(proc: ChildProcess | undefined) {
  if (!proc || proc.exitCode !== null || proc.signalCode !== null) return;
  proc.kill('SIGTERM');

  if (!(await exited(proc, 8000))) {
    proc.kill('SIGKILL');
    await exited(proc, 3000);
  }
}

function redact(line: string) {
  return line
    .replaceAll(root, '<repository>')
    .replace(/(\/api\/invite\/)[^/\s"?]+/g, '$1[redacted]')
    .replace(/(share=)[^&\s"]+/g, '$1[redacted]')
    .replace(/((?:password|cookie|authorization|token)["']?\s*[:=]\s*["']?)[^\s,"']+/gi, '$1[redacted]');
}

async function startServer() {
  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    TMPDIR: process.env.TMPDIR,
    NODE_ENV: 'production',
    PORT: String(serverPort),
    PUBLIC_URL: base,
    FOLIO_BOOTSTRAP_ADMIN_EMAIL: bootstrapEmail,
    DATABASE_URL: databaseUrl.href,
    REDIS_URL: `redis://127.0.0.1:${redisPort}`,
    FOLIO_SECRET: 'viewer-refusal-gate-local-fixture-only-32-bytes',
    SENTRY_DSN: '',
    SENTRY_AUTH_TOKEN: '',
    POSTHOG_API_KEY: '',
  };

  const proc = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  server = proc;
  log?.write(`START pid=${proc.pid}\n`);

  for (const stream of [proc.stdout, proc.stderr]) {
    let pending = '';
    stream?.setEncoding('utf8');
    stream?.on('data', (chunk) => {
      pending += chunk;
      const lines = pending.split('\n');
      pending = lines.pop()!;

      for (const l of lines) log?.write(redact(l) + '\n');
    });
  }

  ownData = true;
  const deadline = Date.now() + 240_000;

  while (Date.now() < deadline) {
    if (proc.exitCode !== null || proc.signalCode !== null)
      throw new Error(`server exited during startup (${proc.exitCode ?? proc.signalCode}); see artifacts/server.log`);

    try {
      if ((await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(1000) })).ok) return;
    } catch {
      /* not listening yet */
    }

    await delay(250);
  }

  throw new Error('server readiness timed out after 240 s; see artifacts/server.log');
}

async function cleanup() {
  if (closing) return;
  closing = true;
  await stop(child);
  await stop(server);

  if (composeStarted) execFileSync('docker', [...compose, 'down', '--volumes', '--remove-orphans'], { stdio: 'ignore', timeout: 90_000, env: composeEnv });

  if (ownData) fs.rmSync(data, { recursive: true, force: true });

  if (log) await new Promise<void>((resolve) => log!.end(resolve));
}

async function run(file: string, argv: string[], extraEnv: Record<string, string>) {
  child = spawn(process.execPath, [file, ...argv], { cwd: root, stdio: 'inherit', env: { ...process.env, ...extraEnv } });
  const [code] = (await once(child, 'exit')) as [number | null];
  child = undefined;

  return code ?? 1;
}

interface Row {
  phase: string;
  id: string;
  title: string;
  status: string;
  error: string;
}

const clean = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, '');

function collect(): Row[] {
  const rows: Row[] = [];
  const id = (t: string) => /\[(VF-\d+)\]/.exec(t)?.[1] ?? '?';
  const vitest = path.join(artifacts, 'vitest.json');

  if (fs.existsSync(vitest)) {
    const raw = JSON.parse(fs.readFileSync(vitest, 'utf8'));

    for (const f of raw.testResults ?? [])
      for (const c of f.assertionResults ?? []) {
        const phase = String(f.name).includes('/client-') ? 'client' : 'server';
        rows.push({
          phase,
          id: id(c.title),
          title: c.title.replace(/^\[VF-\d+\] /, ''),
          status: c.status,
          error:
            clean(String(c.failureMessages?.[0] ?? ''))
              .split('\n')
              .filter(Boolean)[0] ?? '',
        });
      }
  }

  const pw = path.join(artifacts, 'playwright.json');

  if (fs.existsSync(pw)) {
    const walk = (suite: any) => {
      for (const spec of suite.specs ?? [])
        for (const test of spec.tests ?? []) {
          const r = test.results?.at(-1) ?? {};

          const msg = clean(String(r.error?.message ?? ''))
            .split('\n')
            .filter(Boolean);

          rows.push({
            phase: 'browser',
            id: id(spec.title),
            title: spec.title.replace(/^\[VF-\d+\] /, ''),
            status: r.status === 'passed' ? 'passed' : (r.status ?? 'not run'),
            error: msg.slice(0, 2).join(' '),
          });
        }

      for (const s of suite.suites ?? []) walk(s);
    };

    for (const s of JSON.parse(fs.readFileSync(pw, 'utf8')).suites ?? []) walk(s);
  }

  return rows.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
}

function report(
  exitCodes: Record<string, number>,
  source: ReturnType<typeof sourceRevision>,
  build: { stamp: string; rebuilt: boolean } | undefined,
  infra: string,
) {
  const rows = collect();
  const passed = rows.filter((r) => r.status === 'passed').length;
  const cell = (s: string) => redact(s).replace(/\|/g, '\\|').slice(0, 260);

  const lines = [
    '# Viewer refusal gate',
    '',
    `Run: ${started}`,
    '',
    `Source under test: \`${source.head}\` on \`${source.branch}\`${source.dirty.length ? ` with uncommitted changes: ${source.dirty.map((d) => `\`${d.trim()}\``).join(', ')}` : ' (clean web, server and shared)'}.`,
    '',
    `Client build stamp: \`${build?.stamp ?? 'none'}\`${build?.rebuilt ? ' (rebuilt for this run)' : ' (reused)'}.`,
    '',
    `Reproduce: \`${command}\``,
    '',
    `Exit codes: ${
      Object.entries(exitCodes)
        .map(([k, v]) => `${k} ${v}`)
        .join(', ') || 'none'
    }. Cases: ${rows.length}. Passed: ${passed}. Failed: ${rows.length - passed}.`,
    '',
    ...(infra ? [`Infrastructure error: ${redact(infra)}`, ''] : []),
    'Browser cases keep a Playwright trace and screenshots under `artifacts/test-results/`; open one with `npx playwright show-trace <path>/trace.zip`. The server log is `artifacts/server.log`.',
    '',
    '| Case | Phase | Title | Result | First failure |',
    '|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.id} | ${r.phase} | ${cell(r.title)} | ${r.status === 'passed' ? 'PASS' : 'FAIL'} | ${cell(r.error)} |`),
    '',
  ];

  fs.writeFileSync(path.join(folder, 'report.md'), lines.join('\n'));
  fs.writeFileSync(
    path.join(artifacts, 'run.json'),
    JSON.stringify({ started, source, build, project, exitCodes, infra, command, cases: rows, cleanedUp: !server }, null, 2) + '\n',
  );
}

async function main() {
  for (const port of [serverPort, postgresPort, redisPort]) await freePort(port);
  assert.ok(!fs.existsSync(data), "refusing to run: data/ exists and may hold another run's pages");
  fs.rmSync(artifacts, { recursive: true, force: true });
  fs.mkdirSync(artifacts, { recursive: true });
  log = fs.createWriteStream(path.join(artifacts, 'server.log'));
  const source = sourceRevision();
  let build: { stamp: string; rebuilt: boolean } | undefined;
  const exitCodes: Record<string, number> = {};
  let infra = '';

  try {
    if (phases.includes('browser')) build = buildClient();
    composeStarted = true;
    execFileSync('docker', [...compose, 'up', '-d', '--wait', '--wait-timeout', '180'], { stdio: 'inherit', timeout: 240_000, env: composeEnv });
    await startServer();
    const env = { AUTHZ_LIVE_GATE_BASE: base, AUTHZ_LIVE_GATE_DATABASE_URL: databaseUrl.href, VF_SERVER_LOG: path.join(artifacts, 'server.log') };

    if (process.env.VF_HOLD_FILE) {
      // Author's loop: keep the stack up so cases can be rerun by hand. SIGTERM ends it.
      fs.writeFileSync(process.env.VF_HOLD_FILE, JSON.stringify({ ...env, VF_RUNNER_PID: String(process.pid) }));
      await new Promise<void>(() => undefined);
    }

    const grep = filter.join('|');
    const vitestPhases = phases.filter((p) => p !== 'browser');

    if (vitestPhases.length) {
      const files = vitestPhases.map((p) => `e2e/viewer-refusal/${p}-`);
      exitCodes.vitest = await run(
        'node_modules/vitest/vitest.mjs',
        ['run', '--config', 'e2e/viewer-refusal/vitest.config.ts', ...files, ...(grep ? ['-t', grep] : [])],
        env,
      );
    }

    if (phases.includes('browser')) {
      exitCodes.playwright = await run(
        'node_modules/@playwright/test/cli.js',
        ['test', '--config', 'e2e/viewer-refusal/playwright.config.ts', ...(grep ? ['--grep', grep] : [])],
        env,
      );
    }
  } catch (error) {
    infra = String((error as Error).message ?? error);
    console.error(redact(infra));
    exitCodes.infrastructure = 1;
  } finally {
    try {
      await cleanup();
    } catch (error) {
      infra += ` cleanup: ${String(error)}`;
      exitCodes.cleanup = 1;
    }

    server = undefined;
    report(exitCodes, source, build, infra);
  }

  const code = Object.values(exitCodes).some((c) => c !== 0) ? 1 : 0;
  console.log(`\nReport: e2e/viewer-refusal/report.md\nReproduce: ${command}`);
  process.exit(code);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => {
    void cleanup().then(() => process.exit(130));
  });

await main();
