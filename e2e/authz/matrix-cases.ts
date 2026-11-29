// Closed cases for revision 15, one table per group of rules 105 to 119 of
// authz/INTENT.md. Each case builds a world on the oracle, makes one call, and
// pins the answer that the rule demands. The gate requires that the oracle
// gives the pinned answer (else the case or the spec is wrong) and that the
// evaluator gives the oracle's answer.
//
// The pins are not copies of authz/laws/access-matrix-cases.bend.

import type { ClosedCase } from './closed-cases.ts';
import type { Value } from './encoding.ts';
import { GateSetupError } from './differential.ts';
import type { Oracle } from './oracle.ts';
import type { Case } from './matrix-kit.ts';
import { BATCH_CASES } from './matrix-batch-cases.ts';
import { CHANGE_CASES } from './matrix-change-cases.ts';
import { READ_CASES } from './matrix-read-cases.ts';
import * as W from './matrix-world.ts';
import type { Step } from './matrix-world.ts';

const CASES: Case[] = [...READ_CASES, ...CHANGE_CASES, ...BATCH_CASES];

export function matrixCases(oracle: Oracle): ClosedCase[] {
  const worlds = new Map<Step[], Value>();
  const state = (steps: Step[]) => worlds.get(steps) ?? (worlds.set(steps, W.build(oracle, steps)).get(steps) as Value);
  const wrong: string[] = [];

  const cases = CASES.map((c): ClosedCase => {
    const args = [state(c.world), ...c.rest];
    const got = oracle.call(c.fn, args);
    const shown = c.project ? c.project(got) : got;

    if (JSON.stringify(shown) !== JSON.stringify(c.pin)) wrong.push(`rule ${c.rule}, ${c.name}: expected ${JSON.stringify(c.pin)}, the oracle gives ${JSON.stringify(shown)}`);

    return { file: `e2e/authz/matrix-cases.ts rule ${c.rule}: ${c.name}`, fn: c.fn, args };
  });

  if (wrong.length > 0) throw new GateSetupError(`${wrong.length} matrix closed case(s) disagree with the rule that pins them (a gate or spec question):\n${wrong.join('\n')}`);

  return cases;
}
