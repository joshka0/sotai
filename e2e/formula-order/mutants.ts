// Planted faults for the self-test: copies of shared/tables/formulaOrder.ts, each
// with one fault. The gate must report every one of them as a mismatch.

import { isFormulaError, type FormulaError, type PlanColumn, type PlanInput } from '../../shared/tables/formulaOrder.ts';
import type { Impl } from './compare.ts';

function reachability(columns: readonly PlanInput[]): Map<string, Set<string>> {
  const depsOf = new Map(columns.map((column) => [column.id, column.deps]));

  return new Map(columns.map((column) => {
    const reached = new Set<string>();
    const pending = [...column.deps];

    for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
      if (reached.has(next)) continue;
      reached.add(next);
      pending.push(...(depsOf.get(next) ?? []));
    }

    return [column.id, reached];
  }));
}

// The old search, which misses a column on a loop. It returns the columns it marks and its finishing order.
function oldSearch(columns: readonly PlanInput[]): { looped: Set<string>; order: string[] } {
  const depsOf = (id: string) => columns.find((column) => column.id === id)?.deps ?? [];
  const state = new Map<string, 'open' | 'done'>();
  const looped = new Set<string>();
  const order: string[] = [];

  const visit = (id: string, path: string[]): void => {
    const seen = state.get(id);

    if (seen === 'done') return;

    if (seen === 'open') {
      for (const m of path.slice(path.indexOf(id))) looped.add(m);

      return;
    }

    state.set(id, 'open');

    for (const dep of depsOf(id)) visit(dep, [...path, id]);
    state.set(id, 'done');
    order.push(id);
  };

  for (const column of columns) visit(column.id, []);

  return { looped, order };
}

interface PlanFault {
  pick?: 'last';
  loops?: 'old';
  ownBeatsLoop?: true;
  order?: 'old-search';
}

function planWith(fault: PlanFault): Impl['planColumns'] {
  return (columns) => {
    const reach = reachability(columns);
    const reaches = (from: string, to: string) => reach.get(from)?.has(to) ?? false;
    const old = oldSearch(columns);
    const onLoop = (id: string) => (fault.loops === 'old' || fault.order === 'old-search' ? old.looped.has(id) : reaches(id, id));

    const fixed = (column: PlanInput): FormulaError | null =>
      fault.ownBeatsLoop ? column.ownError ?? (onLoop(column.id) ? '#CYCLE' : null) : onLoop(column.id) ? '#CYCLE' : column.ownError;

    if (fault.order === 'old-search') {
      return old.order.map((id) => columns.find((column) => column.id === id)!).map((column) => ({ id: column.id, deps: column.deps, fixedError: fixed(column) }));
    }

    const placed = new Set<string>();
    const plan: PlanColumn[] = [];

    while (plan.length < columns.length) {
      const ready = (column: PlanInput) => !placed.has(column.id)
        && column.deps.every((dep) => placed.has(dep) || (reaches(column.id, dep) && reaches(dep, column.id)));

      const next = fault.pick === 'last' ? columns.findLast(ready) : columns.find(ready);

      if (!next) throw new Error('planColumns: a column names a dependency that is not listed');
      placed.add(next.id);
      plan.push({ id: next.id, deps: next.deps, fixedError: fixed(next) });
    }

    return plan;
  };
}

function outcomesWith(fault: { lastFailingDep?: true; secondEvaluate?: true }): Impl['cellOutcomes'] {
  return function cellOutcomes<V>(
    plan: readonly PlanColumn[],
    evaluate: (id: string, computed: ReadonlyMap<string, V | FormulaError>) => V | FormulaError,
  ) {
    const computed = new Map<string, V | FormulaError>();

    for (const { id, deps, fixedError } of plan) {
      const failing = deps.map((dep) => computed.get(dep)).filter(isFormulaError);
      const failedDep = fixedError ?? (fault.lastFailingDep ? failing.at(-1) : failing[0]);

      if (failedDep !== undefined) {
        computed.set(id, failedDep);
        continue;
      }

      const value = evaluate(id, computed);

      if (fault.secondEvaluate) evaluate(id, computed);
      computed.set(id, value);
    }

    return computed;
  };
}

const withPlan = (fault: PlanFault): Impl => ({ planColumns: planWith(fault), cellOutcomes: outcomesWith({}) });

export const MUTANTS: { name: string; impl: Impl }[] = [
  { name: 'old loop search marks the loop columns (scheduler unchanged)', impl: withPlan({ loops: 'old' }) },
  { name: 'old loop search and its finishing order for the plan', impl: withPlan({ order: 'old-search' }) },
  { name: 'first failing dependency replaced by the last one', impl: { planColumns: planWith({}), cellOutcomes: outcomesWith({ lastFailingDep: true }) } },
  { name: 'own error beats the loop', impl: withPlan({ ownBeatsLoop: true }) },
  { name: 'a second evaluate call per column', impl: { planColumns: planWith({}), cellOutcomes: outcomesWith({ secondEvaluate: true }) } },
  { name: 'last ready column instead of first ready column', impl: withPlan({ pick: 'last' }) },
];
