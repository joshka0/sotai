// Acceptance gate for the native authorization evaluator.
//
// Feeds the same cases to server/authz/kernel.ts and to the proven Bend
// kernel (authz/Kernel.bend), and requires equal outputs, as
// authz/EVALUATOR-CONTRACT.md states. The cases are every Kernel call of the
// closed cases in authz/laws/*-cases.bend, plus seeded random command
// sequences from the seed state.
//
//   npm run gate:authz -- [--seed N] [--cases N] [--steps N] [--views N] [--jobs N] [--evaluator PATH]
//
// Writes e2e/authz/artifacts/report.md and, on a mismatch,
// e2e/authz/artifacts/mismatches.json. Exits 0 only when every case agrees.

import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { Worker } from 'node:worker_threads';
import { canonical } from './encoding.ts';
import { CLOSED_CASES, extractClosedCases, formatClosedCases, readClosedCases } from './closed-cases.ts';
import { agrees, DEFAULT_EVALUATOR, evaluate, GateSetupError, loadEvaluator, shrink, type Evaluator, type Shrunk } from './differential.ts';
import { ARTIFACTS, bendVersion, FUNCTIONS, loadOracle, ROOT, type FunctionName, type Oracle } from './oracle.ts';
import { matrixCases } from './matrix-cases.ts';
import { firstPerFunction, KEEP, mergeStats, runSequences, type Mismatch, type SequenceJob, type SequenceResult } from './sequences.ts';

const DEFAULTS = { seed: 20261020, cases: 24, steps: 40, views: 6, jobs: 1 };

const { values: opts } = parseArgs({
  options: {
    seed: { type: 'string', default: String(DEFAULTS.seed) },
    cases: { type: 'string', default: String(DEFAULTS.cases) },
    steps: { type: 'string', default: String(DEFAULTS.steps) },
    views: { type: 'string', default: String(DEFAULTS.views) },
    jobs: { type: 'string', default: String(DEFAULTS.jobs) },
    evaluator: { type: 'string', default: DEFAULT_EVALUATOR },
  },
});

function count(name: string, text: string, min: number): number {
  const n = Number(text);

  if (!Number.isSafeInteger(n) || n < min) {
    console.error(`--${name} must be an integer >= ${min}`);
    process.exit(2);
  }

  return n;
}

const seed = count('seed', opts.seed, 0);

const sequences = count('cases', opts.cases, 0);

const steps = count('steps', opts.steps, 1);

const views = count('views', opts.views, 0);

const jobs = Math.min(count('jobs', opts.jobs, 1), Math.max(1, sequences));

const evaluatorPath = opts.evaluator;

const command = ['npm run gate:authz --', `--seed ${seed}`, `--cases ${sequences}`, `--steps ${steps}`, `--views ${views}`]
  .concat(evaluatorPath === DEFAULT_EVALUATOR ? [] : [`--evaluator ${evaluatorPath}`])
  .join(' ');

function git(...args: string[]): string {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

// The oracle: authz/Kernel.bend at tag kernel-proven-8, the proof of
// spec-frozen-10 (ADR 0047: folder creator restrict, content audit).
const ORACLE_TAG = 'kernel-proven-8';

function oraclePin(): string {
  try {
    execFileSync('git', ['rev-parse', '--verify', '-q', `${ORACLE_TAG}^{commit}`], { cwd: ROOT, stdio: 'ignore' });
  } catch {
    return `tag ${ORACLE_TAG} is not in this clone`;
  }

  try {
    execFileSync('git', ['diff', '--quiet', ORACLE_TAG, '--', 'authz/Kernel.bend', 'authz/kernel'], { cwd: ROOT, stdio: 'ignore' });
  } catch {
    throw new GateSetupError(`oracle changed: authz/Kernel.bend or authz/kernel/ differs from tag ${ORACLE_TAG}`);
  }

  return `equal to tag ${ORACLE_TAG}`;
}

async function runGenerated(oracle: Oracle, evaluator: Evaluator): Promise<SequenceResult> {
  const indices = Array.from({ length: sequences }, (_, i) => i);
  const job = (part: number[]): SequenceJob => ({ seed, indices: part, steps, views, evaluator: evaluatorPath });

  if (jobs === 1) return runSequences(oracle, evaluator, job(indices));
  const parts = Array.from({ length: jobs }, (_, w) => indices.filter((i) => i % jobs === w));

  const results = await Promise.all(
    parts.map(
      (part) =>
        new Promise<SequenceResult>((resolve, reject) => {
          const worker = new Worker(new URL('./sequences.ts', import.meta.url), { workerData: job(part) });
          worker.once('message', resolve);
          worker.once('error', reject);
        }),
    ),
  );

  const total: SequenceResult = { counts: {}, failures: {}, mismatches: [], stats: { sequences: 0, attempts: 0, accepted: 0, maxDepth: 0, acceptedKinds: {} } };

  for (const r of results) {
    for (const [fn, n] of Object.entries(r.counts)) total.counts[fn as FunctionName] = (total.counts[fn as FunctionName] ?? 0) + n;

    for (const [fn, n] of Object.entries(r.failures)) total.failures[fn as FunctionName] = (total.failures[fn as FunctionName] ?? 0) + n;
    total.mismatches.push(...r.mismatches);
    mergeStats(total.stats, r.stats);
  }

  total.mismatches = firstPerFunction(total.mismatches);

  return total;
}

function describe(answer: Mismatch['answer'] | Shrunk['answer']): string {
  return 'value' in answer ? canonical(answer.value) : `(${answer.error})`;
}

async function main(): Promise<number> {
  const started = Date.now();
  mkdirSync(ARTIFACTS, { recursive: true });
  const evaluator = await loadEvaluator(evaluatorPath);
  const pin = oraclePin();
  const oracle = await loadOracle();

  // The fixed closed cases must match what the case files make today.
  const fresh = formatClosedCases(await extractClosedCases());

  if (fresh !== readFileSync(CLOSED_CASES, 'utf8')) {
    throw new GateSetupError(`${relative(ROOT, CLOSED_CASES)} is stale: run \`npx tsx e2e/authz/closed-cases.ts\` and commit the result`);
  }

  // The Bend case files, then the revision 15 cases of this gate (rules 105 to 119).
  const closed = [...readClosedCases(), ...matrixCases(oracle)];
  const closedCounts: Partial<Record<FunctionName, number>> = {};
  const closedFailures: Partial<Record<FunctionName, number>> = {};
  const mismatches: Mismatch[] = [];

  for (const c of closed) {
    closedCounts[c.fn] = (closedCounts[c.fn] ?? 0) + 1;
    const expected = oracle.call(c.fn, c.args);
    const answer = evaluate(evaluator, c.fn, c.args);

    if (agrees(expected, answer)) continue;
    closedFailures[c.fn] = (closedFailures[c.fn] ?? 0) + 1;

    if (closedFailures[c.fn]! <= KEEP) mismatches.push({ source: c.file, fn: c.fn, args: c.args, expected, answer });
  }

  const generated = await runGenerated(oracle, evaluator);
  mismatches.push(...generated.mismatches);

  // Shrink and print the first mismatch of each function.
  const shown = new Set<FunctionName>();
  const details: object[] = [];

  for (const m of mismatches) {
    const shrunk = shown.has(m.fn) ? undefined : shrink(oracle, evaluator, m.fn, m.args);
    details.push({ ...m, shrunk });

    if (shown.has(m.fn)) continue;
    shown.add(m.fn);
    const best = shrunk ?? m;
    console.error(`\nMISMATCH ${m.fn} (${m.source}, seed ${seed})`);

    if (shrunk) console.error(`  shrunk: removed ${shrunk.removed} of the state's commands`);
    console.error(`  inputs:    ${canonical(best.args)}`);
    console.error(`  oracle:    ${canonical(best.expected)}`);
    console.error(`  evaluator: ${describe(best.answer)}`);
  }

  if (details.length > 0) writeFileSync(join(ARTIFACTS, 'mismatches.json'), JSON.stringify(details, null, 1) + '\n');

  const failures = (fn: FunctionName) => (closedFailures[fn] ?? 0) + (generated.failures[fn] ?? 0);
  const failed = FUNCTIONS.reduce((n, [, fn]) => n + failures(fn), 0);
  const total = FUNCTIONS.reduce((n, [, fn]) => n + (closedCounts[fn] ?? 0) + (generated.counts[fn] ?? 0), 0);
  const stats = generated.stats;

  const rows = FUNCTIONS.map(
    ([, fn]) => `| \`${fn}\` | ${closedCounts[fn] ?? 0} | ${generated.counts[fn] ?? 0} | ${failures(fn)} |`,
  );

  const kinds = Object.entries(stats.acceptedKinds).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, n]) => `${k} ${n}`);

  const report = [
    '# Authorization evaluator gate',
    '',
    `Verdict: **${failed === 0 ? 'PASS' : 'FAIL'}**: ${failed} of ${total} cases disagree with the oracle.`,
    '',
    '## Run',
    '',
    `- Reproduce: \`${command}\``,
    `- Seed: ${seed}. Sequences: ${sequences}. Steps per sequence: ${steps}. View calls per step: ${views}. Workers: ${jobs}.`,
    `- Evaluator: \`${evaluatorPath}\`.`,
    `- Oracle: \`authz/Kernel.bend\` (${pin}), compiled to JS by ${bendVersion()}.`,
    `- Commit: ${git('rev-parse', 'HEAD')}${git('status', '--porcelain') === '' ? '' : ' (with uncommitted changes)'}. Oracle source tree: ${git('rev-parse', 'HEAD:authz')}.`,
    `- Date: ${new Date().toISOString()}. Duration: ${((Date.now() - started) / 1000).toFixed(1)} s.`,
    '',
    '## Cases per function',
    '',
    '| Function | Closed cases | Generated cases | Mismatches |',
    '| --- | ---: | ---: | ---: |',
    ...rows,
    `| total | ${closed.length} | ${total - closed.length} | ${failed} |`,
    '',
    '## Generated states',
    '',
    `- Command attempts: ${stats.attempts}. Accepted: ${stats.accepted}. Deepest state: ${stats.maxDepth} accepted commands.`,
    `- Accepted commands by kind: ${kinds.join(', ') || 'none'}.`,
    '',
    '## What a pass does not prove',
    '',
    '- It does not prove performance. The gate measures no latency or memory.',
    '- It does not prove Postgres storage. Layer 1 is a pure port; storage is layer 2.',
    '- It does not prove route wiring. No HTTP route calls the evaluator in this gate.',
    '- It proves agreement only on the cases it ran: the closed cases and the generated sequences of this seed.',
    '',
  ];

  if (details.length > 0) report.push('## Mismatches', '', `Details, with shrunk inputs: \`${relative(ROOT, join(ARTIFACTS, 'mismatches.json'))}\`.`, '');
  writeFileSync(join(ARTIFACTS, 'report.md'), report.join('\n'));

  console.log(`${failed === 0 ? 'PASS' : 'FAIL'}: ${total - failed}/${total} cases agree (closed ${closed.length}, generated ${total - closed.length}, seed ${seed})`);
  console.log(`report: ${relative(ROOT, join(ARTIFACTS, 'report.md'))}`);
  console.log(`reproduce: ${command}`);

  return failed === 0 ? 0 : 1;
}

try {
  process.exitCode = await main();
} catch (e) {
  if (!(e instanceof GateSetupError)) throw e;
  console.error(`FAIL: ${e.message}`);
  mkdirSync(ARTIFACTS, { recursive: true });
  writeFileSync(join(ARTIFACTS, 'report.md'), `# Authorization evaluator gate\n\nVerdict: **FAIL**: ${e.message}\n\nReproduce: \`${command}\`\n`);
  process.exitCode = 1;
}
