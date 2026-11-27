# Formula column order intent

This file records the rules for the order and the errors of formula columns in
one table, as the operator agreed them. The Bend kernel (`Kernel.bend`) and its
laws (`LAWS.bend`) are written from this file. A later section wins over an
earlier one. Design context: `docs/adr/0032-table-workbook.md`.

## 2026-11-05: first interview

### Native module

- Today the logic is in `shared/tables/formula.ts`: `inDependencyOrder` and the
  row loop in `computeFormulaRows`.
- The logic moves to a new exported unit, `shared/tables/formulaOrder.ts`, with
  no I/O. The frozen interface below names what it exports.

### Scope

- The model covers the formula columns of one table.
- It does not cover references between sheets, the sheet limit, the node budget,
  or the Bases expression language.
- The model treats the evaluation of one expression as an input: for each
  column, either a value or an evaluation error.

### Inputs

- A list of columns, in table order. Column ids are unique.
- Each column has a set of dependencies: the formula columns of this table that
  its expression reads. A dependency always names a column in the list. A column
  may list itself. The caller removes duplicates and every other name.
- Each column may have an own error, fixed for the whole column: `#ERROR`,
  `#REF` or `#UNSUPPORTED`. A column with an own error can still have
  dependencies.

### Rules

1. A column is on a loop when it can reach itself by following dependencies, in
   one or more steps. A column that lists itself is on a loop.
2. A column on a loop shows `#CYCLE`. This beats its own error and the errors of
   its dependencies.
3. A column not on a loop never gets `#CYCLE` from rule 2.
4. A column not on a loop with an own error shows that own error.
5. A column not on a loop with no own error, and with a failing dependency,
   shows the error of its first failing dependency, in the order of its
   dependency list. So a column that reads only loop columns shows `#CYCLE`.
6. A column not on a loop with no own error and no failing dependency shows its
   evaluation outcome. The outcome is a value or an evaluation error.
7. Evaluation order holds every column exactly once.
8. If a column is not on the same loop as a dependency, the dependency comes
   first in evaluation order. So a column computes only from dependencies that
   are already computed.
9. A column on a loop is never evaluated. A column with an own error is never
   evaluated. A column with a failing dependency is never evaluated.
10. The results depend only on the input. The same input gives the same result.

### What must never happen

- A column on a loop shows a value, or any error except `#CYCLE`.
- A column not on a loop and with no failing dependency shows `#CYCLE`.
- A column computes from a dependency that is not computed yet.
- The logic does not finish on any input.

### Known native defect

The current code breaks rule 2. In the graph `a→b, a→c, b→a, c→b`, it does not
mark `c` as on a loop. `c` is on a loop through `c→b→a→c`. An exhaustive check of
every graph on 4 columns found 1,636 of 65,536 graphs with a missed column. It
found no false loop and no order violation outside a loop. The native fix follows
the proof.

### Native interface (frozen with the kernel)

```ts
type FormulaError = '#ERROR' | '#REF' | '#CYCLE' | '#UNSUPPORTED' /* and others */;
interface PlanInput { id: string; deps: string[]; ownError: FormulaError | null }
interface PlanColumn { id: string; deps: string[]; fixedError: FormulaError | null }

// Rules 1 to 4, 7 and 8. fixedError is #CYCLE on a loop, else ownError.
function planColumns(columns: PlanInput[]): PlanColumn[];

// Rules 2 to 6 and 9, for one row. `evaluate` runs only when no error applies.
function cellOutcomes<V>(
  plan: PlanColumn[],
  evaluate: (id: string, computed: Map<string, V | FormulaError>) => V | FormulaError,
): Map<string, V | FormulaError>;
```

## 2026-11-05: spec author questions

- An evaluation error is `#ERROR`, `#UNSUPPORTED` or `#BUDGET`, never `#CYCLE`. Native `evaluationError` in `shared/tables/formula.ts` returns only these three.
- A value is opaque to the model. A formula value that is text equal to an error code is outside this model.
- Evaluation order is the first ready column in table order, repeated. A column is ready when every dependency not on its own loop is already placed. Native code implements this same order, so the differential test compares exact outputs.
- The laws state only rules 7 and 8 about order, and leave ties unconstrained.

## 2026-11-05: spec review

- `evaluate` runs at most once for each column in one row. A second call for one column breaks this rule.

## 2026-11-05: operator approval

- The operator approved the definitions and laws for freezing. A column not on a loop keeps its own error, even when it reads a loop.
