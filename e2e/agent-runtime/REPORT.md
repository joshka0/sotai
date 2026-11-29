# Agent runtime gate report

Date: 2026-11-03. Baseline: `c361895335c022567869a651bd5593b52a2ccefc`.
Branch: `feat/agent-runtime`. Product and design files are unchanged.

The gate runs 97 product checks: **9 PASS, 88 RED**. Its fixture self-check also
passes. The final receipt has **10 PASS, 88 RED, 0 HARNESS_ERROR**.
All 16 new failure rows are RED for the expected absent-feature behavior.

## Commands and results

| Command | Exit | Result |
| --- | --- | --- |
| `node_modules/.bin/tsrs -p e2e/agent-runtime/tsconfig.json --noEmit` | 0 | Gate typecheck passes. |
| `node_modules/.bin/tsrs -p e2e/assistant-bedrock/tsconfig.json --noEmit` | 0 | Shared fixture and assertion extraction typechecks. |
| `npm run typecheck` | 0 | Repository typecheck passes after the authorized HeroUI copy. |
| `BEDROCK_GATE_PORT_OFFSET=12000 node_modules/.bin/tsx e2e/agent-runtime/run.ts --capture-tools` | 0 | Real baseline tool capture and fixture controls pass. |
| `BEDROCK_GATE_PORT_OFFSET=12000 node_modules/.bin/tsx e2e/agent-runtime/run.ts` | 1 | Expected feature-absent RED baseline. |

The initial `npm ci` package lacks HeroUI Pro exports. The first full typecheck
fails in existing web files. Copying the supplied `@heroui-pro/react` package from
the integration worktree fixes that dependency issue. The source worktree was
read-only. No package manifest or lockfile changed. No other package was installed.

## New-row results

| Row | Result | Observed reason |
| --- | --- | --- |
| G01 | RED | Admin selection of `agent` returns 400; active-grant checks cannot start. |
| G02 | RED | Admin selection of `agent` returns 400; signed valid-key control cannot start. |
| G03 | RED | Admin selection of `agent` returns 400. |
| G04 | RED | Admin selection of `agent` returns 400. |
| G05 | RED | Admin selection of `agent` returns 400. |
| G06 | RED | Admin selection of `agent` returns 400. |
| G07 | RED | Admin selection of `agent` returns 400. |
| G08 | RED | `GET /.well-known/jwks.json` returns 404. |
| R01 | RED | Admin selection of `agent` returns 400. |
| R02 | RED | Admin selection of `agent` returns 400. |
| R03 | RED | Admin selection of `agent` returns 400. |
| R04 | RED | Admin selection of `agent` returns 400. |
| R05 | RED | Admin selection of `agent` returns 400. |
| S01 | RED | The configured positive control cannot select `agent`; it returns 400. |
| S02 | RED | Stored `cursor` remains selected after restart. |
| S03 | RED | `PUT /api/assistant/settings/key` still exists and returns 409. |

The selection failures are product prerequisites, not evidence of individual
JWT, access, cancellation or stream defects. The later assertions are authored
but unreached. S02 stops at the Cursor failure; its Bedrock scenario is not reached.
S03 stops at the first legacy route; import observations remain in its raw receipt.

## Parity results

These product checks already pass:

- P01: default Off.
- P02: signed-in and public Off refusal despite the environment key.
- P03.runs and P03.stream: both stale start paths.
- P04: the admin Off path.
- P11.cookies and P11.tokens: cookie, PAT and OAuth admin boundaries.
- P12: demo refusal.
- P13: unreadable stored policy refuses safely.

The remaining 70 P/A/U/L checks are RED at the missing `agent` selector.
R11.body and R11.tools add two RED budget checks at that same prerequisite.
The new G/R/S checks add 16 RED results. [results.json](results.json) records every
check's ID, name, result, failure, command, source hashes and cleanup state.
[COVERAGE.md](COVERAGE.md) maps every design row to its owner or exclusion.

## Files

| Files | Purpose |
| --- | --- |
| `run.ts`, `gate.ts`, `isolate.mjs`, `tsconfig.json` | Disposable real-server runner, observations and egress guard. |
| `fake.ts`, `self-check.ts` | Scripted service, real MCP bearer forwarding and independent fixture controls. |
| `grants.ts`, `roundtrip.ts` | One owner for each new G/R/S row. |
| `parity.ts`, `policy.ts`, `access.ts`, `streams.ts`, `public.ts`, `extended.ts` | Runtime-neutral signed-in/public parity through real HTTP and MCP. |
| `tool-contract.json` | Frozen real assistant schemas: 18 Ask, 37 Agent, 17 public Ask tools. |
| `assistant-bedrock/boundaries.ts` | Fourteen shared HTTP checks extracted without weakening assertions. |
| `assistant-bedrock/{policy,access,gate,stack}.ts` | Shared registration, provider counter and configurable test stack. |
| `README.md`, `CONTRACT.md`, `COVERAGE.md`, `REPORT.md`, `results.json` | Reproduction, scope, row map and baseline evidence. |

## Decisions and gaps

The coordinator resolved the initial design mismatches before product work:

- HKDF-SHA256 derives the Ed25519 seed with domain separation; the public-key hash is the kid.
- The service sends four event types; Folio derives status.
- Tool step IDs start running and cannot restart after done/error. Reasoning may arrive complete.
- Folio owns 64 MCP tool calls per grant. The service owns model and token budgets.
- The request carries model/token limits. Removed provider model/key/region cases are out of scope.

P09 and P16 are excluded because their controls are removed. P14 is covered by
S03's route/import removal check. Raw model frames, duplicate model tool-use IDs,
model ordering and token enforcement belong to the service. R11.body checks the
limits Folio sends. No simulated model implements those budgets for Folio.

The row map also states these limits:

- Analytics exposes owner/conversation/space/page, but no run ID for exact report-link inspection.
- U08 tests a disabled public visitor, not deletion of the system row.
- A27 retains the old eleven-tool admin matrix; the old excluded admin tools remain excluded.
- L07 tests real MCP error results, not every throw/no-text service variant.
- L13 checks empty/whitespace completion. Semantic narration has no distinct service event.
- L15 uses the authoritative tool-call boundary with reads; it does not replay 65 writes.
- S02 tests stale selection at restart, not a populated old deployment migration.

No browser, built-container, live model, Microsoft endpoint, deployment, formal
proof or full test-suite result is claimed. No product implementation was written.

## Receipts and cleanup

The final raw receipt is `artifacts/1793718987826-10912/results.json`.
The successful tool capture is `artifacts/1793717425909-79151/results.json`.
Both record `cleanupDone:true` and `dataAbsent:true`. The runner verifies absence
of its containers, volumes and network. The provided worktree and branch remain
for the coordinator. Nothing was pushed.

Earlier authoring attempts remain in the ignored artifact folders. They found an
HTTP GET self-check bug, an unconnected capture database client, and an overly
strict independent-case filter. A later rerun found unrelated HTTP listener probes
counted as service runs. The fake now routes only the protocol endpoint and
records other requests separately. All fixture faults are fixed. The final full
run has no harness errors. The interrupted capture's recorded processes and
private Compose project were removed before retrying.
