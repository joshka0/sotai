// Runner of the page-index gate (ADR 0025). One private stack, at least one case per item of FAILURES.md
// (P01-P35 are its items 1-35), a JSON and Markdown report under out/.
//
//   npm run gate:page-index                    all items
//   npm run gate:page-index -- --only=P09,P10  chosen items
//
// Results: PASS; RED (the product fails an assertion: `kind` is `product`, `not-implemented` for a
// column, table or field that ADR 0025 adds, or `checkpoint` when the interleaving the item needs
// was not reached); HARNESS_ERROR (the gate itself broke); BUDGET.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { Stack, ROOT, SERVER_ROOT, redact } from './stack.ts';
import { World } from './client.ts';
import { type Case, CheckpointError, NotImplemented, NotExpressed } from './evidence.ts';
import { concurrentCases } from './cases-concurrent.ts';
import { poolCases } from './cases-pool.ts';
import { deadlockCases } from './cases-deadlock.ts';
import { linkCases } from './cases-links.ts';
import { linkWriterCases } from './cases-link-writers.ts';
import { deadlineCases } from './cases-deadline.ts';
import { crashCases } from './cases-crash.ts';
import { sweeperCases } from './cases-sweeper.ts';
import { kindCases } from './cases-kinds.ts';
import { versionCases } from './cases-versions.ts';
import { migrationCases } from './cases-migration.ts';

const { values: { only } } = parseArgs({ args: process.argv.slice(2), options: { only: { type: 'string' } } });

const root = import.meta.dirname;

const stamp = `${Date.now()}-${process.pid}`;

const out = path.join(root, 'out');

const folder = path.join(out, stamp);

fs.mkdirSync(folder, { recursive: true });

const started = Date.now();

const budgetMs = 4 * 60 * 60_000;

const caseTimeoutMs = 20 * 60_000;

const command = `${process.env.PAGE_INDEX_SERVER_ROOT ? 'PAGE_INDEX_SERVER_ROOT=<checkout> ' : ''}npm run gate:page-index${only ? ` -- --only=${only}` : ''}`;

const sourceOf = (dir: string) => { try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return 'unknown'; } };

const source = process.env.PAGE_INDEX_SERVER_SOURCE ?? sourceOf(SERVER_ROOT);

const failures = fs.readFileSync(path.join(root, 'FAILURES.md'), 'utf8');

const ids = [...failures.matchAll(/^(\d+)\. /gm)].map((m) => `P${m[1].padStart(2, '0')}`);

const filter = only?.split(',');

assert.ok(ids.length === 35, `FAILURES.md must list 35 items (found ${ids.length})`);

assert.ok(!filter || filter.every((id) => ids.includes(id)), `--only must name items of FAILURES.md (${ids[0]}-${ids.at(-1)})`);

type Status = 'PASS' | 'RED' | 'HARNESS_ERROR' | 'BUDGET' | 'NOT_EXPRESSED';

type Kind = 'product' | 'not-implemented' | 'checkpoint';

type Result = { id: string; name: string; status: Status; kind?: Kind; elapsedMs: number; error?: string; evidence?: unknown[] };

const results: Result[] = [];

let stack: Stack | undefined;

let world: World | undefined;

let finishing = false;

let cleanupDone = false;

let selected: Case[] = [];

function report() {
  const totals: Record<string, number> = {};

  for (const r of results) { const key = r.status === 'RED' ? `RED(${r.kind})` : r.status; totals[key] = (totals[key] ?? 0) + 1; }

  const value = { source, serverRoot: SERVER_ROOT === ROOT ? '<repository>' : '<other checkout>', command, started: new Date(started).toISOString(), elapsedMs: Date.now() - started, project: stack?.project, replicaPids: stack?.replicas.map((r) => r.pids), serverStartMs: stack?.replicas.map((r) => r.startMs), cleanupDone, totals, results };
  fs.writeFileSync(path.join(folder, 'results.json'), JSON.stringify(value, null, 2) + '\n');
  const cell = (text: string) => redact(text).replaceAll('|', '\\|').replaceAll('\n', ' ').slice(0, 900);
  const lines = ['# Page index gate run', '', `Source: \`${source}\`.`, `Reproduce: \`${command}\``, `Receipt: \`e2e/page-index/out/${stamp}/results.json\`. Server logs: \`server-r0.txt\`, \`server-r1.txt\` in the same folder.`, `Started: ${value.started}. Elapsed: ${value.elapsedMs} ms.`, `Totals: ${JSON.stringify(totals)}. Cleanup complete: ${cleanupDone}.`, '', '| Item | Result | Kind | Case | Reason |', '|---|---|---|---|---|'];

  for (const id of ids) {
    const tests = selected.filter((c) => c.id === id);

    if (!tests.length) { lines.push(`| ${id} | ${filter ? 'NOT SELECTED' : 'NO CASE'} |  |  |  |`); continue; }

    for (const test of tests) {
      const row = results.find((r) => r.name === test.name);
      lines.push(`| ${id} | ${row?.status ?? 'NOT RUN'} | ${row?.kind ?? ''} | ${test.name} | ${cell(row?.error ?? '')} |`);
    }
  }

  fs.writeFileSync(path.join(folder, 'report.md'), lines.join('\n') + '\n');
  fs.copyFileSync(path.join(folder, 'report.md'), path.join(out, 'report.md'));
}

async function cleanup() {
  for (const close of [async () => world?.close(), async () => stack?.close()]) {
    try { await close(); } catch (error) { results.push({ id: 'CLEANUP', name: 'owned resource cleanup', status: 'HARNESS_ERROR', elapsedMs: 0, error: redact(String(error)) }); }
  }

  cleanupDone = !results.some((r) => r.id === 'CLEANUP');
}

async function interrupt(reason: string) {
  if (finishing) return;
  finishing = true;

  for (const c of selected) if (!results.some((r) => r.name === c.name)) results.push({ id: c.id, name: c.name, status: 'BUDGET', elapsedMs: 0, error: reason });
  await cleanup();
  report();
  console.log(`Report: ${path.relative(ROOT, path.join(folder, 'report.md'))}\nReproduce: ${command}`);
  process.exit(1);
}

// A request left running by a failed case may reject later: that is not a reason to lose the report.
process.on('unhandledRejection', (reason) => { console.log(`unhandled rejection ignored: ${String(reason).slice(0, 200)}`); });

const timer = setTimeout(() => void interrupt('invocation budget exhausted'), budgetMs);

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void interrupt(`interrupted by ${signal}`));

function classify(caught: unknown): { status: Status; kind?: Kind } {
  if (caught instanceof NotExpressed) return { status: 'NOT_EXPRESSED' };

  if (caught instanceof NotImplemented) return { status: 'RED', kind: 'not-implemented' };

  if (caught instanceof CheckpointError) return { status: 'RED', kind: 'checkpoint' };

  if (caught instanceof assert.AssertionError || (caught instanceof Error && caught.name === 'TimeoutError')) return { status: 'RED', kind: 'product' };

  return { status: 'HARNESS_ERROR' };
}

async function withTimeout<T>(work: Promise<T>, label: string): Promise<T> {
  let handle: NodeJS.Timeout | undefined;

  try { return await Promise.race([work, new Promise<never>((_, reject) => { handle = setTimeout(() => reject(new Error(`${label} timed out after ${caseTimeoutMs} ms`)), caseTimeoutMs); })]); }
  finally { clearTimeout(handle); }
}

try {
  stack = new Stack(folder);
  world = new World(stack);
  const all = [...concurrentCases(world), ...poolCases(world), ...deadlockCases(world), ...linkCases(world), ...linkWriterCases(world), ...deadlineCases(world), ...crashCases(world), ...sweeperCases(world), ...kindCases(world), ...versionCases(world), ...migrationCases(world)];

  if (!filter) for (const id of ids) assert.ok(all.some((c) => c.id === id), `${id} has no executable case`);
  selected = all.filter((c) => !filter || filter.includes(c.id)).sort((a, b) => a.id.localeCompare(b.id) || all.indexOf(a) - all.indexOf(b));
  await stack.open();
  await world.bootstrap();

  for (const test of selected) {
    if (finishing) break;
    const begin = Date.now();
    console.log(`START ${test.id} ${test.name}`);
    let verdict: { status: Status; kind?: Kind } = { status: 'PASS' };
    let error: string | undefined;
    world.notes = [];

    try { await withTimeout(test.run(), test.id); } catch (caught) { verdict = classify(caught); error = redact(caught instanceof Error ? `${caught.name}: ${caught.message}` : String(caught)); }

    const evidence = world.notes.splice(0);

    try { await world.reset(); } catch (caught) { evidence.push({ label: 'reset failed', value: String(caught) }); }

    if (finishing) break;
    results.push({ id: test.id, name: test.name, ...verdict, elapsedMs: Date.now() - begin, ...(error ? { error } : {}), evidence: evidence.map((e) => ({ ...e, value: JSON.parse(redact(JSON.stringify(e.value ?? null))) })) });
    console.log(`${verdict.status}${verdict.kind ? `(${verdict.kind})` : ''} ${test.id}${error ? `: ${error.split('\n')[0].slice(0, 400)}` : ''}`);
    report();
  }
} catch (error) {
  results.push({ id: 'SETUP', name: 'stack and fixtures', status: 'HARNESS_ERROR', elapsedMs: Date.now() - started, error: redact(error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error)) });
} finally {
  clearTimeout(timer);

  if (!finishing) { finishing = true; await cleanup(); report(); }
}

const failed = results.filter((r) => r.status !== 'PASS');

console.log(`\nResults: ${results.filter((r) => r.status === 'PASS').length} passed, ${failed.length} not passing${failed.length ? ` (${failed.map((r) => r.id).join(', ')})` : ''}`);

console.log(`Report: ${path.relative(ROOT, path.join(folder, 'report.md'))}`);

console.log(`Receipt: ${path.relative(ROOT, path.join(folder, 'results.json'))}`);

console.log(`Reproduce: ${command}`);

process.exitCode = results.length > 0 && failed.length === 0 ? 0 : 1;

// Hung requests and sockets of failed cases must not keep the process alive after the report.
process.exit(process.exitCode);
