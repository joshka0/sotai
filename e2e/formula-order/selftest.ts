// Sensitivity check for the gate: the gate must be able to fail.
//
// Each planted fault of mutants.ts runs through the same comparison as the real
// native code, on a reduced case set. A fault that no case reports is a blind
// spot in the gate, and the self-test fails. The real native code is the control:
// it must agree on the same cases, so a mismatch is the fault's, not the cases'.
//
//   npx tsx e2e/formula-order/selftest.ts

import { allCycle, compare, NATIVE, size, smaller, type Mismatch } from './compare.ts';
import { cases, recorded, type Case, type Profile } from './generate.ts';
import { loadOracle, type Oracle } from './oracle.ts';
import { MUTANTS } from './mutants.ts';

const SELFTEST: Omit<Profile, 'seed'> = { samples3: 1, samples4: 0, randomEach: 40 };

export interface MutantResult {
  name: string;
  caught: boolean;
  /** The smallest input that showed the fault, among the first 50 mismatches. */
  smallest: Mismatch | null;
}

export interface SelfTest {
  cases: number;
  controlMismatches: number;
  controlRecordedAllCycle: boolean;
  results: MutantResult[];
  ok: boolean;
}

export function runSelfTest(oracle: Oracle, seed: number): SelfTest {
  const all: Case[] = [...cases({ ...SELFTEST, seed })];
  const control = all.filter((c) => compare(NATIVE, oracle, c) !== null).length;

  const results = MUTANTS.map(({ name, impl }): MutantResult => {
    let smallest: Mismatch | null = null;
    let found = 0;

    for (const c of all) {
      // The recorded case is also a direct check: a mutant that misses a loop column fails it.
      const m = compare(impl, oracle, c);

      if (m === null) continue;

      if (smallest === null || smaller(m.case, smallest.case)) smallest = m;

      if (++found >= 50) break;
    }

    return { name, caught: smallest !== null, smallest };
  });

  const controlRecordedAllCycle = allCycle(NATIVE, recorded());

  return { cases: all.length, controlMismatches: control, controlRecordedAllCycle, results, ok: control === 0 && controlRecordedAllCycle && results.every((r) => r.caught) };
}

export function formatSelfTest(t: SelfTest): string[] {
  return [
    `Self-test on ${t.cases} cases. Control (real native code): ${t.controlMismatches} mismatches, recorded case all #CYCLE: ${t.controlRecordedAllCycle}.`,
    ...t.results.map((r) => {
      const m = r.smallest;

      return r.caught && m ? `- CAUGHT   ${r.name}: ${m.component} differs, smallest input has ${size(m.case)[0]} columns and ${size(m.case)[1]} edges` : `- MISSED   ${r.name}`;
    }),
  ];
}

if (import.meta.main) {
  const seed = 20261105;
  const t = runSelfTest(await loadOracle(), seed);

  for (const line of formatSelfTest(t)) console.log(line);
  console.log(t.ok ? 'self-test: every planted fault was reported' : 'self-test: FAILED');
  process.exit(t.ok ? 0 : 1);
}
