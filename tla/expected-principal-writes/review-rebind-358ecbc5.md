# Expected-principal source audit at `358ecbc5`

Status: source audit complete; source rebinding remains with the parent.
Author role: independent Codex author; no delegation.
Product head: `358ecbc561edcd7a4b7b9a0aed039ebd0722ad3d`.
Previous sync: `dff240b710ffd46290af4763ffc6e7e4ec84e4a6`.
Branch: `lfs/jos-38-39-sotai`.

## Governing records

- ADR 0021 requires accepted actor equality with the captured principal. Its credential amendment requires the original credential to pass admission on each write transaction's client before allocation. Its Foldkit amendment requires captured generations, retirement before release and release before replacement installation.
- ADR 0021 does not cancel admitted writes. The verify skill records the operator's 2026-11-16 confirmation that an in-flight matching send may pass admission after retirement. This audit uses that recorded interpretation.
- ADR 0025 R6 requires one transaction client, confirmed COMMIT and publication owned by the outermost transaction. An added await cannot bypass those boundaries.
- `.claude/skills/verify-expected-principal-writes/SKILL.md` selects six instances and 28 mutants. Its whole contract and “When source changes” section govern this audit. Independent runtime checks and a second formal review precede source rebinding by the parent.
- The skill's MR !156 decision keeps agent-surface files outside this coverage. The leak there was a successor-session read after `await settled()`, owned by the session-teardown model's `CallbackGuard`. Write calls still pass the covered host's generation and lifetime guards and the normal principal transport.
- ADR 0047 supplies the personal-space domain context. The changed publication comment cites that ADR. No changed `decided:` tag alters the expected-principal contract. This audit does not settle the ADR's separate publication-policy question.
- `review-rebind-9c964432.md` supplies the report format. Its historical runtime and formal results are not results for this head.

## Inventory and classification

The current coverage block contains 75 paths. Exactly four differ between the sync and product head; the other 71 match. The four current working files also match the product head. Their complete contents and commit-to-commit diffs were read.

| Covered path | Added lines | Removed lines |
| --- | --- | --- |
| `server/authorization/routes.ts` | 8 | 1 |
| `web/src/app/api.ts` | 3 | 0 |
| `web/src/app/fk/root/agentHost.ts` | 35 | 3 |
| `web/src/app/fk/root/program.tsx` | 6 | 2 |

The diff adds 52 lines and removes six. All four programs have executable changes; none is classified as same AST. The table separates changed enclosing functions from their changed named callbacks. Small filter and enumeration callbacks belong to their owning function's row. Imports and comments belong to the functions that use them.

Classes: three already covered and seven no modeled effect. “Already covered” means refinement under this model's safety properties, not proof of every domain behavior.

| File and function at product head | Change | Model step | Class | Reason |
| --- | --- | --- | --- | --- |
| `server/authorization/routes.ts:117`, `registerAuthorizationRoutes` | Registers personal-space routes at line 244 | CredentialAdmission `Resolve`, `Queue`, `Begin`, `Admit`, `Allocate`, `Commit`, `NextTransaction` | already covered | The separately registered route supplies its own `requireIdentity` hook and refuses non-session credentials. Inspection of `personalSpaces.ts:48-78` confirms the actor is captured once and each awaited `handOver` enters `S.transaction`. The existing successive-transaction instance represents rechecking the original credential for another person's space. The target owner does not become the request actor. Registration adds no bypass around admission. |
| `server/authorization/routes.ts:179`, local `command` | Adds awaited personal-space lookup and publication refusal after `S.apply` | CredentialAdmission `Admit`, `Allocate`, `Rollback` or `Commit` | already covered | `S.transaction` admits before invoking the callback. The lookup at line 185 occurs inside that callback, after the kernel command, without resolving another actor. `isPersonalSpace` performs a SELECT through `queryOne`; `pool.ts:18-19,156-160` selects the active authorization client. A throw rolls back the staged command. `store.ts:139-159` publishes only after confirmed COMMIT, so the extra refusal preserves `RollbackNeverPublishes`. No nested transaction or allocation before admission is added. |
| `web/src/app/api.ts:257`, `api.createPersonalSpaces` | Adds administrator batch POST | FoldkitGenerations `Capture`, `Send`, `Admit`, `Refuse` | already covered | The new call uses `request` with default session handling, without an explicit replacement declaration or a preceding await. `api-request.ts` captures the session and checks retirement before `fetchOnce`; `principalFetch.ts:14-31` captures the declaration before fetch and signals the captured stamp on refusal. POST is not eligible for automatic request retry. This is another domain write using the existing transport. |
| `web/src/app/fk/root/agentHost.ts:135`, `agentPanelMessage` | Adds detail toggle and mark-read command | Stutter in expected-principal state; existing `Send` guard remains | no modeled effect | The generation equality check still precedes every branch. Toggle changes local panel state. `ReadAgentMarks` carries that same generation and reads DOM attributes; it does not send a domain write. The existing undo and tour paths retain their guards. |
| `web/src/app/fk/root/agentHost.ts:149`, `agentMarks` | Filters and stores marks from a command result | Stutter; no `Capture`, `Send` or `Admit` | no modeled effect | Rejects a disabled agent interface or mismatched generation before changing outlines. `splitMark`, `leaseOf` and `admit` inspect tool eligibility; the function never invokes an applier or executes the accepted message. The result changes only `agentOutline`. |
| `web/src/app/fk/root/agentHost.ts:164`, `toolsNow` | Lists tools of current screen leases | Stutter | no modeled effect | Enumerates descriptors with `toolList`. It neither captures a write nor executes a tool. Later calls still pass `agentCall` or `secretFilled`, whose generation and lifetime comparisons are unchanged at lines 187-207. |
| `web/src/app/fk/root/agentHost.ts:241`, `panelOf` | Shows an empty panel when enabled without host state; hides it when disabled | Stutter | no modeled effect | Returns presentation data. No session authority is installed or reopened, and no command is dispatched. An empty panel does not create a screen lease or remove write admission. |
| `web/src/app/fk/root/program.tsx:53`, `startApplication` | Holds the relay connection object and assigns its change callback at lines 300-301 | Stutter; `Retire`, `Release`, `Reenter` boundaries unchanged | no modeled effect | The relay remains gated by the opt-in page agent and DEV. Inspection of `relayClient.ts` shows the new callback compares serialized tool descriptors and sends only `{ toolsChanged: true }` to the existing relay. This is not a collab/events application connection or a domain request. Root principal installation, navigation retirement and the disposal release barrier are unchanged. |
| `web/src/app/fk/root/program.tsx:249`, runtime `update` callback | Notifies relay after `record(result.model, model)` | Existing retirement/installation steps, then stutter | no modeled effect | `record` still retires or installs the principal before setting `current` and observing the model. The added synchronous callback then reads current tool descriptors; it does not execute tools or introduce an await. No stale generation can obtain write authority through this notification. |
| `web/src/app/fk/root/program.tsx:302`, `uninstallAgent` | Clears relay callback, disconnects relay object and removes page agent | Stutter; root `Release` unchanged | no modeled effect | Clears the notification callback before disconnecting. The root still retires the generation before uninstalling the agent and disposing the runtime. This cleanup does not install another generation or change retained-owner sign-out. No relay liveness claim follows. |

## Await, admission, side-effect and retirement map

The publication lookup is the only new await in the changed covered function bodies. It runs inside an already-admitted authorization transaction and can only add a rollback outcome. The new route registration is also awaited during setup; it does not execute a request.

The registered batch awaits user selection before any per-person transaction. These reads cannot allocate a space. Each `handOver` then queues, reloads authorization state, checks the initiating credential on the transaction client and performs allocation. The next `handOver` starts another transaction and rechecks that credential. The batch can therefore finish an admitted person's work after retirement or revocation while refusing a later transaction. This is the recorded admission contract, not cancellation or whole-batch atomicity.

The client POST has no new transport. Its principal capture, refusal reporting and retirement checks remain in the existing helpers. Agent mark reads and relay notifications do not change principal state. Agent write calls retain the unchanged host generation/lifetime admission. Cross-session read confidentiality in agent callbacks remains outside this model, as the MR !156 decision requires.

Supporting callers were inspected only to trace these boundaries: `personalSpaces.ts`, the personal-space storage helpers, `authorization/store.ts`, `db/pool.ts`, `api-request.ts`, `api-transport.ts`, `principalFetch.ts`, `agentCommands.ts` and `agentSurface/relayClient.ts`. That inspection does not add them to the hash inventory or claim a transitive whole-program audit.

## Result and limits

No new model behavior or expected-principal product bug is established by these changes. No changed function requires a new transition or invariant. The existing `IntentMatchesActor`, `NoStaleSend`, `NoStaleRefusal`, `ReleaseBeforeReentry`, `NoReopenRetiredGeneration`, `SocketIdentityStable` and credential-admission properties retain their source interpretation.

This report is source-review evidence only. No TLC, mutant, test-suite, browser, build or runtime check was run. The parent still owns the dev-box formal run, independent runtime evidence, second formal review and final source-bound check. The sync marker and hashes remain unchanged.

Only this report was written. The pre-existing changes in `e2e/malleable/playwright.config.ts` and `e2e/malleable/personalSpaces.browser.ts` were left untouched. No commit, push, delegation or worktree operation was performed. Fleet memory and topic lookup were unavailable because the bridge connection failed.
