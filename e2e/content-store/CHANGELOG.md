# Content gate changelog

## 2026-10-23

- Apply the greenfield decision at `36de03f`: remove all I1 and I2 scenarios
  and the draft Git import harness. Keep I3 unchanged.
- Remove I1-only fixture state. Keep the real valid-SHA control and the
  existing B2 canvas fixture. Exclude I1/I2 from active-item registration.
- Run only `--only I`: one RED on `.git`, zero harness errors. Preserve
  earlier reports and record the current command, source and cleanup.

## 2026-10-22

- Add `gate:content-store` with real HTTP, MCP and Yjs clients, private
  Postgres/Redis, file and database observations, and real process,
  permission and database faults.
- Keep all 36 frozen items and thresholds. Record prerequisite, parked,
  budget and harness results separately from behavioral assertions.
- Add per-kind legacy startup checks, canvas public-read coverage and
  explicit delete/version restore permission cases. Check a durable flush
  before poisoning the trash file.
- Keep a strict full-suite failure allowance and a runtime-error receipt.
- Record baseline failures, unmet W2/S1 named-failure self-checks, unresolved
  contracts and regression limits in the author report and hand-off.

### Coordinator amendment follow-up

- Merge `c420d36` and align schema, history, metadata reads, relinks,
  structured writers, restore identity and etag retry with its answers.
- Add a real valid-SHA history control. Keep I2 parked and remove the
  process-absence check from I3.
- Split content and regression invocations. Narrow R3 to existing E2E sources.
- Preserve the original baseline. Record only focused harness checks on the
  unfinished merged tree, with exact observer snapshots and remaining limits.
