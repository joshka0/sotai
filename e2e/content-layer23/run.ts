import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import * as h from '../content-store/harness.ts';
import { ROOT, redact } from '../content-store/stack.ts';
import { stopCommand } from '../content-store/regressions.ts';
import { cases } from './cases.ts';
import * as r from './runtime.ts';
import './binary.ts';
import './text.ts';
import './regressions.ts';
import { finalChecks } from './no-disk.ts';

finalChecks();

h.protocol.mirror = false;

const args = process.argv.slice(2);

const {
  values: { only, match, regressions = false },
} = parseArgs({ args, options: { only: { type: 'string' }, match: { type: 'string' }, regressions: { type: 'boolean' } } });

if (only && !/^[NBTR][1-9]?(,[NBTR][1-9]?)*$/.test(only)) throw new Error('--only needs comma-separated items or groups');

const filters = only?.split(',');

if (filters?.some((filter) => (filter[0] === 'R') !== regressions))
  throw new Error('--regressions runs R items only; content and regression filters cannot mix');

const selected = cases.filter(
  (c) =>
    (c.id[0] === 'R') === regressions && (!filters || filters.some((filter) => c.id === filter || c.id[0] === filter)) && (!match || c.name.includes(match)),
);

assert.ok(selected.length, 'no selected cases');

const ids = [...fs.readFileSync(path.join(r.folder, 'FAILURE-LIST.md'), 'utf8').matchAll(/^\| ([NBTR]\d+) \|/gm)].map((m) => m[1]);

for (const id of ids)
  assert.ok(
    cases.some((c) => c.id === id),
    `failure-list item ${id} has no case`,
  );

const source = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();

const product = execFileSync('git', ['merge-base', 'HEAD', 'feat/content-store'], { encoding: 'utf8' }).trim();

const productDiffBytes = execFileSync('git', ['diff', product, '--', 'server', 'db', 'shared'], { encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024 }).length;

const budgetMinutes = regressions ? 60 : 20;

const budgetMs = budgetMinutes * 60_000;

const stamp = `${Date.now()}-${process.pid}`;

const started = Date.now();

const quotedArgs = args.map((arg) => `'${arg.replaceAll("'", "'\"'\"'")}'`).join(' ');

const command = `npm run gate:content-layer23${args.length ? ` -- ${quotedArgs}` : ''}`;

const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

const sources = [
  ...fs
    .readdirSync(r.folder)
    .filter((name) => /\.(?:ts|mjs|json)$/.test(name))
    .map((name) => path.join(r.folder, name)),
  ...fs
    .readdirSync(path.join(ROOT, 'e2e/content-store'))
    .filter((name) => /\.(?:ts|mjs|json|yaml)$/.test(name))
    .map((name) => path.join(ROOT, 'e2e/content-store', name)),
];

const observerSources = Object.fromEntries(sources.map((file) => [path.relative(ROOT, file), fs.readFileSync(file, 'utf8')]));

fs.writeFileSync(path.join(r.artifacts, `source-${stamp}.json`), JSON.stringify(observerSources, null, 2) + '\n');

type Status = 'PASS' | 'RED' | 'PREREQUISITE-RED' | 'PARKED' | 'HARNESS_ERROR' | 'BUDGET';

type Result = { id: string; name: string; status: Status; elapsedMs: number; evidence: string[]; error?: string };

const results: Result[] = [];

let active: (typeof selected)[number] | undefined;

let cursor = 0;

let finishing = false;

function report() {
  const totals = Object.fromEntries(
    ['PASS', 'RED', 'PREREQUISITE-RED', 'PARKED', 'HARNESS_ERROR', 'BUDGET'].map((status) => [
      status,
      results.filter((result) => result.status === status).length,
    ]),
  );

  const data = {
    source,
    product,
    productDiffBytes,
    command,
    budgetMs,
    started: new Date(started).toISOString(),
    elapsedMs: Date.now() - started,
    contractHash: hash(fs.readFileSync(path.join(r.folder, 'FAILURE-LIST.md'))),
    sourceSnapshot: `source-${stamp}.json`,
    gateHashes: Object.fromEntries(sources.map((file) => [path.relative(ROOT, file), hash(fs.readFileSync(file))])),
    fixture: r.receipt(),
    totals,
    results,
  };

  fs.writeFileSync(path.join(r.artifacts, `results-${stamp}.json`), JSON.stringify(data, null, 2) + '\n');

  const lines = [
    '# Content layers 2 and 3 gate run',
    '',
    `Source: \`${source}\`. Product checkpoint: \`${product}\`. Product diff: ${productDiffBytes} bytes.`,
    '',
    `Reproduce: \`${command}\`.`,
    '',
    `Started: ${data.started}. Elapsed: ${data.elapsedMs} ms. Fixed budget: ${budgetMs} ms.`,
    '',
    `Results: ${JSON.stringify(totals)}.`,
    '',
    `Full receipt: \`artifacts/results-${stamp}.json\`. Observer source: \`artifacts/source-${stamp}.json\`.`,
    '',
    'PREREQUISITE-RED means an absent required table, row or version blocked later assertions. PARKED means a named contract or review is missing. Neither is PASS. Observer controls run before the target; no private credential is in the receipt.',
    '',
    '| Item | Selected | Finished | Result |',
    '|---|---:|---:|---|',
  ];

  for (const id of ids) {
    const count = selected.filter((c) => c.id === id).length;
    const done = results.filter((c) => c.id === id);
    lines.push(
      `| ${id} | ${count} | ${done.length} | ${!count ? 'NOT RUN' : done.length < count ? 'INCOMPLETE' : done.every((c) => c.status === 'PASS') ? 'PASS' : [...new Set(done.map((c) => c.status))].join(', ')} |`,
    );
  }

  lines.push('', '| Item | Scenario | Result | Evidence and first failure |', '|---|---|---|---|');
  const escape = (s: string) => redact(s).replaceAll('|', '\\|').replaceAll('\n', ' ').slice(0, 3500);

  for (const result of results)
    lines.push(`| ${result.id} | ${escape(result.name)} | ${result.status} | ${escape([result.error ?? '', ...result.evidence].join('; '))} |`);
  fs.writeFileSync(path.join(r.folder, 'report.md'), lines.join('\n') + '\n');
}

async function finish(reason?: string) {
  if (finishing) return;
  finishing = true;

  if (reason) {
    if (active) results.push({ id: active.id, name: active.name, status: 'BUDGET', elapsedMs: Date.now() - started, evidence: [...h.evidence], error: reason });

    for (const c of selected.slice(cursor + 1)) results.push({ ...c, status: 'BUDGET', elapsedMs: 0, evidence: [], error: reason });
  }

  for (const cleanup of [stopCommand, h.closeClients, () => h.stack.close(), ...[...h.cleanupCallbacks].reverse()]) {
    try {
      await cleanup();
    } catch (e) {
      results.push({ id: 'SETUP', name: 'cleanup', status: 'HARNESS_ERROR', elapsedMs: 0, evidence: [], error: redact(String(e)) });
    }
  }

  report();
}

const budget = setTimeout(() => {
  void finish(`${budgetMinutes}-minute invocation budget exhausted`).finally(() => process.exit(1));
}, budgetMs);

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    void finish(`interrupted by ${signal}`).finally(() => process.exit(130));
  });

try {
  await r.open();

  if (regressions) {
    process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ''} --import=${path.join(r.folder, 'forward-assets.mjs')}`.trim();
    process.env.LAYER23_FORWARD_RECEIPT = path.join(r.artifacts, `forwarded-${process.pid}.jsonl`);
  }

  if (!regressions) await h.setup();

  for (cursor = 0; cursor < selected.length; cursor++) {
    active = selected[cursor];
    h.evidence.length = 0;
    const begin = Date.now();

    if (!regressions) {
      const wanted = active.id === 'B8' ? 'local' : 's3';

      if (r.backend !== wanted) await r.switchBackend(wanted);

      if (!h.stack.alive) await h.stack.start();
    }

    console.log(`START ${active.id} ${active.name}`);
    let result: Result;

    try {
      await active.run();
      result = { ...active, status: 'PASS', elapsedMs: Date.now() - begin, evidence: [...h.evidence] };
    } catch (e) {
      const status: Status =
        e instanceof h.Parked
          ? 'PARKED'
          : e instanceof h.Prerequisite
            ? 'PREREQUISITE-RED'
            : e instanceof Error && e.name === 'AssertionError'
              ? 'RED'
              : 'HARNESS_ERROR';

      result = { id: active.id, name: active.name, status, elapsedMs: Date.now() - begin, evidence: [...h.evidence], error: redact(String(e)) };
    } finally {
      h.c.closeAll();
    }

    if (finishing) break;
    results.push(result);
    console.log(`${result.status} ${result.id}: ${result.error?.split('\n')[0] ?? result.name}`);
    report();
    active = undefined;
  }
} catch (e) {
  for (const c of selected.slice(cursor)) results.push({ ...c, status: 'HARNESS_ERROR', elapsedMs: 0, evidence: [], error: `setup: ${redact(String(e))}` });
} finally {
  clearTimeout(budget);
  await finish();
}

process.exitCode = results.every((result) => result.status === 'PASS') ? 0 : 1;
