import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { FakeAgent } from './fake.ts';
import { Stack, ROOT, DATA, HarnessError, redact } from './stack.ts';
import { World } from './world.ts';
import { cases } from './cases.ts';
import { controls } from './controls.ts';

const { values } = parseArgs({ options: { only: { type: 'string' } } });

const folder = path.join(import.meta.dirname, 'artifacts', `${Date.now()}-${process.pid}`);

fs.mkdirSync(folder, { recursive: true });

const fake = new FakeAgent();

const source = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();

const started = Date.now();

const hashes = Object.fromEntries(
  fs
    .readdirSync(import.meta.dirname)
    .filter((n) => /\.(ts|mjs|json|yaml|md)$/.test(n) && !['results.json', 'REPORT.md'].includes(n))
    .map((n) => [
      n,
      createHash('sha256')
        .update(fs.readFileSync(path.join(import.meta.dirname, n)))
        .digest('hex'),
    ]),
);

hashes['../assistant-bedrock/isolate.mjs'] = createHash('sha256')
  .update(fs.readFileSync(path.join(import.meta.dirname, '../assistant-bedrock/isolate.mjs')))
  .digest('hex');

hashes['../../package-lock.json'] = createHash('sha256')
  .update(fs.readFileSync(path.join(ROOT, 'package-lock.json')))
  .digest('hex');

type Result = { id: string; name: string; status: 'PASS' | 'RED' | 'HARNESS_ERROR'; elapsedMs: number; error?: string; evidence?: unknown };

const results: Result[] = [];

let stack: Stack | undefined;

let world: World | undefined;

let cleaned = false;

let dbOpen = false;

let fakeOpen = false;

let selected: ReturnType<typeof cases> = [];

const command = `TASK_GATE_PORT_OFFSET=${process.env.TASK_GATE_PORT_OFFSET ?? '17000'} node ./node_modules/tsx/dist/cli.mjs e2e/task-reminders/run.ts${values.only ? ` --only=${values.only}` : ''}`;

const totals = () => Object.fromEntries(['PASS', 'RED', 'HARNESS_ERROR'].map((s) => [s, results.filter((r) => r.status === s).length]));

function report() {
  const receipt = {
    source,
    command,
    node: process.version,
    started: new Date(started).toISOString(),
    elapsedMs: Date.now() - started,
    hashes,
    project: stack?.project,
    serverPids: stack?.pids,
    cleanupDone: cleaned,
    dataAbsent: !fs.existsSync(DATA),
    totals: totals(),
    acceptanceTotals: Object.fromEntries(
      ['PASS', 'RED', 'HARNESS_ERROR'].map((s) => [s, results.filter((r) => !r.id.startsWith('FIXTURE.') && r.status === s).length]),
    ),
    results,
  };

  fs.writeFileSync(path.join(folder, 'results.json'), JSON.stringify(receipt, null, 2) + '\n');

  const lines = [
    '# Task reminder acceptance run',
    '',
    `Source: \`${source}\`.`,
    `Command: \`${command}\`.`,
    `Receipt: \`${path.relative(ROOT, folder)}/results.json\`.`,
    `Counts: \`${JSON.stringify(receipt.totals)}\`. Acceptance only: \`${JSON.stringify(receipt.acceptanceTotals)}\`.`,
    `Cleanup: ${cleaned}. Root data absent: ${receipt.dataAbsent}.`,
    '',
    'RED means an observed product assertion or missing product prerequisite. HARNESS_ERROR means setup, transport, fixture, IPC or cleanup failed.',
    'A missing table stops a scenario before its behavior runs. Such REDs establish the missing migration only; they do not establish independent behavioral failure.',
    '',
    '| Check | Result | Failure or evidence |',
    '| --- | --- | --- |',
  ];

  for (const r of results) lines.push(`| ${r.id} | ${r.status} | ${(r.error ?? r.name).replaceAll('|', '\\|').replaceAll('\n', ' ').slice(0, 2000)} |`);
  fs.writeFileSync(path.join(folder, 'REPORT.md'), lines.join('\n') + '\n');
}

let cleanupPromise: Promise<void> | undefined;

async function cleanup() {
  return (cleanupPromise ??= (async () => {
    for (const operation of [
      async () => {
        if (dbOpen) await world?.db.end();
      },
      async () => {
        if (stack) await stack.close();
      },
      async () => {
        if (fakeOpen) await fake.close();
      },
    ]) {
      try {
        await operation();
      } catch (error) {
        results.push({ id: 'CLEANUP', name: 'owned resources', status: 'HARNESS_ERROR', elapsedMs: 0, error: redact(String(error)) });
      }
    }

    cleaned = !results.some((r) => r.id === 'CLEANUP');
  })());
}

async function interrupted(reason: string) {
  results.push({ id: 'INTERRUPTED', name: reason, status: 'HARNESS_ERROR', elapsedMs: Date.now() - started });
  await cleanup();
  report();
  process.exit(1);
}

const budget = setTimeout(() => {
  void interrupted('45 minute budget');
}, 45 * 60000);

budget.unref();

for (const signal of ['SIGINT', 'SIGTERM'] satisfies NodeJS.Signals[])
  process.once(signal, () => {
    void interrupted(signal);
  });

try {
  await fake.open();
  fakeOpen = true;
  stack = new Stack(folder, fake.url);
  world = new World(stack, fake, folder);
  const all = cases(world);
  const filter = values.only?.split(',');
  assert.equal(new Set(all.map((c) => c.id)).size, all.length, 'unique check ids');
  const rows = [...fs.readFileSync(path.join(ROOT, 'docs/design/task-reminders-FAILURE-LIST.md'), 'utf8').matchAll(/^\| ([EOWC]\d{2}) \|/gm)].map((m) => m[1]);

  for (const row of rows)
    assert.ok(
      all.some((c) => c.id.startsWith(`${row}.`)),
      `failure row ${row} has a check`,
    );
  assert.ok(!filter || filter.every((id) => all.some((c) => c.id === id || c.id.startsWith(`${id}.`))), 'unknown --only check');
  selected = all.filter((c) => !filter || filter.some((id) => c.id === id || c.id.startsWith(`${id}.`)));
  await stack.open();
  const fixture = await controls(stack, fake);

  for (const control of fixture) results.push({ ...control, elapsedMs: 0 });
  world.save('fixture-controls.json', fixture);
  dbOpen = true;
  await world.setup();
  results.push({ id: 'FIXTURE.http', name: 'real API signup, read allow/deny, index and malformed due fixtures', status: 'PASS', elapsedMs: 0 });

  for (const test of selected) {
    console.log(`START ${test.id}`);
    const begin = Date.now();
    let status: Result['status'] = 'PASS';
    let error: string | undefined;

    try {
      await test.run();
      assert.deepEqual(fake.errors, [], 'fake protocol errors');
    } catch (caught) {
      status = caught instanceof assert.AssertionError || caught instanceof z.ZodError ? 'RED' : 'HARNESS_ERROR';
      error = redact(String(caught));

      if (caught instanceof HarnessError) status = 'HARNESS_ERROR';
    }

    world.save(`${test.id}-service.json`, fake.receipt());
    results.push({ id: test.id, name: test.name, status, elapsedMs: Date.now() - begin, error });
    console.log(`${status} ${test.id}: ${error?.split('\n')[0] ?? test.name}`);
    report();
    await world.reset();
  }
} catch (error) {
  results.push({
    id: 'SETUP',
    name: 'fixture or runner',
    status: 'HARNESS_ERROR',
    elapsedMs: Date.now() - started,
    error: redact(error instanceof Error ? `${error.message}\n${error.stack}` : String(error)),
  });

  for (const test of selected.filter((c) => !results.some((r) => r.id === c.id)))
    results.push({ id: test.id, name: test.name, status: 'HARNESS_ERROR', elapsedMs: 0, error: 'Fixture or runner did not complete' });
} finally {
  clearTimeout(budget);
  await cleanup();
  report();
}

console.log(`Counts: ${JSON.stringify(totals())}`);

console.log(`Receipt: ${path.relative(ROOT, folder)}/results.json`);

process.exitCode = results.every((r) => r.status === 'PASS') ? 0 : 1;
