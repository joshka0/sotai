---
name: verify-session-teardown
description: Check Foldkit session retirement safety and liveness, recovery, cache and invite races, and retention with TLC, mutants, and a source sync guard.
---

# Verify session teardown

Use this skill when you change the stage 3A2 session owner, an authenticated
callback, private resource disposal, or offline engine startup and shutdown.

Run from the repository root:

```sh
bash tla/session-teardown/check.sh
```

The script uses TLC 1.7.4 and checks its jar digest. Each JVM runs one worker,
one active processor, Serial GC and a 1536 MiB heap.
Check shared CPU and memory load first.
It acquires `.run.lock` before it copies inputs. Each JVM has its own temporary
directory. Logs and input hashes go to `tla/session-teardown/.run/`.

- Exit 0 means all nine positive configurations pass, all witnesses and mutants reach their
  named obligations, the page-agent source mutant is caught, and the reviewed source is in sync.
- Exit 1 means a model, mutant, witness, or tool failed.
- Exit 2 means the bounded model checks pass, but source binding is pending
  or stale. It is not product acceptance.

`bash tla/session-teardown/check.sh mutants` checks only the mutants. Its
exit 0 does not establish a model pass or a source binding.

## Current status

Claude cross-family review of `8cab3b65` / `e4b087a8` is CLEAN.
The coordinator authorizes this source binding and a fourth small native
positive profile. `MARKDOWN_IMPORT_WORK_SITE` now names the native import
promise registration in `importCommand.ts`.

The five original model roots remain. `RetirementNativeActions.tla` is a
helper with no `Init`, `Next` or `Spec`. Nine positive configurations include
four native profiles: board, import, stored-only, and board plus stored page.
All four native profiles check 24 safety invariants and three temporal
properties. The added board/stored profile has one key of each kind,
import off, and empty Workers and WorkKinds sets under Fault=none.

The suite keeps all 27 original invariant definitions, four temporal
properties, ten witnesses and 42 mutants. It adds 16 safety invariants,
15 witnesses and 25 mutants: 43 distinct safety invariants, four temporal
properties, 25 witnesses and 67 mutants in total. Five mutants require an
exact temporal counterexample (TLC exit 13). The other 62 require an exact
invariant failure (exit 12). Every witness requires its named negated
reachability invariant to fail. Full temporal checking uses `-lncheck final`.

All 54 original source-site identifiers remain required. The binding
refreshes 36 anchors and adds 34 sites: 88 source sites in total.
Read `tla/session-teardown/native-retirement-binding-sites.md` for every
refresh and addition. The broad coverage list and strict test exclusions
below remain unchanged.

Read `tla/session-teardown/native-retirement-review-packet.md` for the
source mapping, every added bound, the review corrections and reproduction
commands. The earlier call-graph reviews remain in `source-review.md`,
`merge-review.md`, `stage3b-fix-review.md`, `board-room-review.md` and
`board-portability-review.md`. The original counterexamples and receipts
remain preserved. A source-sync pass does not execute TypeScript or prove
runtime or product acceptance.

## Keep the model in step

1. Read `docs/foldkit/stage3-design.md` and `docs/foldkit/stage3a2-failures.md`.
2. Read every path which owns a generation, request stamp, private callback,
   teardown acknowledgement, query client, `/events` connection, or offline
   run. Include public error exceptions and all direct unauthorized emitters.
3. Map each action and each atomic step to the actual code. Record the review
   under `tla/session-teardown/`. Replace each named binding with `path:line`.
   Set `SOURCE_REVIEW` to the review file. One representative site does not
   replace the review of all emitters and consumers.
4. Check that retirement withdraws private outputs before later callbacks
   can publish. If the code splits that step, split the model. Do not assume
   a queued Foldkit message or Mount finalizer has already run.
5. Check that offline stop waits for requests, callbacks, persistence waits,
   handoff, headless room handles, and deferred restart sources. Cancellation
   must not count as a server acknowledgement or delete pending edits.
6. Preserve all invariants, temporal properties, bounds, witnesses, and mutants. If code can take
   a failing trace, report a product failure. If a trace is impossible, state
   the source fact and correct the model. Do not weaken the contract to pass.
7. Check shared CPU and memory load, then run the script. Preserve all five
   original model roots, the original 27 invariant definitions, four temporal
   properties, ten witnesses and 42 mutants. Keep the native instance and
   every added obligation listed above. A pending or stale binding must
   return 2 after the formal checks pass.
   Do not replace temporal checking with simulation, safety-only checks,
   a depth limit, or a state constraint. Never assume a user retry is fair.
8. Commit the reviewed product code. Set the sync marker to that full commit.
   Confirm that the coverage list includes all new and moved owners. Commit
   the verification update separately. Rerun and retain its exit-0 receipt.

The source guard checks tracked changes, staged changes, and untracked files
within coverage. It excludes file names matching `*.test.*`, `*.spec.*`, or
`acceptance.steps.*`; file or directory components starting with `testSupport`;
and files below any directory named `e2e`. These matches are case-sensitive.
The coordinator approved these exclusions because test-only changes cannot
change the modeled product behavior. Keep every other product path and the
strict comparison. Compare the index separately and disable rename folding
so an excluded new name cannot hide removal of product code. Parse Git paths
with null delimiters. A binding into an excluded test path must fail.
The exact additional support paths are `web/src/app/fk/network.steps.ts`,
`web/src/app/fk/root/scene.steps.ts`, `web/src/app/fk/root/testRoute.tsx`,
`web/src/app/fk/shell/retarget.steps.tsx`,
`web/src/app/fk/shell/native-runtime.steps.ts`, and
`web/src/app/public/PublicSiteView.testSupport.tsx`. Their importers are tests
or other test support. Keep `web/src/tables/fixtures.ts` covered because
product code imports it. A fixture-like name alone is not an exclusion.
It does not prove that the review is correct. It does not
extract or execute TypeScript. Independent runtime checks must exercise the
shipped composition and every applicable failure case.

## Provisional source coverage

The broad coverage below is deliberate while the module layout is unsettled.
During binding, record the full call graph before you change this list.
Source binding must not imply that all of the covered code is modeled.

Sync commit: `b7021ddf7b8deff813f7eaf3f91a408d68947410`

Re-pinned 2026-11-27 to the first public commit by owner decision. The bound code there is the code at the earlier private sync commit, renamed to Sotai, plus any change made between that commit and the public release; those changes were not re-reviewed against the model.

<!-- coverage:start -->
- `web/src`
- `shared/contracts.ts`
- `shared/contentIngest.ts`
- `shared/onboarding.ts`
- `package.json`
- `package-lock.json`
- `docs/foldkit/stage3-design.md`
- `docs/foldkit/stage3a2-failures.md`
<!-- coverage:end -->

## Target merge source review

See `tla/source-sync-target-merge-main-2026-11-10.md` for the reviewed covered changes. The modeled steps, bounds and obligations remain unchanged. Fresh guard receipts are required at this source head.

## Accepted source freeze (2026-11-16)

The current author packet is `tla/session-teardown/review-model-b3160856.md`.
The second cross-family review of `1800ffcc22` is CLEAN. The operator approved
freeze in session `b66ba499`, turn 739. The marker names the merged source head.
Both board conflict reports and the second-discard busy latch have required
anchors. The review correction adds reported board conflicts and a second
selected discard after a rejected barrier. Each failure permits at most two
discards. Every discard resets its join observations before the closure waits.
All earlier obligations, configuration bounds, fairness, witnesses and mutants remain.
The marker requires a fresh full gate with exit 0; it does not certify product acceptance.

## Page-agent response binding

`PAGE_AGENT_RESPONSE_GUARD_SITE` binds `pageAgent.ts` to `CallbackGuard` and
`QueryCallbacksAreCurrent`. The shared `response()` helper checks captured
generation and lifetime after `await settled()` for both `call` and `fillSecret`.
This binding belongs to session teardown, as agreed in MR !157.

The full gate also runs `check-source-mutant.py`. Install the repository's locked
dependencies first. It runs the existing main regression through Vitest's real
module transform: 16 positive cases must pass. The source plant removes the
captured generation and lifetime comparisons from the actual page-agent module.
Exactly eight stale session and screen cases must fail with the expected refusal
assertion; the other eight controls must pass. A skipped case, changed inventory,
tool failure or different assertion fails the gate. The compiled mutant emits both source hashes when it executes. The harness
parses that receipt from this run’s output; the product file stays unchanged. This is a native source
mutant in addition to the 67 TLA mutants. It is not a production-container replay.
`check.sh mutants` runs only the 67 TLA mutants.
