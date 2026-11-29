// Runs one case through an implementation and through the kernel, and compares
// exactly: the plan with ids, deps and fixedError; the cell outcomes in map
// order; and the evaluate calls in order, each with the snapshot it saw.

import { cellOutcomes, planColumns, type FormulaError, type PlanColumn, type PlanInput } from '../../shared/tables/formulaOrder.ts';
import type { Case } from './generate.ts';
import { name, type KernelPlan, type KernelRow, type Oracle } from './oracle.ts';

export interface Impl {
  planColumns(columns: readonly PlanInput[]): PlanColumn[];
  cellOutcomes<V>(
    plan: readonly PlanColumn[],
    evaluate: (id: string, computed: ReadonlyMap<string, V | FormulaError>) => V | FormulaError,
  ): Map<string, V | FormulaError>;
}

export const NATIVE: Impl = { planColumns, cellOutcomes };

type Value = number | string;

export interface Observed {
  plan: KernelPlan;
  row: KernelRow;
}

export interface Mismatch {
  kind: string;
  component: 'invalid-input' | 'plan' | 'cells' | 'calls' | 'native-threw';
  case: Case;
  kernel: unknown;
  native: unknown;
}

const toInputs = (c: Case): PlanInput[] => c.columns.map((col) => ({ id: name(col.id), deps: col.deps.map(name), ownError: col.own }));

function nativePlan(impl: Impl, c: Case): KernelPlan {
  return impl.planColumns(toInputs(c)).map((p) => ({ id: p.id, deps: [...p.deps], fixedError: p.fixedError }));
}

// cellOutcomes gets the kernel's plan, so a wrong plan cannot hide a wrong row, or the reverse.
function nativeRow(impl: Impl, c: Case, plan: KernelPlan): KernelRow {
  const outcome = new Map(c.columns.map((col) => [name(col.id), col.outcome as Value]));
  const calls: KernelRow['calls'] = [];

  const cells = impl.cellOutcomes<Value>(plan, (id, computed) => {
    calls.push([id, [...computed.entries()]]);

    return outcome.get(id)!;
  });

  return { cells: [...cells.entries()], calls };
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Compares one case against the kernel. Returns null when they agree. */
export function compare(impl: Impl, oracle: Oracle, c: Case): Mismatch | null {
  const fail = (component: Mismatch['component'], kernel: unknown, native: unknown): Mismatch => ({ kind: c.kind, component, case: c, kernel, native });

  if (!oracle.valid(c)) return fail('invalid-input', 'valid_input and valid_evaluations hold', 'a generated case outside the intent');
  const kernelPlan = oracle.plan(c);
  const kernelRow = oracle.row(c, kernelPlan);
  let plan: KernelPlan;
  let row: KernelRow;

  try {
    plan = nativePlan(impl, c);
    row = nativeRow(impl, c, kernelPlan);
  } catch (error) {
    return fail('native-threw', { plan: kernelPlan, row: kernelRow }, String(error));
  }

  if (!same(plan, kernelPlan)) return fail('plan', kernelPlan, plan);

  if (!same(row.cells, kernelRow.cells)) return fail('cells', kernelRow.cells, row.cells);

  if (!same(row.calls, kernelRow.calls)) return fail('calls', kernelRow.calls, row.calls);

  return null;
}

/** The recorded defect: every column of the case must show #CYCLE in the plan and in the row. */
export function allCycle(impl: Impl, c: Case): boolean {
  const plan = nativePlan(impl, c);
  const row = nativeRow(impl, c, plan);

  return plan.length === c.columns.length && plan.every((p) => p.fixedError === '#CYCLE') && row.cells.length === c.columns.length && row.cells.every(([, v]) => v === '#CYCLE') && row.calls.length === 0;
}

export const size = (c: Case): [number, number, number] => [
  c.columns.length,
  c.columns.reduce((sum, col) => sum + col.deps.length, 0),
  c.columns.filter((col) => col.own !== null || typeof col.outcome === 'string').length,
];

/** True when `a` is a smaller input than `b`: fewer columns, then fewer edges, then fewer errors. */
export const smaller = (a: Case, b: Case): boolean => {
  const x = size(a);
  const y = size(b);

  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i];

  return false;
};
