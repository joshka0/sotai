# Second formal review: expected-principal writes rebind at `358ecbc5`

Status: second formal review complete.
Reviewer role: independent reviewer (neither Claude nor Codex); read-only apart from this report.
Branch: `lfs/jos-38-39-sotai`
Workspace head: `38965cba` (the four covered files are byte-identical to `358ecbc5`, verified via `git diff 358ecbc5 38965cba -- ...`).
Previous sync: `dff240b710ffd46290af4763ffc6e7e4ec84e4a6`.
Primary audit reviewed: `tla/expected-principal-writes/review-rebind-358ecbc5.md`.

## Evidence reviewed

- `git diff dff240b7 38965cba` across all four changed covered files (`server/authorization/routes.ts`, `web/src/app/api.ts`, `web/src/app/fk/root/agentHost.ts`, `web/src/app/fk/root/program.tsx`), plus verification that no other file in the 75-file coverage list in `.claude/skills/verify-expected-principal-writes/SKILL.md` changed.
- Direct source inspection of the four covered files and supporting boundaries: `server/authorization/personalSpaces.ts`, `server/storage.ts`, `server/authorization/store.ts`, `server/db/pool.ts`, `web/src/app/api-request.ts`, `web/src/app/api-transport.ts`, `web/src/app/principalFetch.ts`, `web/src/app/fk/root/agentCommands.ts`, and `web/src/app/fk/agentSurface/relayClient.ts`.
- TLA+ models `tla/expected-principal-writes/CredentialAdmission.tla` and `tla/expected-principal-writes/FoldkitGenerations.tla`, plus `.claude/skills/verify-expected-principal-writes/SKILL.md`.
- Dev-box TLC run at `358ecbc5` (6 of 6 instances pass, 28 of 28 mutants caught, exit 2 only for the four stale files) and independent runtime tests (relay T1–T20, malleable cue P1–P5 and B1–B13, personal spaces S1–S10 and E1–E8).

## Per-function review

| File and function | Audit class | Second review | Rationale |
| --- | --- | --- | --- |
| `server/authorization/routes.ts:117`, `registerAuthorizationRoutes` (line 244) | `already covered` | **Agree** | `registerPersonalSpaces` registers `POST /api/admin/personal-spaces` with its own `onRequest` hook rejecting Bearer tokens and requiring `request.identity?.kind === 'session'` via `requireIdentity` (`personalSpaces.ts:59-65`). The handler captures `actor` once (`personalSpaces.ts:66`), reads candidate users/owners without allocating, and runs each `handOver` inside `S.transaction` (`personalSpaces.ts:28`). `store.ts:138-141` invokes `admitCredentialWrite(client)` on the transaction's explicit write client before running the callback. Sequential `handOver` calls map directly to `CredentialAdmission` `NextTransaction`, rechecking the original credential per transaction; `owner` is only the target space's owner, never the request actor. |
| `server/authorization/routes.ts:179`, local `command` (line 185) | `already covered` | **Agree** | The added `await isPersonalSpace(params(r).id)` runs inside `S.transaction` after `S.apply` and therefore after `admitCredentialWrite(client)` (`store.ts:139`). `isPersonalSpace` (`storage.ts:1060-1063`) calls `queryOne`, which routes through `activeTransactionClient()` (`pool.ts:18-20, 156-160`) on the active authorization transaction client without nesting. Throwing `S.AuthorizationError(409, 'personal_space')` triggers `ROLLBACK` (`store.ts:154`) before `publish` or `subscribers` (`store.ts:150-151`), preserving `RollbackNeverPublishes` and all `CredentialAdmission` invariants. |
| `web/src/app/api.ts:257`, `api.createPersonalSpaces` | `already covered` | **Agree** | Uses `request<PersonalSpacesResult>('/api/admin/personal-spaces', { method: 'POST' })` with default session handling (`options?.session !== false`), no explicit replacement `Expected-Principal` header, and no preceding `await`. `api-request.ts:15-25,39` captures the session stamp and checks `isCurrentSession(stamp)` before `fetchOnce`; `principalFetch.ts:14-31` captures `stamp` and `expected` before `fetch` and calls `signalUnauthorized(stamp)` on 401 or 409 expected-principal failure. `api-request.ts:33` restricts `retryEligible` to `GET`. Maps directly to `FoldkitGenerations` `Capture`, `Send`, `Admit`, `Refuse`. |
| `web/src/app/fk/root/agentHost.ts:135`, `agentPanelMessage` | `no modeled effect` | **Agree** | The `root.session?.reporter !== message.generation` guard remains first (`agentHost.ts:136`). `toggleDetails` updates only local `agentDetails` UI state; `readMarks` dispatches `ReadAgentMarks({ generation: message.generation })`, which synchronously reads `data-msg` / `data-msg-tag` DOM attributes (`agentCommands.ts:54-62`) without domain writes or session mutations. |
| `web/src/app/fk/root/agentHost.ts:149`, `agentMarks` | `no modeled effect` | **Agree** | Guards on `!root.agentSurface || root.session?.reporter !== message.generation` (`agentHost.ts:150`), then filters marks using `toolsNow(root)` and pure `admit(...)` surface checks without invoking `apply[key]` or dispatching commands. Mutates only `root.agentOutline`. |
| `web/src/app/fk/root/agentHost.ts:164`, `toolsNow` | `no modeled effect` | **Agree** | Pure selector over `SCREENS` calling `toolList(...)` on active leases. Captures no writes, executes no tools, and does not alter session, generation, or principal state. |
| `web/src/app/fk/root/agentHost.ts:241`, `panelOf` | `no modeled effect` | **Agree** | Pure presentation selector returning `null` when `!root.agentSurface` and `{ tour: null, notice: null, agentSteps: 0 }` when `!state`. No authority installation, reopening, or command dispatch. |
| `web/src/app/fk/root/program.tsx:53`, `startApplication` (lines 239, 300-301) | `no modeled effect` | **Agree** | Wires `relayToolsMayHaveChanged` to the DEV-only, opt-in `connectRelay` handle (`program.tsx:239,300-301`). `relayClient.ts:100-109` only compares `JSON.stringify(agent.tools())` and sends `{ toolsChanged: true }` on the local dev relay socket; this is unrelated to collab/notification sockets (`SocketIdentityStable`) and leaves root principal installation, navigation retirement, and disposal release boundaries untouched. |
| `web/src/app/fk/root/program.tsx:249`, runtime `update` callback (line 252) | `no modeled effect` | **Agree** | Calls `relayToolsMayHaveChanged()` synchronously after `record(result.model, model)` (`program.tsx:251-252`). `record` still performs principal retirement/installation first; the synchronous relay notification introduces no `await`, executes no tools, and cannot grant write authority to a stale generation. |
| `web/src/app/fk/root/program.tsx:302`, `uninstallAgent` | `no modeled effect` | **Agree** | Resets `relayToolsMayHaveChanged` to a no-op before `relay?.disconnect()` and `uninstallPageAgent()`. Does not alter root retirement, resource release (`ReleaseBeforeReentry`), or retained-owner sign-out. |

## Property check

- `IntentMatchesActor`, `NoStaleSend`, `NoStaleRefusal`, `ReleaseBeforeReentry`, `NoReopenRetiredGeneration`, `SocketIdentityStable`, and credential admission (`OnlyCapturedCredential`, `CredentialValidAtAdmission`, `EachTransactionChecks`, `CheckUsesWriteClient`, `AllocationHasAdmission`, `RollbackNeverPublishes`, `CredentialWireContract`): all remain preserved under the existing model abstractions and boundaries. No new unmodeled behavior or property violation was introduced.

## Verdict

**APPROVE the rebind** (moving the sync marker from `dff240b7` to `358ecbc5` / `38965cba` is safe).
