// HTTP authorization gate for layer 2.
//
// Drives kernel command sequences through the HTTP API of a running target
// and compares every answer with the proven Bend kernel (the oracle of
// e2e/authz). The routes and status codes are those of CONTRACT.md. The
// failure list is FAILURE-LIST.md.
//
//   npm run gate:authz-http -- [--target server|stub] [--stub reference|permit-all|mutant:<name>]
//                              [--seed N] [--cases N] [--steps N] [--views N] [--closed yes|no] [--self-check]
//
// Writes e2e/authz-http/artifacts/report.md and mismatches.json (and
// self-check.md with --self-check). Exits 0 only when every case agrees
// (with --self-check: when the reference stub agrees and every faulty stub
// is caught).

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { canonical, type Value } from '../authz/encoding.ts';
import { readClosedCases, type ClosedCase } from '../authz/closed-cases.ts';
import { CaseGenerator, SEED_STATE, type GeneratorStats } from '../authz/generate.ts';
import { bendVersion, loadOracle, type Oracle } from '../authz/oracle.ts';
import { mergeStats, sequenceSeed } from '../authz/sequences.ts';
import { ARTIFACTS, GateSetupError, requirePorts, ROOT, ServerTarget, type Target } from './harness.ts';
import { Facts, type Obj } from './model.ts';
import { Results } from './results.ts';
import { BEHAVIOUR_MUTANTS, buildMutant, loadKernel, MUTANTS, StubTarget } from './stub.ts';
import { inexpressible, NotExpressible, World } from './world.ts';

const DEFAULTS = { seed: 20261020, cases: 8, steps: 30, views: 6 };

const { values: opts } = parseArgs({
  options: {
    target: { type: 'string', default: 'server' },
    stub: { type: 'string', default: 'reference' },
    seed: { type: 'string', default: String(DEFAULTS.seed) },
    cases: { type: 'string', default: String(DEFAULTS.cases) },
    steps: { type: 'string', default: String(DEFAULTS.steps) },
    views: { type: 'string', default: String(DEFAULTS.views) },
    closed: { type: 'string', default: 'yes' },
    'self-check': { type: 'boolean', default: false },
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

const closedOn = opts.closed !== 'no';

const selfCheck = opts['self-check'];

if (!['server', 'stub'].includes(opts.target)) {
  console.error('--target must be server or stub');
  process.exit(2);
}

function command(extra: string[]): string {
  return ['npm run gate:authz-http --', ...extra, `--seed ${seed}`, `--cases ${sequences}`, `--steps ${steps}`, `--views ${views}`, ...(closedOn ? [] : ['--closed no'])].join(' ');
}

function git(...args: string[]): string {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

type Step = { actor: Obj; command: Obj; now: number; before: Value; after: Value };

function unwind(state: Value): { genesis: Obj; steps: Step[] } {
  const out: Step[] = [];
  let s = state as Obj;

  while (s.$ === 'Event') {
    out.unshift({ actor: s.actor as Obj, command: s.command as Obj, now: s.now as number, before: s.before, after: s });
    s = s.before as Obj;
  }

  return { genesis: s, steps: out };
}

interface Job {
  genesis: Obj;
  steps: Step[];
  keys: string[];
  cases: ClosedCase[];
}

// Groups the closed cases by state. A state's views and rejected commands
// share one job; each accepted command gets its own job, because it changes
// the state. Jobs are sorted so that a job whose events extend the previous
// job's events reuses the running server.
function closedJobs(oracle: Oracle, cases: ClosedCase[]): Job[] {
  const groups = new Map<string, Job[]>();

  for (const c of cases) {
    const { genesis, steps: chain } = unwind(c.args[0]);
    const keys = [canonical(genesis), ...chain.map((s) => canonical([s.actor, s.command, s.now]))];
    const key = keys.join('\n');
    const jobs = groups.get(key) ?? [{ genesis, steps: chain, keys, cases: [] }];
    groups.set(key, jobs);
    const accepted = c.fn === 'apply' && (oracle.call('apply', c.args) as Obj).$ === 'Accepted';

    if (!accepted) jobs[0].cases.unshift(c);
    else if (!jobs[0].cases.some((x) => x.fn === 'apply' && (oracle.call('apply', x.args) as Obj).$ === 'Accepted')) jobs[0].cases.push(c);
    else jobs.push({ genesis, steps: chain, keys, cases: [c] });
  }

  return [...groups.values()].flat().sort((a, b) => (a.keys.join('\n') < b.keys.join('\n') ? -1 : 1));
}

async function runClosed(oracle: Oracle, target: Target, results: Results) {
  const jobs = closedJobs(oracle, readClosedCases());
  let world: World | undefined;
  let done: string[] = [];
  let dirty = true;
  const broken: string[][] = [];

  const skipAll = (job: Job, reason: string) => {
    for (const c of job.cases) results.skip(c.fn === 'apply' ? `apply ${(c.args[2] as Obj).$}` : c.fn, reason);
  };

  for (const job of jobs) {
    // Can HTTP reach this state? Every event must be accepted and expressible.
    let reason: string | undefined;

    if (new Facts(job.genesis.seed as Obj[]).synced(job.genesis.admin as number)) reason = 'the bootstrap admin is a synced user';

    for (const step of job.steps) {
      if (reason) break;
      const args = [step.before, step.actor, step.command, step.now];
      const out = oracle.call('apply', args) as Obj;

      if (out.$ !== 'Accepted' || canonical(out.state) !== canonical(step.after)) reason = 'the case state is not reachable by accepted commands';
      else reason = inexpressible(args, new Facts(oracle.snapshot(step.before) as Obj[]));
    }

    if (reason) {
      skipAll(job, `not expressible (closed case state): ${reason}`);
      continue;
    }

    if (broken.some((b) => b.every((k, i) => job.keys[i] === k))) {
      skipAll(job, 'not run: the replay of this state diverged in an earlier closed job');
      continue;
    }

    const reuse = world !== undefined && !dirty && !world.desync && done.length <= job.keys.length && done.every((k, i) => job.keys[i] === k);

    if (!reuse) {
      await target.reset();
      world = new World(oracle, target, results, Date.now() - 600_000);

      try {
        await world.setup(job.genesis);
      } catch (e) {
        if (!(e instanceof NotExpressible)) throw e;
        skipAll(job, `not expressible (closed case genesis): ${e.message}`);
        dirty = true;
        continue;
      }

      done = [job.keys[0]];
      dirty = false;
    }

    for (let k = done.length - 1; k < job.steps.length; k++) {
      const step = job.steps[k];
      await world!.apply(`closed replay ${k + 1}/${job.steps.length}`, [step.before, step.actor, step.command, step.now], { $: 'Accepted', state: step.after });

      if (world!.desync) {
        broken.push(job.keys.slice(0, k + 2));
        break;
      }

      done = job.keys.slice(0, k + 2);
    }

    for (const c of job.cases) {
      const source = `closed ${c.file}`;

      if (c.fn === 'apply') {
        const why = inexpressible(c.args, world!.facts);

        if (why) {
          results.skip(`apply ${(c.args[2] as Obj).$}`, `not expressible: ${why}`);
          continue;
        }

        const expected = oracle.call('apply', c.args) as Obj;
        await world!.apply(source, c.args, expected);

        if (expected.$ === 'Accepted') dirty = true;
      } else {
        await world!.view(source, c.fn, c.args, oracle.call(c.fn, c.args));
      }
    }
  }
}

async function runGenerated(oracle: Oracle, target: Target, results: Results): Promise<GeneratorStats> {
  const stats: GeneratorStats = { sequences: 0, attempts: 0, accepted: 0, maxDepth: 0, acceptedKinds: {} };
  const factsOf = new WeakMap<object, Facts>();

  const admit = (args: Value[]) => {
    const state = args[0] as object;

    if (!factsOf.has(state)) factsOf.set(state, new Facts(oracle.snapshot(args[0]) as Obj[]));

    return inexpressible(args, factsOf.get(state)!) === undefined;
  };

  for (let index = 0; index < sequences; index++) {
    await target.reset();
    const world = new World(oracle, target, results, Date.now() - 600_000);
    await world.setup(SEED_STATE);
    const generator = new CaseGenerator(oracle, sequenceSeed(seed, index), true);

    for (const c of generator.sequence(index, steps, views, 0.85, admit)) {
      const source = `sequence ${index} step ${c.step}`;

      if (c.fn === 'apply') await world.apply(source, c.args, c.expected as Obj);
      else await world.view(source, c.fn, c.args, c.expected);
    }

    mergeStats(stats, generator.stats);
  }

  return stats;
}

async function makeStub(oracle: Oracle, mode: string): Promise<StubTarget> {
  await requirePorts([4880]);
  let stub: StubTarget;

  if (mode === 'reference' || mode === 'permit-all') {
    stub = new StubTarget(await loadKernel(oracle.source), mode, `stub ${mode}`, mode === 'reference' ? 'the contract on the proven kernel' : 'accepts every command and shows every node');
  } else if (mode.startsWith('mutant:') && mode.slice('mutant:'.length) in BEHAVIOUR_MUTANTS) {
    const name = mode.slice('mutant:'.length);
    stub = new StubTarget(await loadKernel(oracle.source), name as StubTarget['mode'], `stub ${mode}`, `the contract on the proven kernel with one HTTP fault: ${BEHAVIOUR_MUTANTS[name].fault}`);
  } else if (mode.startsWith('mutant:')) {
    const name = mode.slice('mutant:'.length);
    stub = new StubTarget(await loadKernel(buildMutant(name)), 'reference', `stub ${mode}`, `the contract on a kernel with one changed rule: ${MUTANTS[name].rule}`);
  } else throw new GateSetupError(`unknown --stub ${mode}`);
  await stub.open();

  return stub;
}

interface Run {
  results: Results;
  stats: GeneratorStats;
  seconds: number;
  target: string[];
}

async function runOnce(oracle: Oracle, target: Target): Promise<Run> {
  const started = Date.now();
  const results = new Results();

  if (closedOn) await runClosed(oracle, target, results);
  const stats = await runGenerated(oracle, target, results);

  return { results, stats, seconds: (Date.now() - started) / 1000, target: target.describe() };
}

function table(header: string, rows: Array<[string, ...Array<string | number>]>): string[] {
  const cols = header.split('|').length;

  return [`| ${header.split('|').join(' | ')} |`, `|${' --- |'.repeat(cols)}`, ...rows.map((r) => `| ${r.join(' | ')} |`)];
}

function report(run: Run, reproduce: string, title: string): string {
  const r = run.results;
  const byCount = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const kinds = [...r.run.keys()].sort();

  return [
    `# ${title}`,
    '',
    `Verdict: **${r.mismatches === 0 ? 'PASS' : 'FAIL'}**: ${r.mismatches} of ${r.total} cases disagree with the oracle. ${r.skippedTotal} cases were not run (see below).`,
    '',
    '## Run',
    '',
    `- Reproduce: \`${reproduce}\``,
    `- Seed: ${seed}. Generated sequences: ${sequences}. Steps per sequence: ${steps}. View calls per step: ${views}. Closed cases: ${closedOn ? 'yes' : 'no'}.`,
    ...run.target.map((t) => `- ${t}`),
    `- Oracle: \`authz/Kernel.bend\`, compiled to JS by ${bendVersion()}. Contract: \`e2e/authz-http/CONTRACT.md\`.`,
    `- Commit: ${git('rev-parse', 'HEAD')}${git('status', '--porcelain') === '' ? '' : ' (with uncommitted changes)'}. Date: ${new Date().toISOString()}. Duration: ${run.seconds.toFixed(1)} s.`,
    `- Generated commands: ${run.stats.attempts} attempts, ${run.stats.accepted} accepted, deepest state ${run.stats.maxDepth}.`,
    '',
    '## Mismatches by cause',
    '',
    ...(r.causes.size === 0 ? ['None.'] : table('Cause|Cases', byCount(r.causes))),
    '',
    '## Cases by kind',
    '',
    ...table('Kind|Run|Agree|Mismatch', kinds.map((k) => [`\`${k}\``, r.run.get(k)!, r.agreed.get(k) ?? 0, r.run.get(k)! - (r.agreed.get(k) ?? 0)])),
    '',
    '## Cases not run',
    '',
    ...(r.skipped.size === 0 ? ['None.'] : table('Reason (case kind)|Cases', byCount(r.skipped))),
    '',
    ...(r.notes.length ? ['## Notes', '', ...r.notes.map((n) => `- ${n}`), ''] : []),
    'Samples of each cause, with the request, the expected answer and the actual answer: `e2e/authz-http/artifacts/mismatches.json`.',
    '',
    '## What a pass does not prove',
    '',
    '- Live sessions (rule 43): `apply_live` and `tick` need a WebSocket gate.',
    '- Search, backlinks, graph, tags and the tree: this gate does not call them.',
    '- It proves agreement only on the cases it ran.',
    '',
  ].join('\n');
}

function writeRun(run: Run, reproduce: string, name: string, title: string) {
  writeFileSync(join(ARTIFACTS, `${name}.md`), report(run, reproduce, title));
  writeFileSync(join(ARTIFACTS, `${name}-mismatches.json`), JSON.stringify(Object.fromEntries(run.results.samples), null, 1) + '\n');
}

async function main(): Promise<number> {
  mkdirSync(ARTIFACTS, { recursive: true });
  const oracle = await loadOracle();

  if (selfCheck) {
    const modes = ['reference', 'permit-all', ...[...Object.keys(MUTANTS), ...Object.keys(BEHAVIOUR_MUTANTS)].map((m) => `mutant:${m}`)];
    const rows: Array<[string, ...Array<string | number>]> = [];
    let pass = true;

    for (const mode of modes) {
      const stub = await makeStub(oracle, mode);
      let run: Run;

      try {
        run = await runOnce(oracle, stub);
      } finally {
        await stub.close();
      }

      const reproduce = command(['--target stub', `--stub ${mode}`]);
      writeRun(run, reproduce, `self-check-${mode.replace(':', '-')}`, `HTTP authorization gate self-check: ${mode}`);
      const want = mode === 'reference' ? 'zero mismatches' : 'at least one mismatch';
      const ok = mode === 'reference' ? run.results.mismatches === 0 : run.results.mismatches > 0;
      pass &&= ok;
      const top = [...run.results.causes].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, n]) => `${c} (${n})`).join('; ') || '-';
      rows.push([`\`${mode}\``, run.results.total, run.results.mismatches, run.results.skippedTotal, want, ok ? 'PASS' : 'FAIL', top]);
      console.log(`${mode}: ${run.results.mismatches}/${run.results.total} mismatches (${ok ? 'as required' : 'NOT as required'})`);
    }

    const text = [
      '# HTTP authorization gate self-check',
      '',
      `Verdict: **${pass ? 'PASS' : 'FAIL'}**. The gate must pass the reference stub and fail every faulty stub.`,
      '',
      `- Reproduce: \`${command(['--self-check'])}\``,
      `- Commit: ${git('rev-parse', 'HEAD')}${git('status', '--porcelain') === '' ? '' : ' (with uncommitted changes)'}. Date: ${new Date().toISOString()}.`,
      '- Each mode has its own report: `e2e/authz-http/artifacts/self-check-<mode>.md`.',
      '',
      ...table('Stub|Cases run|Mismatches|Not run|Required|Result|Main causes', rows),
      '',
      'Mutants (one changed rule each):',
      '',
      ...Object.entries(MUTANTS).map(([name, m]) => `- \`${name}\`: ${m.rule}. \`${m.file}\`: \`${m.from.trim()}\` becomes \`${m.to.trim()}\`.`),
      ...Object.entries(BEHAVIOUR_MUTANTS).map(([name, m]) => `- \`${name}\`: ${m.rule}. ${m.fault}.`),
      '',
    ].join('\n');

    writeFileSync(join(ARTIFACTS, 'self-check.md'), text);
    console.log(`${pass ? 'PASS' : 'FAIL'}: self-check`);
    console.log(`report: ${relative(ROOT, join(ARTIFACTS, 'self-check.md'))}`);
    console.log(`reproduce: ${command(['--self-check'])}`);

    return pass ? 0 : 1;
  }

  let target: Target;

  if (opts.target === 'stub') target = await makeStub(oracle, opts.stub);
  else {
    const server = new ServerTarget();
    target = server;

    try {
      await server.open();
    } catch (e) {
      await server.close();
      throw e;
    }
  }

  const extra = opts.target === 'stub' ? ['--target stub', `--stub ${opts.stub}`] : [];
  const reproduce = command(extra);
  let run: Run;

  try {
    run = await runOnce(oracle, target);
  } finally {
    await target.close();
  }

  writeRun(run, reproduce, 'report', 'HTTP authorization gate');
  const r = run.results;
  console.log(`${r.mismatches === 0 ? 'PASS' : 'FAIL'}: ${r.total - r.mismatches}/${r.total} cases agree, ${r.skippedTotal} not run (seed ${seed})`);

  for (const [cause, n] of [...r.causes].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(`  ${n}\t${cause}`);
  console.log(`report: ${relative(ROOT, join(ARTIFACTS, 'report.md'))}`);
  console.log(`reproduce: ${reproduce}`);

  return r.mismatches === 0 ? 0 : 1;
}

try {
  process.exitCode = await main();
} catch (e) {
  if (!(e instanceof GateSetupError)) throw e;
  console.error(`FAIL: ${e.message}`);
  mkdirSync(ARTIFACTS, { recursive: true });
  writeFileSync(join(ARTIFACTS, 'report.md'), `# HTTP authorization gate\n\nVerdict: **FAIL**: ${e.message}\n`);
  process.exitCode = 1;
}
