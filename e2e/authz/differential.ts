// Runs one case on the evaluator, compares with the oracle's answer, and
// shrinks the state of a failing case.

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { canonical, type Value } from './encoding.ts';
import { FUNCTIONS, ROOT, type FunctionName, type Oracle } from './oracle.ts';

export const DEFAULT_EVALUATOR = 'server/authz/kernel.ts';

export type Evaluator = Record<FunctionName, (...args: Value[]) => unknown>;

export class GateSetupError extends Error {}

export async function loadEvaluator(path: string): Promise<Evaluator> {
  const file = resolve(ROOT, path);

  if (!existsSync(file)) throw new GateSetupError(`evaluator missing: ${path} does not exist`);
  const mod = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
  const missing = FUNCTIONS.map(([, name]) => name).filter((name) => typeof mod[name] !== 'function');

  if (missing.length > 0) throw new GateSetupError(`evaluator incomplete: ${path} does not export ${missing.join(', ')}`);

  return mod as Evaluator;
}

export type Answer = { value: Value } | { error: string };

// Calls the evaluator on a copy of the arguments. An exception, a value that
// JSON cannot carry, or a change to the arguments is an answer the oracle
// never gives, so it counts as a mismatch.
export function evaluate(evaluator: Evaluator, fn: FunctionName, args: Value[]): Answer {
  const copy = structuredClone(args);

  try {
    const out = evaluator[fn](...copy);

    if (canonical(copy) !== canonical(args)) return { error: 'the evaluator changed its arguments' };
    const text = JSON.stringify(out);

    if (text === undefined) return { error: `the evaluator returned ${String(out)}` };

    return { value: JSON.parse(text) as Value };
  } catch (e) {
    return { error: `the evaluator threw: ${e instanceof Error ? e.message : String(e)}` };
  }
}

export function agrees(expected: Value, answer: Answer): boolean {
  return 'value' in answer && canonical(answer.value) === canonical(expected);
}

type Obj = { $: string; [field: string]: Value };

type Step = { actor: Value; command: Value; now: number };

function events(state: Value): { genesis: Value; steps: Step[] } {
  const steps: Step[] = [];
  let s = state as Obj;

  while (s.$ === 'Event') {
    steps.unshift({ actor: s.actor, command: s.command, now: s.now as number });
    s = s.before as Obj;
  }

  return { genesis: s, steps };
}

// Replays the steps from genesis. Returns undefined if the oracle rejects one:
// a shrunk state must stay reachable.
function replay(oracle: Oracle, genesis: Value, steps: Step[]): Value | undefined {
  let state = genesis;

  for (const step of steps) {
    const out = oracle.call('apply', [state, step.actor, step.command, step.now]) as Obj;

    if (out.$ !== 'Accepted') return undefined;
    state = out.state;
  }

  return state;
}

export interface Shrunk {
  args: Value[];
  expected: Value;
  answer: Answer;
  removed: number;
}

// Removes commands from the state's history, one at a time, while the state
// stays reachable and the evaluator still disagrees with the oracle.
export function shrink(oracle: Oracle, evaluator: Evaluator, fn: FunctionName, args: Value[]): Shrunk | undefined {
  const { genesis, steps } = events(args[0]);
  let best = steps;
  let result: Shrunk | undefined;

  for (let progress = true; progress; ) {
    progress = false;

    for (let i = best.length - 1; i >= 0; i--) {
      const trial = best.filter((_, j) => j !== i);
      const state = replay(oracle, genesis, trial);

      if (state === undefined) continue;
      const trialArgs = [state, ...args.slice(1)];
      const expected = oracle.call(fn, trialArgs);
      const answer = evaluate(evaluator, fn, trialArgs);

      if (agrees(expected, answer)) continue;
      best = trial;
      progress = true;
      result = { args: trialArgs, expected, answer, removed: steps.length - trial.length };
    }
  }

  return result;
}
