# ADR 0030: Commit to the Foldkit port

Date: 2026-11-03. Status: accepted by the operator. Topic: `effect-folio-foldkit-frontend`. Amends ADR 0023. ADR 0018 keeps its goal of zero React.

## Context

- ADR 0023 asks for a measured decision after one heavy feature. Two calibrations ran on branch `foldkit-heroui-proof`: the quick switcher and the data grid. ADR 0023 holds their measurements.
- Both ran under the estimate. The estimate for zero React is now about 230–500 agent hours, with low confidence. The rest of tables, editor chrome and the board are unmeasured.
- One merge of `main` into the branch needed three repair rounds of tests.

## Options

1. Commit to the port, tables next, and slow React work on `main`.
2. Finish tables only, then decide at the ADR 0023 checkpoint.
3. Stop, and keep the branch as evidence.

## Choice

Option 1. The order is tables, then shell, then screens, with the board last.

## Consequences

- Future work: finish tables to parity on the ordinary table route, and remove `react-datasheet-grid`.
- The operator froze all React UI work on `main` until the port ends (2026-11-03). `AGENTS.md` on `main` records the freeze.
- Future work: the seven open board decisions go to the operator before the board stage.
- The branch policy in ADR 0023 item 7 stays until the operator changes it: the work does not merge into `main` while it is a spike.
- ADR 0023's fallback stays open if a later stage breaks the estimate: React with effect-tca-style reducers.
