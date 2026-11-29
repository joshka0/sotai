import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { Stack, ROOT, DATA, redact } from './stack.ts';
import { API } from './api.ts';
import { BrowserGate } from './browser.ts';
import { generate } from './fixtures.ts';
import { themeCases, validationCases } from './cases.ts';
import { regressionCases, cleanups, BASELINE } from './regressions.ts';
import { command, stopCommand } from './command.ts';
import { type Case, evidence, Prerequisite, sha } from './evidence.ts';

const args = process.argv.slice(2);

const {
  values: { regressions = false, only },
} = parseArgs({ args, options: { regressions: { type: 'boolean' }, only: { type: 'string' } } });

const root = import.meta.dirname;

const stamp = `${Date.now()}-${process.pid}`;

const folder = path.join(root, 'artifacts', stamp);

fs.mkdirSync(folder, { recursive: true });

const started = Date.now();

const budgetMs = (regressions ? 60 : 20) * 60_000;

const source = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();

const sourceFiles = fs.readdirSync(root).filter((name) => /\.(ts|mjs|json|yaml|md)$/.test(name) && !/report/i.test(name));

const sources = Object.fromEntries(sourceFiles.map((name) => [name, fs.readFileSync(path.join(root, name), 'utf8')]));

fs.writeFileSync(path.join(folder, 'sources.json'), JSON.stringify(sources, null, 2));

const hashes = Object.fromEntries(Object.entries(sources).map(([name, source]) => [name, sha(source)]));

const ids = [...fs.readFileSync(path.join(root, 'FAILURE-LIST.md'), 'utf8').matchAll(/^\| ([TVCR]\d+) \|/gm)].map((m) => m[1]);

const wanted = ids.filter((id) => id.startsWith('R') === regressions);

const filter = only?.split(',');

assert.ok(!filter || filter.every((id) => wanted.includes(id)), '--only must name ids in the selected mode');

const selected: Case[] = [];

let cursor = 0;

let finishing = false;

let cleanupDone = false;

type Status = 'PASS' | 'RED' | 'PREREQUISITE-RED' | 'HARNESS_ERROR' | 'BUDGET';

type Result = { id: string; name: string; status: Status; elapsedMs: number; evidence: string[]; error?: string };

const results: Result[] = [];

let stack: Stack | undefined;

let browser: BrowserGate | undefined;

const stacks: { project: string; ports: object; serverPids: number[] }[] = [];

let ownBuild = false;

function report() {
  const totals = Object.fromEntries(
    ['PASS', 'RED', 'PREREQUISITE-RED', 'HARNESS_ERROR', 'BUDGET'].map((status) => [status, results.filter((r) => r.status === status).length]),
  );

  const value = {
    source,
    baseline: BASELINE,
    command: `npm run gate:theme${args.length ? ` -- ${args.join(' ')}` : ''}`,
    started: new Date(started).toISOString(),
    elapsedMs: Date.now() - started,
    budgetMs,
    hashes,
    stacks,
    cleanupDone,
    dataAbsent: !fs.existsSync(DATA),
    totals,
    results,
  };

  fs.writeFileSync(path.join(folder, 'results.json'), JSON.stringify(value, null, 2) + '\n');
  const escape = (text: string) => redact(text).replaceAll('|', '\\|').replaceAll('\n', ' ').slice(0, 1500);

  const lines = [
    '# Instance theme gate run',
    '',
    `Source: \`${source}\`. Test baseline: \`${BASELINE}\`.`,
    '',
    `Reproduce: \`${value.command}\`.`,
    '',
    `Started: ${value.started}. Elapsed: ${value.elapsedMs} ms. Budget: ${budgetMs} ms.`,
    '',
    `Results: ${JSON.stringify(totals)}. Cleanup complete: ${cleanupDone}.`,
    '',
    `Receipt: \`artifacts/${stamp}/results.json\`. The directory also has gate sources, logs, computed colours, fixture hashes and screenshots.`,
    '',
    '| Item | Selected | Finished | Result |',
    '|---|---:|---:|---|',
  ];

  for (const id of ids) {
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
  for (const close of [stopCommand, ...[...cleanups].reverse(), async () => browser?.close(), async () => stack?.close()]) {
    try {
      await close();
    } catch (error) {
      results.push({ id: 'CLEANUP', name: 'owned resource cleanup', status: 'HARNESS_ERROR', elapsedMs: 0, evidence: [], error: redact(String(error)) });
    }
  }

  if (!results.some((r) => r.id === 'CLEANUP')) {
    fs.rmSync(path.join(folder, 'fixtures'), { recursive: true, force: true });

    if (ownBuild) fs.rmSync(path.join(ROOT, 'web/dist'), { recursive: true, force: true });
    cleanupDone = true;
  }
}

async function interrupt(reason: string) {
  if (finishing) return;
  finishing = true;

  for (const c of selected.slice(cursor)) results.push({ id: c.id, name: c.name, status: 'BUDGET', elapsedMs: 0, evidence: [], error: reason });

  if (!selected.length) results.push({ id: 'SETUP', name: 'setup budget', status: 'BUDGET', elapsedMs: Date.now() - started, evidence: [], error: reason });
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

async function run(tests: Case[]) {
  for (const test of tests.filter(accepts)) {
    if (finishing) return;
    cursor = selected.indexOf(test);
    evidence.length = 0;
    const begin = Date.now();
    console.log(`START ${test.id} ${test.name}`);
    let status: Status = 'PASS';
    let error: string | undefined;

    try {
      await test.run();
    } catch (caught) {
      status =
        caught instanceof Prerequisite
          ? 'PREREQUISITE-RED'
          : caught instanceof assert.AssertionError || (caught instanceof Error && ['TimeoutError', 'ZodError'].includes(caught.name))
            ? 'RED'
            : 'HARNESS_ERROR';
      error = redact(String(caught));
    }

    if (finishing) return;
    results.push({ id: test.id, name: test.name, status, elapsedMs: Date.now() - begin, evidence: [...evidence], ...(error ? { error } : {}) });
    console.log(`${status} ${test.id}: ${error?.split('\n')[0] ?? test.name}`);
    report();
  }
}

try {
  assert.ok(!fs.existsSync(DATA), 'data/ exists; refuse to touch it');
  assert.ok(!fs.existsSync(path.join(ROOT, '.env')), '.env exists; refuse local secrets');

  if (regressions) {
    selected.push(...regressionCases(folder).filter(accepts));
    await run(selected);
  } else {
    const fixtures = generate(path.join(folder, 'fixtures'));
    const buildFile = path.join(ROOT, 'web/dist');
    assert.ok(!fs.existsSync(buildFile), 'web/dist exists; refuse to replace an unowned build');
    ownBuild = true;
    assert.equal(await command(folder, 'build', 'npm', ['run', 'build'], { SENTRY_AUTH_TOKEN: '', POSTHOG_API_KEY: '' }), 0, 'app build failed');
    let defaultFont = '';

    for (const fixture of fixtures) {
      stack = new Stack(path.join(folder, `${fixture.key}-server.txt`));
      const api = new API(stack, folder);
      browser = new BrowserGate(api, folder);
      stacks.push({ project: stack.project, ports: stack.ports, serverPids: stack.serverPids });
      await stack.open(false);
      await api.assets();
      // An unconfigured run supplies the no-font control independently of either file.
      await stack.start();
      await browser.open();

      if (fixture.key === 'neutral') await browser.observer.controls(await browser.page('light', false), fixture);

      if (!defaultFont) {
        const page = await browser.page('light', false);
        await browser.goto(page, '/', 'input[type="email"]');
        defaultFont = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
        await page.context().close();
      }

      await stack.stop();
      await stack.start(fixture.file);
      await browser.beforeAccount(fixture);
      await api.bootstrap();
      await browser.beforeSpace(fixture);
      await api.setup();
      const tests = [...themeCases(api, browser, fixture, defaultFont), ...validationCases(api, fixture)].filter(accepts);
      selected.push(...tests);
      await run(tests);
      await browser.close();
      await stack.close();
      browser = undefined;
      stack = undefined;
    }
  }

  for (const id of wanted.filter((id) => !filter || filter.includes(id)))
    assert.ok(
      selected.some((c) => c.id === id),
      `${id} has no executable case`,
    );
} catch (error) {
  results.push({
    id: 'SETUP',
    name: 'fixtures, build and private stack',
    status: 'HARNESS_ERROR',
    elapsedMs: Date.now() - started,
    evidence: [...evidence],
    error: redact(String(error)),
  });
} finally {
  clearTimeout(timer);

  if (!finishing) {
    finishing = true;
    await cleanup();
    report();
  }
}

console.log(`Receipt: ${path.relative(ROOT, path.join(folder, 'results.json'))}`);

process.exitCode = results.length > 0 && results.every((r) => r.status === 'PASS') ? 0 : 1;
