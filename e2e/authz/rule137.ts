// Runs the rule 137 failing cases (rule137-cases.ts) against the oracle
// (authz/Kernel.bend as checked out) and the native evaluator, and says for
// each part whether it is green or red, and why.
//
//   npm run gate:authz-rule137                  exit 0 only when every part is green (after the amendment)
//   npm run gate:authz-rule137 -- --expect-red  exit 0 only when every case is red (before the amendment)
//   npm run gate:authz-rule137 -- --baseline    rewrite rule137-baseline.json (only on spec-frozen-9)
//
// Writes e2e/authz/artifacts/rule137-report.md.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { canonical, type Value } from './encoding.ts';
import { DEFAULT_EVALUATOR, evaluate, loadEvaluator } from './differential.ts';
import { SEED_STATE } from './generate.ts';
import { ARTIFACTS, loadOracle, ROOT } from './oracle.ts';
import type { Obj, Step } from './matrix-world.ts';
import { BASELINE, baselineAnswers, CASES, type KernelPart, type Part, type ProbeKit } from './rule137-cases.ts';

const { values: opts } = parseArgs({
  options: {
    'expect-red': { type: 'boolean', default: false },
    baseline: { type: 'boolean', default: false },
    evaluator: { type: 'string', default: DEFAULT_EVALUATOR },
  },
});

const oracle = await loadOracle();

const evaluator = await loadEvaluator(opts.evaluator);

const worlds = new Map<string, { state: Value; refused?: string }>();

function build(world: Step[]): { state: Value; refused?: string } {
  const key = canonical(world);
  const known = worlds.get(key);

  if (known) return known;
  let state: Value = SEED_STATE;
  let refused: string | undefined;

  for (const [i, [actor, command]] of world.entries()) {
    const out = oracle.call('apply', [state, actor, command, 0]) as Obj;

    if (out.$ !== 'Accepted') {
      refused = `step ${i + 1} ${command.$}${command.resource === undefined ? '' : ` ${command.resource}`} by ${actor.$}${actor.id === undefined ? '' : ` ${actor.id}`} is ${(out.reason as Obj).$}`;
      break;
    }

    state = out.state;
  }

  const built = { state, refused };
  worlds.set(key, built);

  return built;
}

const kit: ProbeKit = {
  build,
  snapshot: (state) => oracle.snapshot(state) as Obj[],
  call: (fn, args) => oracle.call(fn, args),
  oracle,
  root: ROOT,
};

if (opts.baseline) {
  writeFileSync(join(ROOT, BASELINE), JSON.stringify(baselineAnswers(kit), null, 1) + '\n');
  console.log(`wrote ${BASELINE}`);
  process.exit(0);
}

interface Row {
  id: string;
  part: string;
  guard: boolean;
  green: boolean;
  reason: string;
  native?: string;
}

const show = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));

const rows: Row[] = [];

let nativeOff = 0, nativeTotal = 0;

const isKernel = (p: Part): p is KernelPart => 'fn' in p;

for (const c of CASES) {
  for (const p of c.parts) {
    const row: Row = { id: c.id, part: p.name, guard: !!p.guard, green: false, reason: '' };

    if (isKernel(p)) {
      const built = build(p.world);

      if (built.refused) {
        row.reason = `world refused: ${built.refused}`;
      } else {
        const args = [built.state, ...p.rest];
        const got = oracle.call(p.fn, args);
        const shown = p.project ? p.project(got) : got;
        row.green = canonical(shown) === canonical(p.pin);
        row.reason = row.green ? `oracle gives ${show(shown)}` : `oracle gives ${show(shown)}, pin ${show(p.pin)}`;
        const answer = evaluate(evaluator, p.fn, args);
        const nat = 'value' in answer ? (p.project ? p.project(answer.value) : answer.value) : `(${answer.error})`;
        nativeTotal++;

        if (canonical(nat) !== canonical(p.pin)) nativeOff++;
        row.native = show(nat);
      }
    } else if (p.probe.toString().includes('computed by the runner')) {
      continue; // filled in below
    } else {
      const refused = p.world && build(p.world).refused;

      if (refused) {
        row.reason = `world refused: ${refused}`;
      } else {
        let got: unknown;

        try {
          got = p.probe(kit);
        } catch (e) {
          got = `(probe threw: ${e instanceof Error ? e.message : String(e)})`;
        }

        row.green = canonical(got) === canonical(p.pin);
        row.reason = row.green ? `gives ${show(got)}` : `gives ${show(got)}, pin ${show(p.pin)}`;
      }
    }

    rows.push(row);
  }
}

// K12, second part: the native evaluator against the pins of every kernel part.
const k12 = CASES.find((c) => c.id === 'K12')!;

const nativePart = k12.parts.find((p) => !isKernel(p) && p.probe.toString().includes('computed by the runner'))!;

const nativeGreen = nativeOff === 0;

rows.splice(rows.map((r) => r.id).lastIndexOf('K12') + 1, 0, {
  id: 'K12',
  part: nativePart.name,
  guard: false,
  green: nativeGreen,
  reason: nativeGreen ? `all ${nativeTotal} kernel parts agree` : `${nativeOff} of ${nativeTotal} kernel parts with a built world differ from the pin on the native evaluator`,
});

const lines: string[] = ['# Rule 137 failing cases', '', `Oracle: authz/Kernel.bend as checked out. Evaluator: ${opts.evaluator}.`, ''];

let allRed = true, allGreen = true;

for (const c of CASES) {
  const mine = rows.filter((r) => r.id === c.id);
  const red = mine.some((r) => !r.green);

  if (!red) allRed = false;

  if (red) allGreen = false;
  lines.push(`## ${c.id} ${red ? 'RED' : 'green'}: ${c.title}`, '', `Covers: ${c.covers}`, '');

  for (const r of mine) lines.push(`- ${r.green ? 'green' : 'RED'}${r.guard ? ' (guard)' : ''}: ${r.part}. ${r.reason}${r.native !== undefined && !r.green ? `; native gives ${r.native}` : ''}`);
  lines.push('');
}

const parts = rows.length, redParts = rows.filter((r) => !r.green).length, redGuards = rows.filter((r) => !r.green && r.guard);

lines.push(`${CASES.length} cases, ${parts} parts, ${redParts} red. Red guards (a kept answer that changed): ${redGuards.length}.`);

mkdirSync(ARTIFACTS, { recursive: true });

writeFileSync(join(ARTIFACTS, 'rule137-report.md'), lines.join('\n') + '\n');

console.log(lines.join('\n'));

if (opts['expect-red']) {
  // Before the amendment: every case red, and no guard red.
  const ok = allRed && redGuards.length === 0;
  console.log(ok ? '\nexpect-red: every case is red and every guard is green' : '\nexpect-red FAILED: a case is green or a guard is red');
  process.exit(ok ? 0 : 1);
}

process.exit(allGreen ? 0 : 1);
