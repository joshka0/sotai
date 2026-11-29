import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { Stack, ROOT, DATA, redact } from './stack.ts';
import { Database } from './database.ts';
import { API, ok } from './http.ts';
import { Observations } from './observations.ts';
import { removalCases, safetyCases } from './cases.ts';
import { fenceCases } from './fence.ts';
import { ModelStub } from './model-stub.ts';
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

const budgetMs = (regressions ? 60 : 15) * 60000;

const source = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();

const files = fs.readdirSync(root).filter((name) => /\.(ts|mjs|json|yaml|md)$/.test(name) && !/report/i.test(name));

const sources = Object.fromEntries(files.map((name) => [name, fs.readFileSync(path.join(root, name), 'utf8')]));

fs.writeFileSync(path.join(folder, 'sources.json'), JSON.stringify(sources, null, 2));

const ids = [...fs.readFileSync(path.join(root, 'FAILURE-LIST.md'), 'utf8').matchAll(/^\| ([UARW]\d+) \|/gm)].map((m) => m[1]);

const wanted = ids.filter((id) => id !== 'W5' && id.startsWith('R') === regressions);

const filter = only?.split(',');

assert.ok(!filter || filter.every((id) => wanted.includes(id)), '--only must name items in this mode');

type Status = 'PASS' | 'RED' | 'PREREQUISITE-RED' | 'HARNESS_ERROR' | 'BUDGET';

type Result = { id: string; name: string; status: Status; elapsedMs: number; evidence: string[]; error?: string };

const results: Result[] = [];

const selected: Case[] = [];

let finishing = false;

let cleanupDone = false;

let ownBuild = false;

let cursor = 0;

let stack: Stack | undefined;

let db: Database | undefined;

let observer: Observations | undefined;

let model: ModelStub | undefined;

let peerClose: (() => void) | undefined;

function report() {
  const totals = Object.fromEntries(
    ['PASS', 'RED', 'PREREQUISITE-RED', 'HARNESS_ERROR', 'BUDGET'].map((status) => [status, results.filter((row) => row.status === status).length]),
  );

  const value = {
    source,
    baseline: BASELINE,
    command: `npm run gate:user-removal${args.length ? ` -- ${args.join(' ')}` : ''}`,
    started: new Date(started).toISOString(),
    elapsedMs: Date.now() - started,
    budgetMs,
    hashes: Object.fromEntries(Object.entries(sources).map(([name, value]) => [name, sha(value)])),
    project: stack?.project,
    serverPids: stack?.serverPids,
    ports: stack?.ports,
    cleanupDone,
    dataAbsent: !fs.existsSync(DATA),
    totals,
    results,
  };

  fs.writeFileSync(path.join(folder, 'results.json'), JSON.stringify(value, null, 2) + '\n');
  const escape = (text: string) => redact(text).replaceAll('|', '\\|').replaceAll('\n', ' ').slice(0, 1500);

  const lines = [
    '# User removal gate run',
    '',
    `Source: \`${source}\`. Baseline: \`${BASELINE}\`.`,
    `Command: \`${value.command}\`.`,
    `Started: ${value.started}. Elapsed: ${value.elapsedMs} ms. Budget: ${budgetMs} ms.`,
    `Results: ${JSON.stringify(totals)}. Cleanup complete: ${cleanupDone}.`,
    `Receipt: \`artifacts/${stamp}/results.json\`.`,
    '',
    '| Item | Selected | Finished | Result |',
    '|---|---:|---:|---|',
  ];

  for (const id of ids) {
    const tests = selected.filter((c) => c.id === id);
    const rows = results.filter((r) => r.id === id);
    lines.push(
      `| ${id} | ${tests.length} | ${rows.length} | ${!tests.length ? 'NOT RUN' : rows.length < tests.length ? 'INCOMPLETE' : [...new Set(rows.map((r) => r.status))].join(', ')} |`,
    );
  }

  lines.push('', '| Item | Scenario | Result | Evidence and failure |', '|---|---|---|---|');

  for (const row of results) lines.push(`| ${row.id} | ${escape(row.name)} | ${row.status} | ${escape([row.error ?? '', ...row.evidence].join('; '))} |`);
  fs.writeFileSync(path.join(root, regressions ? 'regression-report.md' : 'report.md'), lines.join('\n') + '\n');
}

async function cleanup() {
  for (const close of [
    stopCommand,
    ...[...cleanups].reverse(),
    async () => peerClose?.(),
    async () => observer?.close(),
    async () => db?.close(),
    async () => stack?.close(),
    async () => model?.close(),
  ])
    try {
      await close();
    } catch (error) {
      results.push({ id: 'CLEANUP', name: 'owned resource cleanup', status: 'HARNESS_ERROR', elapsedMs: 0, evidence: [], error: redact(String(error)) });
    }

  if (!results.some((r) => r.id === 'CLEANUP')) {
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

const timer = setTimeout(() => void interrupt('invocation budget exhausted'), budgetMs);

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void interrupt(`interrupted by ${signal}`));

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
  assert.ok(!fs.existsSync(path.join(ROOT, '.env')), '.env exists; refuse secrets');

  if (regressions) {
    assert.ok(!fs.existsSync(path.join(ROOT, 'web/dist')), 'web/dist exists; refuse unowned regression build');
    ownBuild = true;
    selected.push(...regressionCases(folder).filter(accepts));
    await run(selected);
  } else {
    assert.ok(!fs.existsSync(path.join(ROOT, 'web/dist')), 'web/dist exists; refuse unowned build');
    ownBuild = true;
    assert.equal(await command(folder, 'build', 'npm', ['run', 'build'], { SENTRY_AUTH_TOKEN: '', POSTHOG_API_KEY: '' }), 0, 'app build failed');
    stack = new Stack(path.join(folder, 'server.txt'));
    await stack.open();
    db = new Database(stack.databaseUrl(), folder);
    await db.open();
    await db.inventory();
    const api = new API(stack, folder);
    const admin = await api.bootstrap();
    model = new ModelStub();
    await model.open();

    if (!filter || filter.some((id) => !id.startsWith('W'))) {
      observer = new Observations(api, admin, await api.pat(admin));
      await observer.open();

      for (const mode of ['admin', 'scim'] as const) {
        const group = await removalCases(api, db, admin, mode, observer);
        peerClose = group.close;
        selected.push(...group.cases.filter(accepts));
        await run(group.cases);
        peerClose();
        peerClose = undefined;
      }
    }

    ok(await api.http('/api/admin/assistant/runtime', 'PUT', { runtime: 'cursor' }, { cookie: admin.cookie }), 'select fixture Cursor runtime');
    const writes = fenceCases(api, db, admin, model).filter(accepts);
    selected.push(...writes);
    await run(writes);

    if (!filter || filter.some((id) => !id.startsWith('W'))) {
      const tests = safetyCases(api, db, admin).filter(accepts);
      selected.push(...tests);
      await run(tests);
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
    name: 'fixtures, build and private services',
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

process.exitCode = results.length > 0 && results.every((row) => row.status === 'PASS') ? 0 : 1;
