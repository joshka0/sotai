# Session teardown source audit, 2026-11-09

Decision: MODEL CHANGE. Keep the sync marker and source bindings unchanged.
The parent selected this classification on 2026-11-09.
This guard exists only on Foldkit main; React has no session-teardown model.

## Current source and model gaps

| Current code step | Existing model step | Mismatch |
| --- | --- | --- |
| `web/src/app/sidebar/page/importCommand.ts:41` captures the session; `:54` joins session work; `:58` sends; `:62` reads the body. | `RetirementProgress.tla:20` (`StartWork`), `:43` (`WorkSettles`); guarded callbacks in `SessionTeardown.tla`. | `source-bindings.json` still points at deleted `web/src/app/import/MarkdownImportDialog.tsx:76`. The native command owns these awaits. |
| `web/src/app/fk/session/resources.ts:174` separates retiring board work from stored pages; `:188` refuses release with retained board work. | `RetirementProgress.tla:52` (`CloseSettles`), `:71` (`HasFailure`), `:76` (`CompleteRelease`). | The model has one editor/headless document; failure depends on document or widget close, without a retained board-work registry. |
| `web/src/app/offline/retirementWork.ts:29` registers retained work; `:39` invokes selected discard callbacks. | `RetirementProgress.tla:94` (`Retry`), `:102` (`Reload`), `:105` (`Admit`). | The model has no selection, discard callback, or asynchronous discard completion. |
| `web/src/app/offline/retirementRecovery.ts:40` discards retained work, then awaits offline, dirty-write and persistence closures. | `RetirementProgress.tla:68` (`CleanupJoined`) and `:76` (`CompleteRelease`). | The model does not represent this extra completion barrier before a release retry. |
| `web/src/app/fk/root/ReactIsland.tsx:183` checks the recovery generation; `:195` starts discard; `:196` awaits it. | `RetirementProgress.tla:94` (`Retry`) and `:105` (`Admit`). | The native recovery action rechecks its generation after asynchronous discard through `finish` at `:185`. |

## Proposed spec diff for review

- Retain the existing models, bounds, properties, witnesses and mutants.
- Add a retained board-work owner alongside editor and headless document owners.
- Separate stored-page retention from uncommitted board-work retention.
- Add selected discard start, callback completion, and joined persistence steps.
- Keep failed or uncertain retention closed to successor admission.
- Permit a retry only after the selected discard callbacks and closure barrier finish.
- Preserve the originating generation across the discard await and delayed import result.
- Map native import capture, work registration, send, body read, and guarded result to explicit reviewed sites.
- Add mutants for early retry, wrong-generation completion, and lost retained board work.
- Ask a different model family to review the spec against these steps before binding.

The missing path is a binding failure, not a TLC counterexample.
A marker-only update cannot establish the changed lifetime and recovery behavior.
No product, model, source-binding or coverage change is made for this guard.
