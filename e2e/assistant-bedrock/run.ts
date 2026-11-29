import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { Stack, ROOT, DATA, BASELINE, redact } from './stack.ts';
import { Simulator } from './simulator.ts';
import { Gate, Prerequisite, type Case } from './gate.ts';
import { selfCheck } from './self-check.ts';
import { policy } from './policy.ts';
import { access } from './access.ts';
import { streams } from './streams.ts';
import { credentials } from './credentials.ts';
import { cancellation } from './cancellation.ts';
import { budgets } from './budgets.ts';
import { persistence } from './persistence.ts';
import { layer3 } from './layer3.ts';

const args = process.argv.slice(2);

const { values } = parseArgs({ args, options: { only: { type: 'string' } } });

const folder = path.join(import.meta.dirname, 'artifacts', `${Date.now()}-${process.pid}`);

fs.mkdirSync(folder, { recursive: true });

const stack = new Stack(folder);

const sim = new Simulator();

const gate = new Gate(stack, sim, folder);

policy(gate);

access(gate);

credentials(gate);

streams(gate);

cancellation(gate);

budgets(gate);

persistence(gate);

layer3(gate);

const wanted = values.only?.split(',');

assert.ok(!wanted || wanted.every((id) => gate.cases.some((c) => c.id === id || c.id.split('.')[0] === id)), 'unknown --only ID');

const selected = gate.cases.filter((c) => !wanted || wanted.some((id) => c.id === id || c.id.split('.')[0] === id));

assert.equal(new Set(gate.cases.map((c) => c.id)).size, gate.cases.length, 'duplicate case ID');

const inScope = [...fs.readFileSync(path.join(import.meta.dirname, 'FAILURE-LIST.md'), 'utf8').matchAll(/^\| ([PAUCLRS]\d{2}) \| (?!OUT OF SCOPE)/gm)].map(
  (m) => m[1],
);

assert.ok(
  inScope.every((id) => gate.cases.some((c) => c.id === id || c.id.startsWith(`${id}.`))),
  'in-scope design ID has no executable owner',
);

type Status = 'PASS' | 'RED' | 'PREREQUISITE-RED' | 'HARNESS_ERROR';

type Result = { id: string; name: string; status: Status; error?: string; elapsedMs: number; attempts: number };

const results: Result[] = [];

const started = Date.now();

let cleanupDone = false;

let simOpen = false;

let finishing = false;

let cleanupPromise: Promise<void> | undefined;

const git = (...argv: string[]) => execFileSync('git', argv, { cwd: ROOT, encoding: 'utf8' }).trim();

const archiveFile = path.join(ROOT, 'bedrock-gate-archive.json');

const archive = fs.existsSync(archiveFile) ? JSON.parse(fs.readFileSync(archiveFile, 'utf8')) : undefined;

const source = archive?.source ?? git('rev-parse', 'HEAD');

const main = archive?.main ?? git('rev-parse', 'main');

const productDiff = archive?.productDiff ?? git('diff', 'main', 'HEAD', '--name-only', '--', 'server', 'shared', 'db');

const hashes = Object.fromEntries(
  fs
    .readdirSync(import.meta.dirname)
    .filter((n) => /\.(ts|mjs|yaml|md|json)$/.test(n) && !/report/i.test(n) && n !== 'results.json')
    .map((n) => [
      n,
      createHash('sha256')
        .update(fs.readFileSync(path.join(import.meta.dirname, n)))
        .digest('hex'),
    ]),
);

for (const name of ['package.json', 'package-lock.json'])
  hashes[`../../${name}`] = createHash('sha256')
    .update(fs.readFileSync(path.join(ROOT, name)))
    .digest('hex');

const uptime: { at: string; value: string }[] = [];

function sample(at: string) {
  uptime.push({ at, value: execFileSync('uptime', [], { encoding: 'utf8' }).trim() });
}

function report() {
  const totals = Object.fromEntries(['PASS', 'RED', 'PREREQUISITE-RED', 'HARNESS_ERROR'].map((s) => [s, results.filter((r) => r.status === s).length]));
  fs.writeFileSync(
    path.join(folder, 'results.json'),
    JSON.stringify(
      {
        source,
        main,
        baseline: BASELINE,
        productDiff,
        node: process.version,
        command: `npm run gate:assistant-bedrock${args.length ? ` -- ${args.join(' ')}` : ''}`,
        started: new Date(started).toISOString(),
        elapsedMs: Date.now() - started,
        hashes,
        selected: selected.map((c) => c.id),
        totals,
        results,
        uptime,
        loadavg: os.loadavg(),
        project: stack.project,
        serverPids: stack.pids,
        cleanupDone,
        dataAbsent: !fs.existsSync(DATA),
        simulatorErrors: sim.errors,
      },
      null,
      2,
    ) + '\n',
  );
}

function classify(error: unknown): Status {
  if (error instanceof Prerequisite) return 'PREREQUISITE-RED';

  if (error instanceof assert.AssertionError || (error instanceof Error && ['ZodError', 'TimeoutError'].includes(error.name))) return 'RED';

  return 'HARNESS_ERROR';
}

function cleanup() {
  return (cleanupPromise ??= (async () => {
    await stack.stop();

    for (const sub of gate.subscriptions) sub.abort.abort();
    const closed = await Promise.allSettled([gate.db.end(), ...(simOpen ? [sim.close()] : [])]);
    await stack.close();

    for (const item of closed) if (item.status === 'rejected') throw item.reason;
    cleanupDone = true;
  })());
}

async function interrupt(reason: string) {
  if (finishing) return;
  finishing = true;
  sample(reason);

  for (const c of selected.filter((c) => !results.some((r) => r.id === c.id)))
    results.push({ id: c.id, name: c.name, status: 'HARNESS_ERROR', error: reason, elapsedMs: 0, attempts: 0 });

  try {
    await cleanup();
  } catch (error) {
    results.push({ id: 'CLEANUP', name: 'interrupted cleanup', status: 'HARNESS_ERROR', error: redact(String(error)), elapsedMs: 0, attempts: 1 });
  }

  report();
  process.exit(1);
}

const budget = setTimeout(() => {
  void interrupt('60-minute invocation budget');
}, 60 * 60_000);

budget.unref();

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    void interrupt(signal);
  });

async function run(c: Case) {
  if (finishing) return;
  const begin = Date.now();
  let attempts = 0;
  let failure: unknown;

  for (;;) {
    attempts++;

    try {
      if (!c.fresh) {
        await gate.need();
        await gate.ensureRules();
        await gate.select();
      }

      await c.run();
      assert.deepEqual(sim.errors, [], 'simulator rejected product request');
      failure = undefined;
      break;
    } catch (error) {
      failure = error;

      if (attempts === 1 && /timed?\s*out|Timeout/i.test(String(error))) {
        sample(`retry-${c.id}`);
        await gate.reset();
        continue;
      }

      break;
    }
  }

  if (finishing) return;
  const status = failure === undefined ? 'PASS' : classify(failure);
  results.push({
    id: c.id,
    name: c.name,
    status,
    ...(failure === undefined ? {} : { error: redact(String(failure)) }),
    elapsedMs: Date.now() - begin,
    attempts,
  });
  gate.save(`${c.id}-provider.json`, { requests: sim.requests, credentialRequests: sim.credentialCalls, fixtureErrors: sim.errors, egress: gate.egress() });
  console.log(`${status} ${c.id}${failure === undefined ? '' : `: ${String(failure).split('\n')[0]}`}`);
  report();
  await gate.reset();
}

try {
  sample('start');
  await stack.open();
  await sim.open();
  simOpen = true;
  await selfCheck(sim, folder);
  await gate.setup();

  for (const c of selected) await run(c);
} catch (error) {
  results.push({
    id: 'SETUP',
    name: 'private stack, real fixtures and protocol self-check',
    status: 'HARNESS_ERROR',
    error: redact(String(error)),
    elapsedMs: Date.now() - started,
    attempts: 1,
  });

  for (const c of selected.filter((c) => !results.some((r) => r.id === c.id)))
    results.push({ id: c.id, name: c.name, status: 'HARNESS_ERROR', error: 'setup did not complete', elapsedMs: 0, attempts: 0 });
} finally {
  finishing = true;
  clearTimeout(budget);

  try {
    await cleanup();
  } catch (error) {
    results.push({ id: 'CLEANUP', name: 'owned resource cleanup', status: 'HARNESS_ERROR', error: redact(String(error)), elapsedMs: 0, attempts: 1 });
  }

  sample('end');
  report();
}

console.log(`Receipt: ${path.relative(ROOT, path.join(folder, 'results.json'))}`);

process.exitCode = results.length > 0 && results.every((r) => r.status === 'PASS') ? 0 : 1;
