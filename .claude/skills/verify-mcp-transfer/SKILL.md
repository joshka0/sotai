---
name: verify-mcp-transfer
description: Check MCP transfer ordering, concurrency, mutants and source bindings.
---

# Verify MCP transfer

## Complete source rebind, 2026-11-16

Reviewed product and sync: `9c964432528c6d4c8f29e6c135337d405d5c7f1b`.
The source review
classifies all 1,097 covered changes since `6b410ecf`: 477 equal-AST files,
1,040 files with no modeled effect and 57 covered by existing actions.
The checked production import graph and each test diff's imports and test
declarations support the test-only classifications. Every covered path stays
in the source guard. The action map now names current credential admission,
OAuth registration, Entra delegated staging, sync and confirmed COMMIT sites.
Migration 081 admits Entra delegated upload identities. No new model behavior
or product bug was found; no freeze is parked. All six modules, eleven
instances, 62 TLC mutants, four source mutants, 28 expected values, bindings
and bounds remain unchanged. The full checker exits 0 and reports `in sync with 9c96443252`: all eleven
instances pass, all 62 TLC mutants and four source mutants are caught.

## Historical advisory-key review at c956f66d

Reviewed source: `c956f66d10ce38ad6575700bcb0e9199849cf178`.
The advisory review
covers all seven PostgreSQL advisory acquisition sites and their eight key
users. The other-namespace binding now reads authorization, reminders and
Entra declarations. It preserves every frozen expected value. Four source
mutants alias reminders or Entra to an MCP namespace in a private source copy.
The full checker and its `mutants` mode require these faults to be caught.
The six model modules, eleven configurations, 62 TLC mutants, invariants and
bounds remain unchanged. The reviewed new users need no MCP lock step.

This is a binding update, not a complete source rebind. The 1091-file covered
refinement audit is incomplete. An Entra delegated MCP caller reaches upload
staging, but its credential kind violates migration 061's constraint.
The SQL reproduction uses unchanged main and fails with SQLSTATE 23514;
PAT and OAuth controls pass. Product code is unchanged. The parent assigned
the migration fix to another slice and requested the old sync marker remain.
A full run must still exit 2 for covered-source drift. That result does not
satisfy source acceptance. Complete the broad review after the schema fix.

## Page index consistency source review

Reviewed source and sync: `4d850ccb6473c76f1b145aa7c5aa8167bd666a2a`
(branch `index-consistency`, ADR 0025 phase 2).
`tla/mcp-transfer/source-review-index-consistency.md` reviews the 120
covered files that change from `21c2431`. No transfer file changes. The
authorization transaction bumps `space_index_gen` before COMMIT and indexes
committed pages after it releases the queue; `publishAssetMetadata` notes a
space change instead of resolving links. The pool now times out a checkout
after 5 s, and shutdown destroys handed-out clients after its budget. No
model, property, mutant, bound, capture or expected value changes. Baseline
at `4d850cc`: 11 instances pass, all 62 mutants are caught, exit 2 for drift
only. The source binding passes at `4d850cc`. Receipts:
`tla/mcp-transfer/receipts/index-consistency-rebind/`.

## Tasks merge source review

Reviewed source and sync: `21c2431e4a294bc9742acec458c2b7fcc598e77f`.
`tla/mcp-transfer/source-review-tasks.md` classifies the 34 covered files
that change from `0386796`. `mcpRoutes.ts` now wraps the MCP request in
`runAsSaver`, an async-context value for task notices. The body limit,
`transferCaller` and the transfer actions are unchanged. No model, property,
mutant, bound, capture or expected value changes. Baseline at `21c2431`:
11 instances pass, all 62 mutants are caught, exit 2 for drift only.
Receipts: `tla/mcp-transfer/receipts/tasks-rebind/`.

## Release merge source review

Reviewed source: `0386796cbe8addbe667996fd99f0d087bbbc29c9`.
`tla/release-0386796-source-review.md` maps the merged writers to the
existing actions. The migration moved to `061_content_ingest.sql`; the
three binding paths follow that move. All frozen captures and expected
values remain. The retained baseline passes eleven instances and catches
all 62 mutants, then exits 2 for source drift. No model, property, mutant
or bound changes. The release receipts record the synchronized rerun.

Run `bash tla/mcp-transfer/check.sh` from the repository root. The script uses
TLC 1.7.4 with a checked digest and one worker. It checks every instance,
then every mutant, then the source binding. Logs go to `tla/mcp-transfer/.run/`.
A whole-checker `.run.lock` refuses concurrent invocations before any scratch
copy. Each TLC JVM also uses a private `java.io.tmpdir`.

- Exit 0: all instances pass and all mutants are caught. With a pending sync,
  this can mean design mode only. The acceptance gate requires the separate
  line `in sync with <commit>`.
- Exit 1: a property, mutant, tool or binding check failed.
- Exit 2: covered code changed since the sync commit, or a binding is
  missing.

Read [the model report](../../../tla/mcp-transfer/README.md) for bounds,
properties, assumptions and the composition with the existing models.
Read the formal evidence contract in `e2e/content-ingest-mcp/CONTRACT.md`
and the approved design in `docs/design/content-ingest-mcp-transfer.md`.

## Fix round 3 source review

Reviewed source and sync: `628c348472424762efff4fe4ed85726a57d22285`.
`source-review-628c348.md` follows import admission through `withinDeadline`.
The source-order binding checks that the helper runs work inside the existing
authorization transaction. All object stores remain before admission.
Path selection stays within metadata publication's transaction.
All nine model modules and 120 configurations across the three checks are
byte-identical. Every property, mutant and bound remains. The unchanged
transfer baseline passes all 11 instances and catches all 62 mutants, then
exits 2 for source drift. The updated source binding passes all 28 frozen
values; three deliberate order faults are rejected. Sync advances after that
complete model pass and source supplement. The full synchronized run exits 0
and reports in sync with `628c348`: all 11 instances pass and all 62 mutants
are caught. Exact inputs and raw logs are retained.
Receipts: `tla/mcp-transfer/receipts/628c348-rebind-3/`.
Import deadlines, parsing and URL identity remain outside the state spaces.

## Fix round 2 source review

Reviewed product: `6a1d61a189e0a6d78502035b129530ef319a7201`.
`source-review-cf0b5c0.md` maps the split publisher and every changed dependency.
`MetadataAfterStore` checks the current finalizer's successful store call.
`MetadataReleasesSnapshot` checks the post-store metadata and fence phases.
Both have mandatory mutants. Every old property, mutant and bound remains.
The full checker requires 11 source instances and 62 mutants.
The updated attempt hit concurrent scratch corruption from the native gate.
It is invalidated. The clean rerun passes all 11 instances and catches all 62
mutants, then exits 2 for source drift. Sync now advances to the final reviewed
product. The full synchronized rerun exits 0 with `in sync with 6a1d61a`: all
11 instances pass and all 62 mutants are caught. The owning lock releases,
and scratch is removed after saving exact inputs and raw logs.
All 28 frozen value bindings and the new source-order checks pass separately.
Receipts: `tla/mcp-transfer/receipts/cf0b5c0-rebind-2/`.

## Historical content ingest review

`tla/mcp-transfer/source-review-f387c0a.md` reviews completion order, mode
serialization and the migration rename. `CurrentAuthority` already includes
mode; the added `mode-change-outside-queue` mutant breaks that guarantee.
All 59 earlier mutants, every property and every bound remain. The binding
script checks the second abort before the first snapshot read and verifies
that mode changes use the publication queue.

## Source binding

The transfer code has source bindings. `bindings.json` reads frozen limits,
the probe window and the lock order from tracked product literals. The other
advisory namespace list derives from all three reviewed declarations.
The frozen expected values stay unchanged. The
[action-to-code map](../../../tla/mcp-transfer/README.md#action-to-code-map)
names the exact function and SQL transaction of each model action, and the
[source refinement](../../../tla/mcp-transfer/README.md#source-refinement-2026-10-27)
records the reviewed findings and decisions.

When covered code changes:

1. Read the changed protocol against the models and the action-to-code map.
   Update the map and the bindings in the same verification commit.
2. Do not add unused product constants to satisfy a binding. If the code has
   no literal, bind a source-derived check of the actual behavior.
3. Set the sync commit below to the reviewed product commit.
4. Run the script again. Require exit 0 and `in sync with <commit>`.

The bound guard checks tracked diffs and untracked files under coverage
against the sync commit. Coverage stays broad: any change under `server`,
`shared` or `db` needs a new review.

The checker reads the production values and compares them to the frozen
contract. Model counts and clock ticks are reduced as described in the report;
they are not a claim to enumerate all 10,000 retained records or file bytes.
A sync commit is a reviewed refinement claim. A green source diff cannot
establish that claim by itself.

Sync commit: `b7021ddf7b8deff813f7eaf3f91a408d68947410`

Re-pinned 2026-11-27 to the first public commit by owner decision. The bound code there is the code at the earlier private sync commit, renamed to Sotai, plus any change made between that commit and the public release; those changes were not re-reviewed against the model.

<!-- coverage:start -->
- `server`
- `shared`
- `db`
- `package.json`
- `package-lock.json`
- `docs/design/content-ingest-mcp-transfer.md`
- `e2e/content-ingest-mcp/CONTRACT.md`
<!-- coverage:end -->
