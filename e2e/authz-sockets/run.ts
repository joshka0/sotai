// Runner of the live-session gate: starts the stack, runs the gate files with
// Vitest, writes report.md, and removes everything it started.
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ROOT, Stack, redact } from './stack.ts';

const folder = path.join(ROOT, 'e2e/authz-sockets');

const artifacts = path.join(folder, 'artifacts');

const started = new Date().toISOString();

const source = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();

const dirty = execFileSync('git', ['status', '--porcelain', '--', 'server', 'web', 'shared'], { cwd: ROOT, encoding: 'utf8' }).trim();

const files = ['FAILURE-LIST.md', 'client.ts', 'fixtures.ts', 'sockets.gate.ts', 'shares.gate.ts', 'links.gate.ts', 'trash.gate.ts', 'stack.ts', 'run.ts', 'compose.yaml', 'vitest.config.ts'];

const hashes = Object.fromEntries(files.map((f) => [f, createHash('sha256').update(fs.readFileSync(path.join(folder, f))).digest('hex')]));

fs.mkdirSync(artifacts, { recursive: true });

fs.rmSync(path.join(artifacts, 'results.json'), { force: true });

const stack = new Stack(path.join(artifacts, 'server.txt'));

let vitest: ChildProcess | undefined;

let code = 1;

let infrastructure = '';

let closing = false;

async function cleanup() {
  if (closing) return;
  closing = true;

  if (vitest && vitest.exitCode === null) { vitest.kill('SIGTERM'); await once(vitest, 'exit'); }

  await stack.close();
}

function report() {
  const resultFile = path.join(artifacts, 'results.json');
  const raw = fs.existsSync(resultFile) ? JSON.parse(fs.readFileSync(resultFile, 'utf8')) : {};
  const cases: any[] = (raw.testResults ?? []).flatMap((f: any) => f.assertionResults ?? []);
  const passed = cases.filter((c) => c.status === 'passed').length;
  const line = `Cases: ${cases.length}. Passed: ${passed}. Failed: ${cases.length - passed}.`;

  const out = [
    '# Live-session and share-link gate', '',
    `Run: ${started}. Source under test: \`${source}\`${dirty ? ' with uncommitted changes in server/, web/ or shared/ (a self-check plant)' : ''}.`, '',
    'Command: `npm run gate:authz-sockets`', '',
    `Exit code: ${code}. ${line}`, '',
    infrastructure ? `Infrastructure failure: ${redact(infrastructure)}` : `Server start: ${(stack.startupMs / 1000).toFixed(1)} s. Ports: server ${stack.ports.server}, PostgreSQL ${stack.ports.postgres}, Redis ${stack.ports.redis}.`, '',
    '| Item | Case | Result | First failure |', '|---|---|---|---|',
  ];

  for (const c of cases) {
    const id = /\[([A-Z]\d+)\]/.exec(c.fullName)?.[1] ?? '?';
    const reason = c.status === 'passed' ? '' : String(c.failureMessages?.[0] ?? 'did not finish').split('\n')[0].replace(/\|/g, '\\|').slice(0, 240);
    out.push(`| ${id} | ${c.title.replace(/^\[[A-Z]\d+\] /, '').replace(/\|/g, '\\|')} | ${c.status === 'passed' ? 'PASS' : 'FAIL'} | ${redact(reason)} |`);
  }

  fs.writeFileSync(path.join(folder, 'report.md'), out.join('\n') + '\n');
  fs.writeFileSync(path.join(artifacts, 'run.json'), JSON.stringify({ started, source, dirty: Boolean(dirty), project: stack.project, ports: stack.ports, serverPids: stack.serverPids, hashes, exitCode: code, infrastructure }, null, 2) + '\n');
  console.log(`gate:authz-sockets ${line} Exit code: ${code}.`);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => {
  infrastructure = `runner interrupted by ${signal}`;
  void cleanup().finally(() => { report(); process.exit(130); });
});

try {
  await stack.open();
  vitest = spawn(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--config', 'e2e/authz-sockets/vitest.config.ts', ...process.argv.slice(2)], {
    cwd: ROOT, stdio: 'inherit', env: { ...process.env, AUTHZ_LIVE_GATE_BASE: stack.base, AUTHZ_LIVE_GATE_DATABASE_URL: stack.databaseUrl() },
  });
  const [result] = await once(vitest, 'exit');
  code = typeof result === 'number' ? result : 1;
} catch (error) {
  infrastructure = String(error);
  console.error(redact(infrastructure));
  code = 1;
} finally {
  try { await cleanup(); } catch (error) { infrastructure += ` cleanup: ${String(error)}`; code = 1; }

  report();
}

process.exitCode = code;
