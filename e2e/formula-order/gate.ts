// Differential gate: the native formula order (shared/tables/formulaOrder.ts)
// against the proven Bend kernel (formula-order/Kernel.bend).
//
// For each generated table it compares exactly: the planColumns order with ids,
// deps and fixedError; the cellOutcomes results; and the columns evaluate was
// called for, in order, with the snapshot each call saw. It first runs the
// self-test (selftest.ts), which plants faults and requires the gate to report
// each one.
//
//   npm run gate:formula-order -- [--seed N] [--samples4 N] [--samples3 N] [--random N]
//
// Writes e2e/formula-order/artifacts/report.md and, on a mismatch,
// mismatches.json. Exits 0 only when the self-test passes and every case agrees.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { allCycle, compare, NATIVE, size, smaller, type Mismatch } from './compare.ts';
import { cases, KINDS, recorded, type Profile } from './generate.ts';
import { ARTIFACTS, bendVersion, loadOracle } from './oracle.ts';
import { formatSelfTest, runSelfTest } from './selftest.ts';

const DEFAULTS = { seed: 20261105, samples4: 4, samples3: 2, random: 300 };

const { values: opts } = parseArgs({
  options: Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, { type: 'string' as const, default: String(v) }])),
});

function count(name: string, text: string, min: number): number {
  const n = Number(text);

  if (!Number.isSafeInteger(n) || n < min) {
    console.error(`--${name} must be an integer >= ${min}`);
    process.exit(2);
  }

  return n;
}

const profile: Profile = {
  seed: count('seed', opts.seed, 0),
  samples4: count('samples4', opts.samples4, 0),
  samples3: count('samples3', opts.samples3, 1),
  randomEach: count('random', opts.random, 0),
};

const command = `npm run gate:formula-order -- --seed ${profile.seed} --samples4 ${profile.samples4} --samples3 ${profile.samples3} --random ${profile.randomEach}`;

const started = performance.now();

const oracle = await loadOracle();

const self = runSelfTest(oracle, profile.seed);

for (const line of formatSelfTest(self)) console.log(line);

const counts: Record<string, number> = Object.fromEntries(KINDS.map((k) => [k, 0]));

const mismatchCounts: Record<string, number> = {};

const kept: Mismatch[] = [];

let smallest: Mismatch | null = null;

let total = 0;

for (const c of cases(profile)) {
  counts[c.kind]++;
  total++;
  const m = compare(NATIVE, oracle, c);

  if (m === null) continue;
  mismatchCounts[m.kind] = (mismatchCounts[m.kind] ?? 0) + 1;

  if (kept.length < 20) kept.push(m);

  if (smallest === null || smaller(m.case, smallest.case)) smallest = m;
}

const recordedOk = allCycle(NATIVE, recorded());

const seconds = (performance.now() - started) / 1000;

const mismatches = Object.values(mismatchCounts).reduce((a, b) => a + b, 0);

const pass = self.ok && mismatches === 0 && recordedOk;

const lines = [
  '# Formula order differential gate',
  '',
  `Result: ${pass ? 'PASS' : 'FAIL'}`,
  `Command: \`${command}\``,
  `Seed: ${profile.seed}`,
  `Bend: ${bendVersion()}`,
  `Run time: ${seconds.toFixed(1)} s`,
  `Cases: ${total}, mismatches: ${mismatches}`,
  `Recorded case, every column #CYCLE in plan and row: ${recordedOk}`,
  '',
  '| Kind | Cases | Mismatches |',
  '|---|---|---|',
  ...KINDS.map((k) => `| ${k} | ${counts[k]} | ${mismatchCounts[k] ?? 0} |`),
  '',
  '## Self-test',
  '',
  ...formatSelfTest(self),
];

if (smallest) {
  lines.push('', '## Smallest mismatch', '', `Component: ${smallest.component}, size (columns, edges, errors): ${size(smallest.case).join(', ')}`, '', '```json', JSON.stringify(smallest, null, 1), '```');
}

mkdirSync(ARTIFACTS, { recursive: true });

writeFileSync(join(ARTIFACTS, 'report.md'), lines.join('\n') + '\n');

if (kept.length > 0) writeFileSync(join(ARTIFACTS, 'mismatches.json'), JSON.stringify({ smallest, firstMismatches: kept }, null, 1));

console.log(lines.slice(0, 11).join('\n'));

console.log(`report: ${join(ARTIFACTS, 'report.md')}`);

process.exit(pass ? 0 : 1);
