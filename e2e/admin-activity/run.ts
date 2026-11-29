// Admin Activity gate runner. It starts a disposable PostgreSQL 17 and Redis 7 (Docker containers with unique
// names), builds the web client when its inputs changed, runs the Playwright cases of this folder with one
// worker, writes artifacts/report.json and artifacts/report.md (case ids, results, exit codes, source SHA,
// repeat command), and removes what it started. See README.md.
import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { ARTIFACTS, BASE_REF, FOLDER, PORTS, ROOT } from './env.ts';

const extra = process.argv.slice(2); // passed to `playwright test`, for example --project=api -g '\[L09\]'

const command = `npm run gate:admin-activity${extra.length ? ` -- ${extra.map((a) => `'${a}'`).join(' ')}` : ''}`;

const suffix = `${process.pid}-${randomUUID().slice(0, 8)}`;

const names = { pg: `sotai-activity-gate-pg-${suffix}`, redis: `sotai-activity-gate-redis-${suffix}` };

const password = randomBytes(24).toString('base64url');

const dataDir = path.join(ROOT, 'data');

const dist = path.join(ROOT, 'web/dist');

const stampFile = path.join(dist, '.activity-gate-stamp');

const started = new Date();

const startedContainers: string[] = [];

let playwright: ChildProcess | undefined;

let ownData = false;

let finishing = false;

/** Cases of FAILURE-LIST.md that no test of this gate can show, and why. The report lists them as NOT COVERED. */
const NOT_COVERED: Record<string, string> = {
  R05: 'A live timer after shutdown or a second timer in one instance cannot be seen from outside the process without a test hook; the contract forbids one.',
  'R03-overlap': 'A cleanup that overlaps itself or a concurrent audit insert needs a clock or hook; only the failed-startup half of R03 is tested.',
  'R02-24h': 'The 24-hour repeat cannot be waited for in E2E; only startup cleanup is tested (R02, R01).',
  'R01-ms-dst':
    'A one-millisecond boundary, a leap-year window and a DST change need a controlled clock: the gate keeps 15 minutes of margin on the real clock.',
  'A04-oauth-entra':
    'An OAuth access token and an Entra API token need an identity provider; the REST surface of server/auth/identity.ts accepts neither, and PAT, agent token and run grant are tested.',
  'U08-parity': 'Parity of the two builds is shown by running this same suite on main and on the legacy React build, not by one run.',
};

function sh(file: string, args: string[], options: { cwd?: string; env?: NodeJS.ProcessEnv; timeout?: number } = {}) {
  return execFileSync(file, args, {
    cwd: options.cwd ?? ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: options.timeout ?? 120_000,
    env: options.env,
  });
}

async function freePort(port: number) {
  const probe = net.createServer();
  await new Promise<void>((resolve, reject) => {
    probe.once('error', () => reject(new Error(`port ${port} is occupied; the gate does not stop its owner`)));
    probe.listen(port, '127.0.0.1', () => probe.close(() => resolve()));
  });
}

function clientStamp() {
  const hash = createHash('sha256');

  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);

      if (entry.isDirectory()) walk(full);
      else {
        hash.update(path.relative(ROOT, full));
        hash.update(fs.readFileSync(full));
      }
    }
  };

  walk(path.join(ROOT, 'web/src'));
  walk(path.join(ROOT, 'shared'));

  for (const file of ['web/index.html', 'web/vite.config.ts', 'package-lock.json']) hash.update(fs.readFileSync(path.join(ROOT, file)));

  return hash.digest('hex');
}

/** The build is reused only when every input is byte-identical. The exit code is what the U09 case checks. */
function build() {
  const stamp = clientStamp();

  if (fs.existsSync(stampFile) && fs.readFileSync(stampFile, 'utf8') === stamp) return { exit: 0, rebuilt: false, stamp };
  console.log('Building the web client (inputs changed) ...');

  const result = spawnSync('npm', ['run', 'build'], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 900_000,
    env: { ...process.env, SENTRY_AUTH_TOKEN: '', POSTHOG_API_KEY: '' },
  });

  fs.writeFileSync(path.join(ARTIFACTS, 'build.log'), `${result.stdout}\n${result.stderr}`);

  if (result.status === 0) fs.writeFileSync(stampFile, stamp);

  return { exit: result.status ?? 1, rebuilt: true, stamp };
}

async function startContainers() {
  for (const port of Object.values(PORTS)) await freePort(port);

  const run = (name: string, args: string[]) => {
    sh('docker', ['run', '-d', '--name', name, ...args]);
    startedContainers.push(name);
  };

  run(names.pg, [
    '-e',
    'POSTGRES_USER=gate',
    '-e',
    `POSTGRES_PASSWORD=${password}`,
    '-e',
    'POSTGRES_DB=activity_gate',
    '-p',
    `127.0.0.1:${PORTS.postgres}:5432`,
    '--tmpfs',
    '/var/lib/postgresql/data',
    'postgres:17-alpine',
  ]);
  run(names.redis, ['-p', `127.0.0.1:${PORTS.redis}:6379`, 'redis:7-alpine', 'redis-server', '--save', '', '--appendonly', 'no']);

  for (let i = 0; i < 120; i++) {
    const pg = spawnSync('docker', ['exec', names.pg, 'pg_isready', '-U', 'gate', '-d', 'activity_gate'], { stdio: 'ignore' });
    const redis = spawnSync('docker', ['exec', names.redis, 'redis-cli', 'ping'], { stdio: 'ignore' });

    if (pg.status === 0 && redis.status === 0) {
      await delay(1500);

      return;
    } // the Postgres image restarts once after its init script

    await delay(1000);
  }

  throw new Error('PostgreSQL or Redis did not become ready');
}

/** The server that a spec started is detached from Playwright's workers: stop it by the pid file. */
function stopSpecServer() {
  const file = path.join(ARTIFACTS, 'server.pid');

  try {
    const pid = Number(fs.readFileSync(file, 'utf8'));

    if (pid > 0) {
      try {
        process.kill(pid, 'SIGTERM');
      } catch {
        /* gone */
      }
    }

    fs.rmSync(file, { force: true });
  } catch {
    /* no server */
  }
}

function cleanup() {
  stopSpecServer();

  for (const name of startedContainers.splice(0)) spawnSync('docker', ['rm', '-f', '-v', name], { stdio: 'ignore' });

  if (ownData) {
    fs.rmSync(dataDir, { recursive: true, force: true });
    ownData = false;
  }
}

function sourceRevision() {
  const head = sh('git', ['rev-parse', 'HEAD']).trim();
  const dirty = sh('git', ['status', '--porcelain', '--', 'web', 'server', 'shared', 'db']).trim();

  return { head, base: BASE_REF, dirty: dirty ? dirty.split('\n') : [] };
}

type Status = 'passed' | 'failed' | 'timedOut' | 'skipped' | 'interrupted';

interface Spec {
  title: string;
  ok: boolean;
  tests: { results: { status: Status; duration: number; error?: { message?: string }; errors?: { message?: string }[] }[] }[];
}

function walkSuites(suite: any, out: Spec[] = []): Spec[] {
  for (const spec of suite.specs ?? []) out.push(spec);

  for (const child of suite.suites ?? []) walkSuites(child, out);

  return out;
}

const strip = (text: string) => text.replace(/\u001b\[[0-9;]*m/g, '');

function report(info: { playwrightExit: number | null; build: ReturnType<typeof build> | undefined; buildSkipped: boolean }) {
  const failureList = fs.readFileSync(path.join(FOLDER, 'FAILURE-LIST.md'), 'utf8');
  const allIds = [...failureList.matchAll(/^\| ([A-Z]\d{2}) \|/gm)].map((m) => m[1]!);
  const resultsFile = path.join(ARTIFACTS, 'results.json');
  const specs = fs.existsSync(resultsFile) ? walkSuites({ suites: JSON.parse(fs.readFileSync(resultsFile, 'utf8')).suites }) : [];

  const tests = specs.map((spec) => {
    const last = spec.tests[0]?.results.at(-1);

    const message = strip(last?.error?.message ?? last?.errors?.[0]?.message ?? '')
      .split('\n')
      .filter(Boolean)
      .slice(0, 3)
      .join(' ')
      .slice(0, 600);

    return {
      ids: [...spec.title.matchAll(/\[([A-Z]\d{2})\]/g)].map((m) => m[1]!),
      title: spec.title,
      status: (last?.status ?? 'skipped') as Status,
      durationMs: last?.duration ?? 0,
      failure: message,
    };
  });

  const cases = allIds.map((id) => {
    const owners = tests.filter((t) => t.ids.includes(id));

    const status =
      owners.length === 0
        ? 'NOT COVERED'
        : owners.every((t) => t.status === 'passed')
          ? 'PASS'
          : owners.some((t) => t.status !== 'passed' && t.status !== 'skipped')
            ? 'FAIL'
            : 'NOT RUN';

    return { id, status, tests: owners.map((t) => t.title), failure: owners.find((t) => t.status !== 'passed')?.failure ?? '' };
  });

  const value = {
    command,
    started: started.toISOString(),
    finished: new Date().toISOString(),
    source: sourceRevision(),
    exitCodes: { playwright: info.playwrightExit, build: info.buildSkipped ? null : (info.build?.exit ?? null) },
    web: { rebuilt: info.build?.rebuilt ?? null, stamp: info.build?.stamp ?? null },
    containers: { postgres: names.pg, redis: names.redis }, // both are removed after this report is written
    notCovered: NOT_COVERED,
    cases,
    tests,
    evidence: {
      playwrightJson: 'e2e/admin-activity/artifacts/results.json',
      traces: 'e2e/admin-activity/artifacts/test-results/*/trace.zip (npx playwright show-trace <zip>)',
      serverLogs: 'e2e/admin-activity/artifacts/server-*.log',
    },
  };

  fs.writeFileSync(path.join(ARTIFACTS, 'report.json'), JSON.stringify(value, null, 2) + '\n');
  const cell = (text: string) => text.replaceAll('|', '\\|').replaceAll('\n', ' ');

  const md = [
    '# Admin Activity gate run',
    '',
    `Source: \`${value.source.head}\` (base \`${BASE_REF}\`)${value.source.dirty.length ? `, ${value.source.dirty.length} changed product files` : ''}.`,
    `Reproduce: \`${command}\``,
    `Exit codes: ${JSON.stringify(value.exitCodes)}. Started ${value.started}.`,
    '',
    '| Case | Result | Test | First failure |',
    '|---|---|---|---|',
    ...cases.map((c) => `| ${c.id} | ${c.status} | ${cell(c.tests.join('; ')).slice(0, 160)} | ${cell(c.failure).slice(0, 300)} |`),
    '',
    '## Cases this gate cannot show',
    '',
    ...Object.entries(NOT_COVERED).map(([id, why]) => `- ${id}: ${why}`),
    '',
  ];

  fs.writeFileSync(path.join(ARTIFACTS, 'report.md'), md.join('\n'));
  const counts = Object.fromEntries(['PASS', 'FAIL', 'NOT RUN', 'NOT COVERED'].map((s) => [s, cases.filter((c) => c.status === s).length]));
  console.log(`\nCases: ${JSON.stringify(counts)}`);
  console.log('Report: e2e/admin-activity/artifacts/report.md and report.json');
  console.log(`Reproduce: ${command}`);
}

async function main() {
  fs.mkdirSync(ARTIFACTS, { recursive: true });

  for (const stale of ['results.json', 'report.json', 'report.md']) fs.rmSync(path.join(ARTIFACTS, stale), { force: true });
  fs.rmSync(path.join(ARTIFACTS, 'test-results'), { recursive: true, force: true });

  for (const old of fs.readdirSync(ARTIFACTS).filter((f) => /^(server-|state-|world-|server\.pid)/.test(f))) fs.rmSync(path.join(ARTIFACTS, old));
  ownData = !fs.existsSync(dataDir);
  const onlyApi = extra.some((a) => a === '--project=api' || a === '--project');
  const builtResult = onlyApi ? undefined : build();
  await startContainers();
  const url = new URL(`postgresql://127.0.0.1:${PORTS.postgres}/activity_gate`);
  url.username = 'gate';
  url.password = password;
  const env = { ...process.env, ACTIVITY_GATE_DATABASE_URL: url.href, ...(builtResult ? { ACTIVITY_GATE_BUILD_EXIT: String(builtResult.exit) } : {}) };
  const child = spawn('npx', ['playwright', 'test', '-c', path.join(FOLDER, 'playwright.config.ts'), ...extra], { cwd: ROOT, env, stdio: 'inherit' });
  playwright = child;
  const exit = await new Promise<number | null>((resolve) => child.on('exit', (code) => resolve(code)));
  report({ playwrightExit: exit, build: builtResult, buildSkipped: !builtResult });

  return exit ?? 1;
}

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    if (finishing) return;
    finishing = true;
    playwright?.kill('SIGTERM');
    cleanup();
    process.exit(130);
  });

let code = 1;

try {
  code = await main();
} catch (error) {
  console.error(String(error instanceof Error ? error.message : error).replaceAll(password, '[redacted]'));
} finally {
  finishing = true;
  cleanup();
}

process.exitCode = code;
