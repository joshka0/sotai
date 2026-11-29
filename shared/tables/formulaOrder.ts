/**
 * Evaluation order and errors of the formula columns of one table. No I/O.
 * formula-order/Kernel.bend is the proven model of this file, and
 * e2e/formula-order compares the two on generated graphs.
 */
export const FORMULA_ERRORS = ['#ERROR', '#REF', '#CYCLE', '#UNSUPPORTED', '#BUDGET', '#NO_ACCESS', '#TOO_DEEP'] as const;

export type FormulaError = (typeof FORMULA_ERRORS)[number];

const ERROR_SET: ReadonlySet<unknown> = new Set(FORMULA_ERRORS);

export const isFormulaError = (value: unknown): value is FormulaError => ERROR_SET.has(value);

export interface PlanInput {
  id: string;
  /** Formula columns of this table that this column reads: listed, without duplicates, and possibly itself. */
  deps: readonly string[];
  ownError: FormulaError | null;
}

export interface PlanColumn {
  id: string;
  deps: readonly string[];
  fixedError: FormulaError | null;
}

/** The columns each column reaches by one or more dependency steps. */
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

/**
 * The columns in evaluation order, repeatedly the first ready one in table order.
 * A column is ready when every dependency not on its own loop is placed.
 * A column on a loop has fixedError #CYCLE, whatever its own error. Any other column keeps its own error.
 */
export function planColumns(columns: readonly PlanInput[]): PlanColumn[] {
  const reach = reachability(columns);
  const reaches = (from: string, to: string) => reach.get(from)?.has(to) ?? false;
  const placed = new Set<string>();
  const plan: PlanColumn[] = [];

  while (plan.length < columns.length) {
    const next = columns.find((column) => !placed.has(column.id)
      && column.deps.every((dep) => placed.has(dep) || (reaches(column.id, dep) && reaches(dep, column.id))));

    if (!next) throw new Error('planColumns: a column names a dependency that is not listed');
    placed.add(next.id);
    plan.push({ id: next.id, deps: next.deps, fixedError: reaches(next.id, next.id) ? '#CYCLE' : next.ownError });
  }

  return plan;
}

/**
 * One row's result per column, in plan order. A fixed error wins, then the first failing dependency in `deps` order.
 * `evaluate` runs at most once per column, only when neither applies, and `computed` holds every column placed before it.
 */
export function cellOutcomes<V>(
  plan: readonly PlanColumn[],
  evaluate: (id: string, computed: ReadonlyMap<string, V | FormulaError>) => V | FormulaError,
): Map<string, V | FormulaError> {
  const computed = new Map<string, V | FormulaError>();

  for (const { id, deps, fixedError } of plan) {
    const failedDep = fixedError ?? deps.map((dep) => computed.get(dep)).find(isFormulaError);
    computed.set(id, failedDep ?? evaluate(id, computed));
  }

  return computed;
}
