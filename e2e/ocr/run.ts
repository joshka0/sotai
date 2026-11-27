import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { API, observations, Prerequisite } from './api.ts';
import { Stack, ROOT, redact, DATA } from './stack.ts';
import { generate, sha } from './fixtures.ts';
import { contentCases, type Case } from './cases.ts';
import { regressionCases, regressionCleanup, BASELINE } from './regressions.ts';
import { stopCommand } from './command.ts';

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

const source = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();

const command = `npm run gate:ocr${args.length ? ` -- ${args.join(' ')}` : ''}`;

const files = fs.readdirSync(root).filter((name) => /\.(?:ts|mjs|swift|yaml|json|md)$/.test(name) && !/REPORT|report/.test(name));

const gateHashes = Object.fromEntries(files.map((file) => [file, sha(fs.readFileSync(path.join(root, file)))]));

fs.writeFileSync(
  path.join(folder, 'sources.json'),
  JSON.stringify(Object.fromEntries(files.map((file) => [file, fs.readFileSync(path.join(root, file), 'utf8')])), null, 2),
);

const ids = [...fs.readFileSync(path.join(root, 'FAILURE-LIST.md'), 'utf8').matchAll(/^\| ([OCADR]\d+) \|/gm)].map((match) => match[1]);

type Status = 'PASS' | 'RED' | 'PREREQUISITE-RED' | 'HARNESS_ERROR' | 'BUDGET';

type Result = { id: string; name: string; status: Status; elapsedMs: number; evidence: string[]; error?: string };

const results: Result[] = [];

let selected: Case[] = [];

let cursor = 0;

let active: Case | undefined;

const stack = new Stack(path.join(folder, 'server.txt'));

const api = new API(stack, path.join(folder, 'trace.jsonl'));

let cleanupDone = false;

let cleaning: Promise<void> | undefined;

let finishing = false;

function report() {
  const totals = Object.fromEntries(
    ['PASS', 'RED', 'PREREQUISITE-RED', 'HARNESS_ERROR', 'BUDGET'].map((status) => [status, results.filter((result) => result.status === status).length]),
  );

  const value = {
    source,
    baseline: BASELINE,
    command,
    started: new Date(started).toISOString(),
    elapsedMs: Date.now() - started,
    budgetMs,
    gateHashes,
    stack: { project: stack.project, ports: stack.ports, minioPort: 5997, serverPids: stack.serverPids },
    cleanupDone,
    dataAbsent: !fs.existsSync(DATA),
    totals,
    results,
  };

  fs.writeFileSync(path.join(folder, 'results.json'), JSON.stringify(value, null, 2) + '\n');
  const escape = (s: string) => redact(s).replaceAll('|', '\\|').replaceAll('\n', ' ').slice(0, 2200);

  const lines = [
    '# OCR gate run',
    '',
    `Source: \`${source}\`. Baseline: \`${BASELINE}\`.`,
    '',
    `Reproduce: \`${command}\`.`,
    '',
    `Started: ${value.started}. Elapsed: ${value.elapsedMs} ms. Budget: ${budgetMs} ms.`,
    '',
    `Results: ${JSON.stringify(totals)}. Cleanup complete: ${cleanupDone}.`,
    '',
    `Receipt: \`artifacts/${stamp}/results.json\`. Sources, HTTP/MCP traces, fixture manifest and server log are in that folder.`,
    '',
    '| Item | Selected | Finished | Result |',
    '|---|---:|---:|---|',
  ];

  for (const id of ids) {
    const count = selected.filter((c) => c.id === id).length;
    const rows = results.filter((c) => c.id === id);
    lines.push(
      `| ${id} | ${count} | ${rows.length} | ${!count ? 'NOT RUN' : rows.length < count ? 'INCOMPLETE' : [...new Set(rows.map((row) => row.status))].join(', ')} |`,
    );
  }

  lines.push('', '| Item | Scenario | Result | Evidence and first failure |', '|---|---|---|---|');

  for (const result of results)
    lines.push(`| ${result.id} | ${escape(result.name)} | ${result.status} | ${escape([result.error ?? '', ...result.evidence].join('; '))} |`);
  fs.writeFileSync(path.join(root, 'report.md'), lines.join('\n') + '\n');
}

async function cleanup() {
  if (cleaning) return cleaning;
  cleaning = (async () => {
    for (const [name, close] of [
      ['command', stopCommand],
      ...[...regressionCleanup].reverse().map((close, i) => [`regression-${i}`, close] as const),
      ['clients', () => api.close()],
      ['stack', () => stack.close()],
    ] as const) {
      try {
        await close();
      } catch (error) {
        results.push({ id: 'CLEANUP', name, status: 'HARNESS_ERROR', elapsedMs: 0, evidence: [], error: redact(String(error)) });
      }
    }

    cleanupDone = !results.some((result) => result.id === 'CLEANUP');

    if (cleanupDone) fs.rmSync(path.join(folder, 'fixtures'), { recursive: true, force: true });
  })();

  return cleaning;
}

async function interrupt(reason: string) {
  if (finishing) return;
  finishing = true;

  for (const test of selected.slice(cursor)) results.push({ id: test.id, name: test.name, status: 'BUDGET', elapsedMs: 0, evidence: [], error: reason });

  if (!selected.length)
    results.push({ id: 'SETUP', name: 'setup interrupted', status: 'BUDGET', elapsedMs: Date.now() - started, evidence: [], error: reason });
  await cleanup();
  report();
  process.exit(1);
}

const timer = setTimeout(() => {
  void interrupt('invocation budget exhausted');
}, budgetMs);

for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.once(signal, () => {
    void interrupt(`interrupted by ${signal}`);
  });

try {
  if (regressions) selected = regressionCases(folder);
  else {
    const fixtures = path.join(folder, 'fixtures');
    fs.mkdirSync(fixtures);
    const generated = await generate(fixtures, Number(stack.assetEnv().OCR_MAX_PAGES));
    fs.copyFileSync(path.join(fixtures, 'manifest.json'), path.join(folder, 'fixtures.json'));

    for (const file of fs.readdirSync(fixtures).filter((name) => name.startsWith('calibration')))
      fs.copyFileSync(path.join(fixtures, file), path.join(folder, file));
    selected = contentCases(api, generated);
  }

  const wanted = ids.filter((id) => id.startsWith('R') === regressions);

  for (const id of wanted)
    assert.ok(
      selected.some((test) => test.id === id),
      `${id} has no executable case`,
    );

  if (only) {
    const filters = only.split(',');
    assert.ok(
      filters.every((filter) => wanted.includes(filter)),
      '--only must name items in the selected mode',
    );
    selected = selected.filter((test) => filters.includes(test.id));
  }

  assert.ok(selected.length, 'no selected cases');

  if (!regressions) {
    await stack.open();
    await api.setup();
  }

  for (cursor = 0; cursor < selected.length; cursor++) {
    if (finishing) break;
    active = selected[cursor];
    observations.length = 0;
    const begin = Date.now();
    console.log(`START ${active.id} ${active.name}`);
    let status: Status = 'PASS';
    let error: string | undefined;

    try {
      await active.run();
    } catch (caught) {
      status =
        caught instanceof Prerequisite ? 'PREREQUISITE-RED' : caught instanceof z.ZodError || caught instanceof assert.AssertionError ? 'RED' : 'HARNESS_ERROR';
      error = redact(String(caught));
    }

    if (finishing) break;
    results.push({ id: active.id, name: active.name, status, elapsedMs: Date.now() - begin, evidence: [...observations], ...(error ? { error } : {}) });
    console.log(`${status} ${active.id}: ${error?.split('\n')[0] ?? active.name}`);
    report();
    active = undefined;
  }
} catch (error) {
  results.push({
    id: 'SETUP',
    name: active?.name ?? 'fixtures and private stack',
    status: 'HARNESS_ERROR',
    elapsedMs: Date.now() - started,
    evidence: [...observations],
    error: redact(String(error)),
  });
} finally {
  clearTimeout(timer);
  await cleanup();
  report();
}

console.log(`Receipt: ${path.relative(ROOT, path.join(folder, 'results.json'))}`);

process.exitCode = results.length > 0 && results.every((result) => result.status === 'PASS') ? 0 : 1;
