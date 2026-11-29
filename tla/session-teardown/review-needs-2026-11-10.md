# Session teardown review requirements

Source head: `a653d32706c44b1891455b34b050d1c0f9906e54` (Foldkit main).
Decision: MODEL CHANGE. The model, source bindings, coverage and sync marker remain unchanged.
React `a94b764ed50dc1eee9baa8337903d66f9e5df812` has no session-teardown guard.

This document is a review brief. It is not a review or approval of a changed model.

## Source steps that need a spec decision

| Source step | Existing model boundary | Proposed spec diff for the independent reviewer |
| --- | --- | --- |
| `web/src/app/sidebar/page/importCommand.ts:41` captures the generation; `:54` registers work; `:58` awaits fetch; `:62` awaits body; `:59`, `:61`, `:63` reject stale completions. `web/src/app/offline/sessionWork.ts:19` tracks the complete promise; `:30` aborts and joins it. | `RetirementProgress.tla:20` starts generic offline work; `:43` settles it. `SessionTeardown` owns callback-generation safety. `MARKDOWN_IMPORT_WORK_SITE` still names deleted `web/src/app/import/MarkdownImportDialog.tsx:76`. | Map native import and both awaits to the correct generation and join barrier. Check whether existing generic work and callback steps suffice. Replace the deleted anchor only after this review. |
| `web/src/diagrams/native/acceptedWrites.ts:154` retires accepted board edits; `:159` registers discard; `:160` retains asynchronous work; `:169` and `:170` await text resources; `:183` commits; `:191` closes editor and room, then unregisters. | `RetirementProgress.tla:12` selects one editor or headless document. `:52` settles close; `:72` recognizes document/widget failure. No retained board-write registry exists. | Represent a board owner, pending accepted writes, retained recovery, and unregister after close. Preserve failed work until successful retention or an explicit selected discard. |
| `web/src/app/fk/session/resources.ts:174` separates retiring board work from other volatile pages; `:177` selects stored pages; `:180` attempts stored-page sync; `:188` rejects release while board work remains. | `RetirementProgress.tla:68` joins cleanup; `:72` selects failure; `:76` completes release. | Separate stored-page retention from retained board work. Forbid successful release and admission while selected work remains unresolved. |
| `web/src/app/offline/retirementWork.ts:39` selects matching page IDs and invokes synchronous discard callbacks at `:44`. `web/src/app/offline/retirementRecovery.ts:40` then joins offline closures, dirty writes and persistence, in order at `:43`, `:44`, `:45`. | `RetirementProgress.tla:7` has a generic discard work kind. `:20` starts it only while active; `:94` retries failed retirement without a selected recovery-discard phase. | Add selected recovery discard during failed retirement, callback effects, and a separate asynchronous closure barrier. The callbacks are synchronous; the subsequent closure waits are asynchronous. |
| `web/src/app/fk/root/ReactIsland.tsx:183` checks recovery generation before discard; `:195` starts the closure barrier; `:196` waits; `:185` checks generation again before `:186` discards stored pages and `:189` or `:192` requests retry/logout. | `RetirementProgress.tla:94` retries; `:102` reloads; `:105` admits. Its single retiring generation has no old discard completion delivered to a successor. | Keep generation/phase identity across the recovery await. Separate discard start, barrier completion, guarded result and retry. Exercise stale completion after generation replacement. |

## Review acceptance requirements

- A reviewer from a different model family checks the proposed formalization against intent and these exact source steps.
- Read `source-review-2026-11-09.md`, `source-review.md`, `README.md`, `source-bindings.json`, and the verify skill.
- Preserve the five models, 27 invariants, four temporal properties, ten witnesses and 42 mutants.
- Preserve existing bounds and fairness. State every added bound; assume no fair user retry or successful storage.
- Keep observer timeout distinct from physical settlement. Keep physical release single flight.
- Add witnesses for retained board work, selected discard, closure completion, and stale recovery completion.
- Add mutants for early retry/admission, dropped board work, skipped closure joins, and wrong-generation completion.
- Do not count a tool error, timeout, deadlock or unrelated violation as a caught mutant.
- Keep explicit discard scope and recoverable bytes separate from confirmed storage and successor admission.
- Follow native import delivery through `web/src/app/sidebar/page/updateImport.ts:78` and its outer generation/lifetime gates.
- Audit all changed covered product paths. Representative anchors do not replace the complete call graph review.
- Refresh site metadata only after the changed model receives that independent review and passes its full gate.

## Current limit

The source guard fails before it can certify current source because the named import file is missing.
A TLC pass for the old model cannot certify the new board and recovery lifetimes.
No new model, property, mutant, binding or sync marker is authored by this lane.
