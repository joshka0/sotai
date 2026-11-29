# Task reminder gate report

Date: 2026-11-04. Product baseline: `bfda7abbca0934abf810b4691ad3698db217f602`.
Authority: ADRs 0018, 0030 and 0031; reminder design and failure list at `bfda7abb`.
Only `e2e/task-reminders/` is added. No product, shared, UI, migration, hand-off or changelog file is changed. No agent was launched. No push was made.

## Result

All 28 failure rows have named checks. The 54 acceptance checks are RED for product reasons. The six fixture controls pass. There are zero harness errors. The command exits 1, as a RED gate must.

| Group | PASS | RED | HARNESS_ERROR |
| --- | ---: | ---: | ---: |
| Fixture controls | 6 | 0 | 0 |
| Acceptance checks | 0 | 54 | 0 |

52 acceptance checks stop at the missing `public.task_reminders` migration. Their scenario bodies do not execute. These establish one missing prerequisite, not 52 independent behavioral defects. C01 and C02 each start a real server with invalid configuration; both servers listen, so both checks fail.

[Results receipt](artifacts/1793792401002-54546/results.json), [per-check report](artifacts/1793792401002-54546/REPORT.md), [fixture control evidence](artifacts/1793792401002-54546/fixture-controls.json), [HTTP fixture evidence](artifacts/1793792401002-54546/fixture-http.json).
[Failure row map](COVERAGE.md). Each check also has a service receipt in the run folder. Empty service receipts are expected on this baseline.

## Exact commands

```sh
TASK_GATE_PORT_OFFSET=17000 node ./node_modules/tsx/dist/cli.mjs e2e/task-reminders/run.ts
node_modules/.bin/tsrs -p e2e/task-reminders/tsconfig.json --noEmit
node --check e2e/task-reminders/clock.mjs
```

`tsrs` and the preload syntax check exit 0. The compiler is `0.14.0-ts7.1.0-dev.20260929`. The run records its Node version, source identity, input hashes, Compose project and owned server PIDs. Every recorded input hash matched the final input when audited.

No package was installed. The existing sibling dependency tree was reused through temporary symlinks. Its lockfile matches this worktree. The symlinks are removed after verification.

## Fixture controls

- O02 uses two real PostgreSQL sessions. The second cannot take the held advisory lock and can take it after release. Three invalid lock snapshots fail the same lock assertion used by the acceptance check.
- W02 accepts a valid pending retry. Five bad transitions fail: changed event id, premature delivery, absent attempt increment, settlement timestamp and absent backoff.
- W08 verifies an independently signed valid event token. Eight bad claim or signature cases fail: type, audience, expiry, lifetime, subject, run, scope and signature.
- The fake service exercises delivered, no_chat, retry, 5xx, missing result and timeout modes. It supports per-event results and named response holds. A duplicate active event id fails its overlap assertion.
- The clock control checks JavaScript time, SQL time and an existing timestamp default before and at 09:00 in Helsinki.
- HTTP controls prove signup, user grants, one allowed read, one denied read, indexed front matter and preserved malformed due values through the real server.

## Assumptions and chosen readings

[CONTRACT.md](CONTRACT.md) names every assumed product entry point, environment variable, table and column. It also names every gate-only clock variable, fixture relation and preload operation. No clock setting or test route is added to product code.

The gate-only preload controls `Date` and redirects SQL `now()` and `CURRENT_TIMESTAMP` to the runner-owned `task_gate.now()` function. That function reads the disposable clock row, so defaults follow later time advances. The real scanner and worker intervals are fired through Node IPC. O02 and W05 use relation locks to force overlap; W06 kills only the recorded worker child; W11 pauses a committed claim or a service result.

The first retry delay is read as two minutes. The incremented attempt count is used in the exponent. The event audience is the service alone. Missing state is open. Repeated assignees share one page/user/date key. Empty done states is invalid; unset done states uses the default. The 60-second request timeout follows `bfda7abb`.

Existing YAML parsing turns an unquoted date into an ISO midnight-UTC string in the index. Fixture readiness checks that existing representation. The reminder checks still decide eligibility by the Helsinki date, with date-times on both sides of a UTC/local date boundary.

## Limits and integration work

Promise-based pg queries, the stated interval API and the claim SQL shape are explicit adapter assumptions. The timer adapter awaits returned job promises. If the product schedules void callbacks or uses another scheduler, adapt the gate before trusting behavioral results. Do not change product behavior solely to fit the adapter.

The absence of the outbox prevents runtime validation of the reminder scheduler, claims, leases, retry timing, JWTs, logs and W11-W13 interleavings. The positive fixture controls cannot replace those future product checks. No browser, built-container, deployment, live Teams, Bend or TLA+ result is claimed.

The agent service refusing run grants belongs to the agent-hub gate. This gate checks Folio events and Folio MCP refusal. The earlier setup attempts found a rejected signup username, an incorrect date representation in a fixture assertion and a clock-default defect in the gate. Those were corrected before this receipt.

## Cleanup

All three owned server processes stopped. The Compose project has no remaining containers, volumes or network. Root `data/` is absent. The receipt records `cleanupDone: true` and `dataAbsent: true`. Only the final requested receipts are retained. The parent owns this worktree and branch; no worktree was created or removed.

The first commit attempt hit the repository file-size hook. The checks were split by responsibility without changing their assertion bodies. This receipt is from the split files.
