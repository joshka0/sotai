// Interactive Ask AI answers gate runner (ADR 0048). It runs the Playwright cases
// (G01..G15 in real Chromium, against a Vite harness and a request sink) and the
// Vitest case G16, then writes report.md and artifacts/run.json. See README.md.
import { spawnSync, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { harnessPort, sinkPort } from './env.js';

const root = path.resolve(import.meta.dirname, '../..');

const folder = path.join(root, 'e2e/assistant-openui');

const artifacts = path.join(folder, 'artifacts');

const extra = process.argv.slice(2); // passed to `playwright test`, for example --grep G08

const command = `npm run gate:assistant-openui${extra.length ? ` -- ${extra.map(a => `'${a}'`).join(' ')}` : ''}`;

const started = new Date().toISOString();

async function freePort(port: number) {
  const probe = net.createServer();
  await new Promise<void>((resolve, reject) => {
    probe.once('error', () => reject(new Error(`port ${port} is occupied; its owner was not stopped`)));
    probe.listen(port, '127.0.0.1', () => probe.close(() => resolve()));
  });
}

function sourceRevision() {
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const dirty = execFileSync('git', ['status', '--porcelain', '--', 'web', 'server', 'shared'], { cwd: root, encoding: 'utf8' }).trim();

  return { head, dirty: dirty ? dirty.split('\n') : [] };
}

interface CaseResult { id: string; title: string; status: string; error: string }

const clean = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, '').split('\n').filter(Boolean).slice(0, 3).join(' ');

function playwrightCases(): CaseResult[] {
  const file = path.join(artifacts, 'results.json');

  if (!fs.existsSync(file)) return [];
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const out: CaseResult[] = [];

  const walk = (suite: any) => {
    for (const spec of suite.specs ?? []) for (const t of spec.tests ?? []) {
      const r = t.results?.at(-1) ?? {};
      out.push({ id: /G\d\d/.exec(spec.title)?.[0] ?? '?', title: spec.title, status: r.status ?? 'not run', error: clean(String(r.error?.message ?? '')) });
    }

    for (const child of suite.suites ?? []) walk(child);
  };

  for (const suite of raw.suites ?? []) walk(suite);

  return out;
}

function vitestCases(): CaseResult[] {
  const file = path.join(artifacts, 'vitest.json');

  if (!fs.existsSync(file)) return [];
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));

  return (raw.testResults ?? []).flatMap((f: any) => (f.assertionResults ?? []).map((a: any) => ({
    id: 'G16', title: a.title, status: a.status, error: clean(String(a.failureMessages?.[0] ?? '')),
  })));
}

async function main() {
  for (const port of [harnessPort, sinkPort]) await freePort(port);

  // Keep writer-report.json (the test writer's hand-off); clear every run output.
  for (const entry of fs.existsSync(artifacts) ? fs.readdirSync(artifacts) : []) if (entry !== 'writer-report.json') fs.rmSync(path.join(artifacts, entry), { recursive: true, force: true });
  fs.mkdirSync(artifacts, { recursive: true });
  const source = sourceRevision();
  const env = { ...process.env, OPENUI_TELEMETRY_DISABLED: '1' };

  const pw = spawnSync(path.join(root, 'node_modules/.bin/playwright'), ['test', '--config', path.join(folder, 'playwright.config.ts'), ...extra],
    { cwd: root, stdio: 'inherit', env });

  const vt = spawnSync(path.join(root, 'node_modules/.bin/vitest'), ['run', 'server/assistant/openuiPrompt.gate.test.ts',
    '--reporter=default', '--reporter=json', `--outputFile.json=${path.join(artifacts, 'vitest.json')}`], { cwd: root, stdio: 'inherit', env });

  const exitCode = pw.status === 0 && vt.status === 0 ? 0 : 1;
  const cases = [...playwrightCases(), ...vitestCases()];
  const passed = cases.filter(c => c.status === 'passed').length;
  const cell = (s: string) => s.replace(/\|/g, '\\|').slice(0, 300);
  fs.writeFileSync(path.join(folder, 'report.md'), [
    '# Interactive Ask AI answers gate', '',
    `Run: ${started}`, '',
    `Source under test: \`${source.head}\`${source.dirty.length ? ` with uncommitted changes: ${source.dirty.map(d => `\`${d.trim()}\``).join(', ')}` : ' (clean web, server and shared)'}.`, '',
    `Reproduce: \`${command}\``, '',
    `Exit code: ${exitCode} (Playwright ${pw.status}, Vitest ${vt.status}). Cases: ${cases.length}. Passed: ${passed}. Failed: ${cases.length - passed}.`, '',
    'Traces and screenshots: `artifacts/test-results/`. Open a trace with `npx playwright show-trace <path>/trace.zip`.', '',
    '| Id | Case | Result | First failure |', '|---|---|---|---|',
    ...cases.map(c => `| ${c.id} | ${cell(c.title)} | ${c.status === 'passed' ? 'PASS' : 'FAIL'} | ${cell(c.error)} |`), '',
  ].join('\n'));
  fs.writeFileSync(path.join(artifacts, 'run.json'), JSON.stringify({ started, source, exitCode, playwright: pw.status, vitest: vt.status }, null, 2) + '\n');
  console.log(`\nReport: e2e/assistant-openui/report.md\nReproduce: ${command}`);
  process.exit(exitCode);
}

await main();
