// Runs generated command sequences through the oracle and the evaluator.
// Each sequence has its own seed, derived from the run seed and its index, so
// the result does not depend on how sequences are split across workers.

import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import type { Value } from './encoding.ts';
import { agrees, evaluate, loadEvaluator, type Answer, type Evaluator } from './differential.ts';
import { CaseGenerator, type GeneratorStats } from './generate.ts';
import { loadOracle, type FunctionName, type Oracle } from './oracle.ts';

export interface Mismatch {
  source: string;
  // Sequence index and step, for a stable order across workers.
  order?: [number, number];
  fn: FunctionName;
  args: Value[];
  expected: Value;
  answer: Answer;
}

export interface SequenceResult {
  counts: Partial<Record<FunctionName, number>>;
  failures: Partial<Record<FunctionName, number>>;
  mismatches: Mismatch[];
  stats: GeneratorStats;
}

export interface SequenceJob {
  seed: number;
  indices: number[];
  steps: number;
  views: number;
  evaluator: string;
}

// Keeps this many mismatches per function; the counts include all of them.
export const KEEP = 3;

export function sequenceSeed(seed: number, index: number): number {
  return (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) + Math.imul(index + 1, 0xc2b2ae35)) >>> 0;
}

export function runSequences(oracle: Oracle, evaluator: Evaluator, job: SequenceJob): SequenceResult {
  const result: SequenceResult = {
    counts: {},
    failures: {},
    mismatches: [],
    stats: { sequences: 0, attempts: 0, accepted: 0, maxDepth: 0, acceptedKinds: {} },
  };

  for (const index of job.indices) {
    const kept: Partial<Record<FunctionName, number>> = {};
    const generator = new CaseGenerator(oracle, sequenceSeed(job.seed, index), true);

    for (const c of generator.sequence(index, job.steps, job.views)) {
      result.counts[c.fn] = (result.counts[c.fn] ?? 0) + 1;
      const answer = evaluate(evaluator, c.fn, c.args);

      if (agrees(c.expected, answer)) continue;
      result.failures[c.fn] = (result.failures[c.fn] ?? 0) + 1;

      if ((kept[c.fn] = (kept[c.fn] ?? 0) + 1) > KEEP) continue;
      result.mismatches.push({ source: `sequence ${index} step ${c.step}`, order: [index, c.step], fn: c.fn, args: c.args, expected: c.expected, answer });
    }

    mergeStats(result.stats, generator.stats);
  }

  result.mismatches = firstPerFunction(result.mismatches);

  return result;
}

// The first KEEP mismatches of each function, in sequence order.
export function firstPerFunction(mismatches: Mismatch[]): Mismatch[] {
  const sorted = [...mismatches].sort((a, b) => a.order![0] - b.order![0] || a.order![1] - b.order![1]);
  const kept: Partial<Record<FunctionName, number>> = {};

  return sorted.filter((m) => (kept[m.fn] = (kept[m.fn] ?? 0) + 1) <= KEEP);
}

export function mergeStats(into: GeneratorStats, from: GeneratorStats): void {
  into.sequences += from.sequences;
  into.attempts += from.attempts;
  into.accepted += from.accepted;
  into.maxDepth = Math.max(into.maxDepth, from.maxDepth);

  for (const [kind, n] of Object.entries(from.acceptedKinds)) into.acceptedKinds[kind] = (into.acceptedKinds[kind] ?? 0) + n;
}

if (!isMainThread && parentPort) {
  const job = workerData as SequenceJob;
  const [oracle, evaluator] = await Promise.all([loadOracle(), loadEvaluator(job.evaluator)]);
  parentPort.postMessage(runSequences(oracle, evaluator, job));
}
