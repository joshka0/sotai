// Runner adapted from e2e/theme/run.ts: one private stack, ordered phases, budgets, receipts.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { Stack, ROOT, DATA, PORTS, redact } from './stack.ts';
import { HTTP } from './api.ts';
import { BrowserGate } from './browser.ts';
import { phases, type Phase } from './cases.ts';
import { regressionCases, cleanups } from './regressions.ts';
import { startConfluence, startOidc } from './mocks.ts';
import { BASELINE } from './static.ts';
import { command, stopCommand } from './command.ts';
import { type Case, evidence, Prerequisite, sha } from '../theme/evidence.ts';
import { NotRunCase } from './gate.ts';

const args = process.argv.slice(2);

const {
  values: { regressions = false, only, phase },
} = parseArgs({ args, options: { regressions: { type: 'boolean' }, only: { type: 'string' }, phase: { type: 'string' } } });

const root = import.meta.dirname;

const stamp = `${Date.now()}-${process.pid}`;

const folder = path.join(root, 'artifacts', stamp);

fs.mkdirSync(path.join(folder, 'screens'), { recursive: true });

const started = Date.now();

const budgetMs = (regressions ? 60 : 20) * 60_000;

const source = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();

const dirty = execFileSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n').filter(Boolean).length;

const sourceFiles = fs.readdirSync(root).filter((name) => /\.(ts|mjs|json|yaml|md)$/.test(name) && !/report/i.test(name));

const sources = Object.fromEntries(sourceFiles.map((name) => [name, fs.readFileSync(path.join(root, name), 'utf8')]));

fs.writeFileSync(path.join(folder, 'sources.json'), JSON.stringify(sources, null, 2));

const hashes = Object.fromEntries(Object.entries(sources).map(([name, text]) => [name, sha(text)]));

const ids = [...fs.readFileSync(path.join(root, 'FAILURE-LIST.md'), 'utf8').matchAll(/^\| ([IAHEXSR]\d+) \|/gm)].map((m) => m[1]);

const wanted = ids.filter((id) => id.startsWith('R') === regressions);

const filter = only?.split(',');

assert.ok(!filter || filter.every((id) => wanted.includes(id)), '--only must name ids in the selected mode');

assert.ok(!(phase !== undefined && regressions), '--phase selects phases of the onboarding gate, not of --regressions');

const inPhase = (p: { name: string }) => phase === undefined || p.name.includes(phase);

const selected: Case[] = [];

let cursor = 0;

let finishing = false;

let cleanupDone = false;

type Status = 'PASS' | 'RED' | 'PREREQUISITE-RED' | 'HARNESS_ERROR' | 'BUDGET' | 'NOT RUN';

type Result = { id: string; name: string; status: Status; elapsedMs: number; evidence: string[]; error?: string };

const results: Result[] = [];

const load: { at: string; loadavg: number[] }[] = [];

let stack: Stack | undefined;

let browser: BrowserGate | undefined;

let ownBuild = false;

const mocks: { close: () => Promise<void> }[] = [];

const sampleLoad = (at: string) => load.push({ at, loadavg: os.loadavg().map((n) => Math.round(n * 10) / 10) });

function report() {
  const totals = Object.fromEntries(
    ['PASS', 'RED', 'PREREQUISITE-RED', 'HARNESS_ERROR', 'BUDGET', 'NOT RUN'].map((status) => [status, results.filter((r) => r.status === status).length]),
  );

  const value = {
    source,
    dirtyFiles: dirty,
    baseline: BASELINE,
    command: `npm run gate:onboarding${args.length ? ` -- ${args.join(' ')}` : ''}`,
    started: new Date(started).toISOString(),
    elapsedMs: Date.now() - started,
    budgetMs,
    hashes,
    stack: stack ? { project: stack.project, ports: PORTS, serverPids: stack.serverPids, serverStartMs: stack.startMs } : null,
    load,
    cleanupDone,
    dataAbsent: !fs.existsSync(DATA),
    totals,
    results,
  };

  fs.writeFileSync(path.join(folder, 'results.json'), JSON.stringify(value, null, 2) + '\n');
  const escape = (text: string) => redact(text).replaceAll('|', '\\|').replaceAll('\n', ' ').slice(0, 1200);

  const lines = [
    '# Onboarding gate run',
    '',
    `Source: \`${source}\` (${dirty} uncommitted files). Test baseline: \`${BASELINE}\`.`,
    '',
    `Reproduce: \`${value.command}\`.`,
    '',
    `Started: ${value.started}. Elapsed: ${value.elapsedMs} ms. Budget: ${budgetMs} ms.`,
    '',
    `Results: ${JSON.stringify(totals)}. Cleanup complete: ${cleanupDone}.`,
    '',
    `Load average samples: ${load.map((l) => `${l.at} ${l.loadavg.join('/')}`).join('; ')}.`,
    '',
    `Receipt: \`artifacts/${stamp}/results.json\`. The folder also has gate sources, server logs, HTTP receipts, axe and layout results and screenshots.`,
    '',
    '| Item | Selected | Finished | Result |',
    '|---|---:|---:|---|',
  ];

  for (const id of wanted) {
    const tests = selected.filter((c) => c.id === id);
    const rows = results.filter((c) => c.id === id);
    lines.push(
      `| ${id} | ${tests.length} | ${rows.length} | ${!tests.length ? 'NOT RUN' : rows.length < tests.length ? 'INCOMPLETE' : [...new Set(rows.map((row) => row.status))].join(', ')} |`,
    );
  }

  lines.push('', '| Item | Scenario | Result | Evidence and failure |', '|---|---|---|---|');

  for (const r of results) lines.push(`| ${r.id} | ${escape(r.name)} | ${r.status} | ${escape([r.error ?? '', ...r.evidence].join('; '))} |`);
  fs.writeFileSync(path.join(root, regressions ? 'regression-report.md' : 'report.md'), lines.join('\n') + '\n');
}

async function cleanup() {
  for (const close of [
    stopCommand,
    ...[...cleanups].reverse(),
    async () => browser?.close(),
    async () => stack?.close(),
    ...mocks.map((m) => () => m.close()),
  ]) {
    try {
      await close();
    } catch (error) {
      results.push({ id: 'CLEANUP', name: 'owned resource cleanup', status: 'HARNESS_ERROR', elapsedMs: 0, evidence: [], error: redact(String(error)) });
    }
  }

  if (!results.some((r) => r.id === 'CLEANUP')) {
    if (ownBuild) fs.rmSync(path.join(ROOT, 'web/dist'), { recursive: true, force: true });
    cleanupDone = true;
  }
}

async function interrupt(reason: string) {
  if (finishing) return;
  finishing = true;

  for (const c of selected.slice(cursor))
    if (!results.some((r) => r.name === c.name))
      results.push(c instanceof NotRunCase ? notRunResult(c) : { id: c.id, name: c.name, status: 'BUDGET', elapsedMs: 0, evidence: [], error: reason });

  if (!selected.length) results.push({ id: 'SETUP', name: 'setup budget', status: 'BUDGET', elapsedMs: Date.now() - started, evidence: [], error: reason });
  sampleLoad('interrupt');
  await cleanup();
  report();
  process.exit(1);
}

const timer = setTimeout(() => {
  void interrupt('invocation budget exhausted');
}, budgetMs);

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    void interrupt(`interrupted by ${signal}`);
  });

const accepts = (c: Case) => !filter || filter.includes(c.id);

function classify(caught: unknown): Status {
  if (caught instanceof Prerequisite) return 'PREREQUISITE-RED';

  return caught instanceof assert.AssertionError || (caught instanceof Error && ['TimeoutError', 'ZodError'].includes(caught.name)) ? 'RED' : 'HARNESS_ERROR';
}

const notRunResult = (c: NotRunCase): Result => ({ id: c.id, name: c.name, status: 'NOT RUN', elapsedMs: 0, evidence: [], error: redact(c.reason) });

async function run(tests: Case[]) {
  for (const t of tests) {
    if (finishing) return;
    cursor = selected.indexOf(t);
    evidence.length = 0;

    if (t instanceof NotRunCase) {
      results.push(notRunResult(t));
      console.log(`NOT RUN ${t.id}: ${redact(t.reason)}`);
      report();
      continue;
    }

    const begin = Date.now();
    console.log(`START ${t.id} ${t.name}`);
    let status: Status = 'PASS';
    let error: string | undefined;

    try {
      await t.run();
    } catch (caught) {
      status = classify(caught);
      error = redact(String(caught));
    }

    if (finishing) return;
    results.push({ id: t.id, name: t.name, status, elapsedMs: Date.now() - begin, evidence: [...evidence], ...(error ? { error } : {}) });
    console.log(`${status} ${t.id}: ${error?.split('\n')[0] ?? t.name}`);
    report();
  }
}

try {
  assert.ok(!fs.existsSync(DATA), 'data/ exists; refuse to touch it');
  assert.ok(!fs.existsSync(path.join(ROOT, '.env')), '.env exists; refuse local secrets');
  sampleLoad('start');

  if (regressions) {
    // A child gate (offline-ids) builds web/dist and keeps it; a build that appears during this run is ours to remove.
    assert.ok(!fs.existsSync(path.join(ROOT, 'web/dist')), 'web/dist exists; refuse to remove an unowned build later');
    ownBuild = true;
    selected.push(...regressionCases(folder).filter(accepts));
    await run(selected);
  } else {
    assert.ok(!fs.existsSync(path.join(ROOT, 'web/dist')), 'web/dist exists; refuse to replace an unowned build');
    ownBuild = true;
    assert.equal(await command(folder, 'build', 'npm', ['run', 'build'], { SENTRY_AUTH_TOKEN: '', POSTHOG_API_KEY: '' }), 0, 'app build failed');
    sampleLoad('built');
    stack = new Stack(path.join(folder, 'server.txt'));
    await stack.open();
    const oidc = await startOidc(PORTS.oidc, stack.base);
    mocks.push(oidc);
    const confluence = await startConfluence(PORTS.confluence);
    mocks.push(confluence);
    browser = new BrowserGate(stack, folder);
    await browser.open();
    const list: Phase[] = phases({ stack, http: new HTTP(stack, folder), browser, folder, oidc, confluence });

    if (phase !== undefined) assert.ok(list.some(inPhase), `--phase ${phase} matches no phase name`);

    for (const p of list.filter(inPhase)) selected.push(...p.cases.filter(accepts));

    for (const p of list.filter(inPhase)) {
      const tests = p.cases.filter(accepts);

      if (!tests.length || finishing) continue;
      evidence.length = 0;
      console.log(`PHASE ${p.name}`);
      sampleLoad(p.name);

      try {
        await p.setup();
      } catch (caught) {
        const error = redact(`phase setup failed: ${String(caught)}`);

        for (const t of tests)
          results.push(
            t instanceof NotRunCase ? notRunResult(t) : { id: t.id, name: t.name, status: 'HARNESS_ERROR', elapsedMs: 0, evidence: [...evidence], error },
          );
        console.log(`HARNESS_ERROR phase ${p.name}: ${error.split('\n')[0]}`);
        report();
        continue;
      }

      await run(tests);
      await browser.closeAll();
    }
  }

  if (phase === undefined)
    for (const id of wanted.filter((id) => !filter || filter.includes(id)))
      assert.ok(
        selected.some((c) => c.id === id),
        `${id} has no executable case`,
      );
} catch (error) {
  results.push({
    id: 'SETUP',
    name: 'build, private stack and fixtures',
    status: 'HARNESS_ERROR',
    elapsedMs: Date.now() - started,
    evidence: [...evidence],
    error: redact(String(error)),
  });
} finally {
  clearTimeout(timer);

  if (!finishing) {
    finishing = true;
    sampleLoad('end');
    await cleanup();
    report();
  }
}

console.log(`Receipt: ${path.relative(ROOT, path.join(folder, 'results.json'))}`);

process.exitCode = results.length > 0 && results.every((r) => r.status === 'PASS') ? 0 : 1;
