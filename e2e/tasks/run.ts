// Runner of the tasks gate (ADR 0018, layer 1). One private stack, at least one
// case per item of FAILURES.md (T01-T22), a JSON and Markdown report under out/.
//
//   npm run gate:tasks                    all items
//   npm run gate:tasks -- --only=T07,T17  chosen items

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { Stack, ROOT, redact } from './stack.ts';
import { World } from './client.ts';
import { UI } from './ui.ts';
import { type Case } from './evidence.ts';
import { boardLayoutCases } from './cases-board.ts';
import { boardMoveCases } from './cases-board-moves.ts';
import { boardBaseFileCases } from './cases-board-base.ts';
import { personCases } from './cases-person.ts';
import { assignmentCases } from './cases-assignments.ts';
import { removalCases } from './cases-removal.ts';
import { taskCommandCases } from './cases-task-command.ts';
import { reviewBoardCases } from './cases-review-board.ts';
import { reviewTaskCases } from './cases-review-task.ts';
import { panelCases } from './cases-panel.ts';
import { taskBoardTemplateCases } from './cases-tb-template.ts';
import { taskBoardEntryCases } from './cases-tb-entry.ts';
import { addTaskCases } from './cases-tb-addtask.ts';
import { taskBoardMiscCases } from './cases-tb-misc.ts';
import { slashFromReadingCases } from './cases-tb-slash.ts';
import { pasteFrontMatterCases } from './cases-tb-paste.ts';

const args = process.argv.slice(2);

const { values: { only } } = parseArgs({ args, options: { only: { type: 'string' } } });

const root = import.meta.dirname;

const stamp = `${Date.now()}-${process.pid}`;

const out = path.join(root, 'out');

const folder = path.join(out, stamp);

fs.mkdirSync(folder, { recursive: true });

const started = Date.now();

const budgetMs = 60 * 60_000;

const caseTimeoutMs = 6 * 60_000;

const command = `npm run gate:tasks${only ? ` -- --only=${only}` : ''}`;

const source = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();

const ids = [...fs.readFileSync(path.join(root, 'FAILURES.md'), 'utf8').matchAll(/^- (TB?\d+) /gm)].map((m) => m[1]);

const filter = only?.split(',');

assert.ok(!filter || filter.every((id) => ids.includes(id)), `--only must name items of FAILURES.md (${ids[0]}-${ids.at(-1)})`);

type Status = 'PASS' | 'RED' | 'HARNESS_ERROR' | 'BUDGET';

type Result = { id: string; name: string; status: Status; elapsedMs: number; error?: string };

const results: Result[] = [];

let stack: Stack | undefined;

let world: World | undefined;

let ui: UI | undefined;

let ownBuild = false;

let finishing = false;

let cleanupDone = false;

let selected: Case[] = [];

function report() {
  const totals = Object.fromEntries((['PASS', 'RED', 'HARNESS_ERROR', 'BUDGET'] as Status[]).map((s) => [s, results.filter((r) => r.status === s).length]));
  const value = { source, command, started: new Date(started).toISOString(), elapsedMs: Date.now() - started, project: stack?.project, serverPids: stack?.serverPids, ports: stack ? { server: stack.base } : undefined, serverStartMs: stack?.startMs, screenshots: ui?.shots, cleanupDone, totals, results };
  fs.writeFileSync(path.join(folder, 'results.json'), JSON.stringify(value, null, 2) + '\n');
  const cell = (text: string) => redact(text).replaceAll('|', '\\|').replaceAll('\n', ' ').slice(0, 1500);
  const lines = ['# Tasks gate run', '', `Source: \`${source}\`.`, `Reproduce: \`${command}\``, `Receipt: \`e2e/tasks/out/${stamp}/results.json\`. Server log: \`server.txt\` in the same folder.`, `Started: ${value.started}. Elapsed: ${value.elapsedMs} ms.`, `Totals: ${JSON.stringify(totals)}. Cleanup complete: ${cleanupDone}.`, '', '| Item | Result | Test | Failure |', '|---|---|---|---|'];

  for (const id of ids) {
    const tests = selected.filter((c) => c.id === id);

    if (!tests.length) { lines.push(`| ${id} | ${filter ? 'NOT SELECTED' : 'NO CASE'} |  |  |`); continue; }

    for (const test of tests) {
      const row = results.find((r) => r.name === test.name);
      lines.push(`| ${id} | ${row?.status ?? 'NOT RUN'} | ${test.name} | ${cell(row?.error ?? '')} |`);
    }
  }

  fs.writeFileSync(path.join(folder, 'report.md'), lines.join('\n') + '\n');
  fs.copyFileSync(path.join(folder, 'report.md'), path.join(out, 'report.md'));
}

async function cleanup() {
  for (const close of [async () => ui?.close(), async () => world?.close(), async () => stack?.close()]) {
    try { await close(); } catch (error) { results.push({ id: 'CLEANUP', name: 'owned resource cleanup', status: 'HARNESS_ERROR', elapsedMs: 0, error: redact(String(error)) }); }
  }

  if (ownBuild) fs.rmSync(path.join(ROOT, 'web/dist'), { recursive: true, force: true });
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

const timer = setTimeout(() => void interrupt('invocation budget exhausted'), budgetMs);

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void interrupt(`interrupted by ${signal}`));

function classify(caught: unknown): Status {
  return caught instanceof assert.AssertionError || (caught instanceof Error && caught.name === 'TimeoutError') ? 'RED' : 'HARNESS_ERROR';
}

async function withTimeout<T>(work: Promise<T>, label: string): Promise<T> {
  let handle: NodeJS.Timeout | undefined;

  try { return await Promise.race([work, new Promise<never>((_, reject) => { handle = setTimeout(() => reject(new Error(`${label} timed out after ${caseTimeoutMs} ms`)), caseTimeoutMs); })]); }
  finally { clearTimeout(handle); }
}

try {
  stack = new Stack(path.join(folder, 'server.txt'));
  world = new World(stack);
  ui = new UI(stack, folder);
  world.ui = ui;
  const all = [...boardLayoutCases(world), ...boardMoveCases(world), ...boardBaseFileCases(world), ...personCases(world), ...assignmentCases(world), ...removalCases(world), ...taskCommandCases(world), ...reviewBoardCases(world), ...reviewTaskCases(world), ...panelCases(world), ...taskBoardTemplateCases(world), ...taskBoardEntryCases(world), ...addTaskCases(world), ...taskBoardMiscCases(world), ...slashFromReadingCases(world), ...pasteFrontMatterCases(world)];

  for (const id of ids) assert.ok(all.some((c) => c.id === id), `${id} has no executable case`);
  selected = all.filter((c) => !filter || filter.includes(c.id)).sort((a, b) => a.id.localeCompare(b.id) || all.indexOf(a) - all.indexOf(b));

  if (selected.some((c) => c.browser)) {
    assert.ok(!fs.existsSync(path.join(ROOT, 'web/dist')), 'web/dist exists; the gate refuses an unowned build');
    ownBuild = true;
    console.log('BUILD web (once, for the browser items)');
    execFileSync('npm', ['run', 'build'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, SENTRY_AUTH_TOKEN: '', POSTHOG_API_KEY: '' }, timeout: 600_000 });
  }

  await stack.open();
  await world.bootstrap();

  if (selected.some((c) => c.browser)) await ui.open();

  for (const test of selected) {
    if (finishing) break;
    const begin = Date.now();
    console.log(`START ${test.id} ${test.name}`);
    let status: Status = 'PASS';
    let error: string | undefined;

    try { await withTimeout(test.run(), test.id); } catch (caught) { status = classify(caught); error = redact(caught instanceof Error ? `${caught.name}: ${caught.message}` : String(caught)); }

    if (status !== 'PASS') await ui.failureShots(test.id);
    await ui.reset();

    if (finishing) break;
    results.push({ id: test.id, name: test.name, status, elapsedMs: Date.now() - begin, ...(error ? { error } : {}) });
    console.log(`${status} ${test.id}${error ? `: ${error.split('\n')[0].slice(0, 400)}` : ''}`);
    report();
  }
} catch (error) {
  results.push({ id: 'SETUP', name: 'build, stack and fixtures', status: 'HARNESS_ERROR', elapsedMs: Date.now() - started, error: redact(error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error)) });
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
