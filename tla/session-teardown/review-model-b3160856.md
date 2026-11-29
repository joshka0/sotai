# Session teardown review correction

Source merge head: `b316085635c7e3086d3b0743f84dd03e2b3396c5`.
Reviewed author head: `c9fc887604e285805ea8b9868c2dfeda7277d1a9`.
Current main merged: `d60680d560` (MR !155, star and icon undo).
Review: cross-family findings on MR !158 (pre-OSS review note, not published).
The prior packet is [review-model-1cbc787e.md](review-model-1cbc787e.md).
The review correction changes verification only. The accepted freeze below records the later marker and merge approval.

## Findings and corrections

| Finding | Source fact | Model correction | New exact checks |
| --- | --- | --- | --- |
| 1. Conflict deletion is absent | `acceptedWrites.ts:250-253` reports unsupported gesture preparation; `:264-269` reports skipped gesture commit before deletion. | `BoardCommit` adds `conflicted`, records the key and report, then completes work. `BoardWorkAccounted` accepts reported conflicts and requires every conflict report. | `board-conflict-reported` reaches `NeverReportBoardConflict`; `board-conflict-unreported` violates `BoardWorkAccounted`. |
| 2. Rejected discard cannot restart | `ReactIsland.tsx:117-120` clears busy on rejection; `retirementRecovery.ts:40-47` retries the closure waits. | Terminal discard states can start another selection. Each observed failure resets a two-attempt counter. Each discard clears its own joins, snapshots and retry-sent observation. Selected history accumulates. | `recovery-second-discard-joined` reaches `NeverJoinSecondDiscard`; `discard-second-skip-barrier` violates unchanged `RecoveryRetryJoinsClosures`. |
| 3. Import delivery anchor is stale | Source bindings locate `sidebarUpdate.ts:140`. | Correct the documentation anchor from 107 to 140. | Source guard must report no missing binding site; held marker still returns 2. |

The missing-report mutant keeps conflict deletion and removes only the report.
The second-barrier mutant skips the barrier only when one discard already ran in the same failure.
Its first discard must terminate before the second starts. The witness trace shows rejection, then three fresh joins.
Failed board work remains in pending or memory. Written work keeps its existing document-retention contract.
Reported conflicts are an accounted domain outcome, not a coverage exclusion or a durable-write claim.
The conflict witness also reaches empty pending and memory sets, so the new accounting term is exercised.

## Bounds and preserved obligations

- Preserve five original roots, the helper, all nine positives and every existing configuration domain.
- Preserve all 43 safety obligations, four temporal properties, fairness and earlier reachability predicates.
- Preserve the original 23 witnesses and 65 mutants; add two witnesses and two mutants.
- Expand one discard per execution to at most two discards per observed failure.
- Keep ordinary physical retry cycles unbounded. Add no fair user retry or discard assumption.
- Preserve `RecoveryRetryJoinsClosures` exactly; its observations now belong to the current discard.
- Model one accepted edit per board. Gestures use the same readiness over-approximation as text.
- Unsupported preparation and skipped commit share one conflict outcome; payloads and gesture batches remain unmodeled.

The governing records are ADR 0018, `docs/foldkit/stage3-design.md`,
`docs/foldkit/stage3a2-failures.md`, `native-retirement-failure-list.md`,
`native-retirement-bounds.md` and the earlier native review packet.
Git blame identifies `451726c86e4` as the source of both missing branches.
Commit `a609d91f90` governs the preserved transition-derived persistence observations.
The review explains these changes; no unknown product behavior requires a redesign.
The brief forbids delegation. This author uses no investigator or test-author agents.
No tracker or error-service query is needed for these source-confirmed formalization gaps.

## Verification

The pre-edit `discard-early-retry` pilot exits 12 on `RecoveryRetryJoinsClosures`.
All four new directed pilots exit 12 on their exact named invariant.
The second-discard witness reaches a rejected first barrier, a second selection,
and offline, dirty and persistence joins before `RecoveryRetry`.

The full serial gate passes all 101 TLC cases and the native source mutant.
Lint passes. Typecheck passes after the installed licensed HeroUI postinstall.
The first typecheck failure remains recorded as incomplete dependency setup.
The source marker remains `e4b087a84957f5bda50fdee53fa530562c16fdbd`.
Exit 2 is required while the marker is held. Independent review and accepted metadata remain pending.
No production-container execution, shipped trace replay, browser check or product acceptance is claimed.
The legacy React build has no session-teardown model and needs no corresponding change.

## Final receipt

The receipt is `receipts/review-fixes/README.md`.

| Check | Final result |
| --- | --- |
| Full gate | Exit 2, solely for the deliberately held source marker. |
| Positives | 9/9 pass with exit 0 and complete temporal checks. |
| Witnesses | 25/25 reach their exact named negated invariant, exit 12. |
| Invariant mutants | 62/62 fail their exact named invariant, exit 12. |
| Temporal mutants | 5/5 fail their sole named temporal property, exit 13. |
| Native source mutant | 16 positive passes, eight exact stale-response assertion failures, eight passing controls. |
| Lint | Exit 0; 9,859 baseline findings. |
| Typecheck | Initial exit 2 for absent generated HeroUI modules; licensed postinstall and rerun exit 0. |
| Input hashes | All 116 match the final verification tree. |

Both new mutants fail their named obligation in the full gate.
Both new witnesses reach their exact condition in the same full gate.
The passing second-discard witness shows rejected state 20, a second selection
at state 21, all three joins at states 24–28, and retry at state 30.
`RecoveryRetryJoinsClosures` holds in every positive configuration, including the second barrier.
The conflict witness reaches empty pending and memory sets with a report.
The missing-report mutant fails even while retained memory remains.

The archive preserves exact inputs and logs. TLC temporary state databases are omitted.
The initial typecheck failure, licensed setup repair and passing rerun remain separately recorded.
No invariant, fairness clause, old configured domain, witness or mutant is removed.
No product fix or gate weakening is needed. Source acceptance remains with the parent.

## Accepted freeze (2026-11-16)

The operator approves freeze in session `b66ba499-0a72-40a8-b4d6-5fa6868d3180`,
turn 739, after the turn 738 recommendation to freeze MR !158.
The author reads the operator's words directly before applying the marker.
This approval supersedes the pending-source status and merge hold above.

The second cross-family review on MR !158 (pre-OSS review note)
is CLEAN for formalization at `1800ffcc22`.
The independent native run on MR !158 (pre-OSS review note)
passes after dependency setup.

Current main `6749ac5f3ac7863e8e5383b161775af724875add` merges at
`a41e2c6ba3fdc571015f2b0cf2d819a75b3f6d89`. Its only new file change since the
reviewed author head is the expected-principal verification skill.
No covered product path changes. The earlier packet maps MR !156's response
guard, MR !157's ownership note and every prior covered change.
No product code, model, bound, invariant, fairness, witness or mutant changes.

The binding inventory adds both conflict-report branches at
`acceptedWrites.ts:252,266`, including pending removal at `:253,269`, and
`ReactIsland.tsx:117-120` for the discard busy latch. These three anchors cover
the two reviewed behaviors. The strict guard requires all 88 source sites.
The Added native sites table uses current BOARD locations.
The source marker names the merged head above. A full exit-0 receipt is required.

## Freeze gate receipt

`receipts/freeze-2026-11-16/README.md` records the final exit-0 run.
All nine positives pass with complete temporal checks. All 25 witnesses reach
their named condition. All 67 mutants fail their exact obligation: 62 invariant
failures and five temporal failures. The page-agent source mutant exits 0 after
16 positive passes, eight exact stale-response failures and eight passing controls.
Lint and typecheck exit 0. All 116 input hashes match the captured inputs and
the current source. The full gate reports in sync with `a41e2c6ba3`.

Both dependency setup commands start below one-minute load 20 and exit 0.
The shared formal process probe is empty before the pilot and the full gate.
The one-case pilot passes before the complete run. TLC retains one worker,
one active processor, Serial GC, the pinned jar digest and its 1536 MiB heap.
No production-container replay, browser check or product acceptance is claimed.
