# Second formal review: assistant runtime rebind at 32386683 (JOS-53)

Independent review of [`tla/assistant-runtime/source-review-32386683.md`](source-review-32386683.md) against [`tla/assistant-runtime/*.tla`](AssistantRuntime.tla), [`docs/adr/0016-assistant-runtime.md`](../../docs/adr/0016-assistant-runtime.md), and the product diff `c19eac7b..32386683` (63 changed covered files), plus the five files added to `.claude/skills/verify-assistant-runtime/SKILL.md`.

Evidence relied on: source inspection of `c19eac7b..32386683` and the dev box TLC run at `32386683` (20 positive instances passing, 39 mutants caught by their named properties, `STALE` only for the changed covered files). No TLC or tests were run in this review.

---

## Review by file group

### 1. Assistant runtime core, lifecycle, admission, drain, and grants (`server/assistant/**`, `server/db/runWrites.ts`, `shared/assistantRuntime.ts`, `docs/design/**`) — **Agree**

- **No executable change** (`admission.ts`, `agentConfig.ts`, `agentEvents.ts`, `bedrock/*`, `cursorRuntime.ts`, `cursorTools.ts`, `grantedRuns.ts`, `publicRoutes.ts`, `routes.ts`, `runDrain.ts`, `runState.ts`, `runStore.ts`, `runTerminal.ts`, `runs.ts`, `runtime.ts`, `runtimeErrors.ts`, `runtimePolicy.ts`, `runtimeRoutes.ts`, `settingsRoutes.ts`, `sharedKeys.ts`, `store.ts`, `db/runWrites.ts`, `shared/assistantRuntime.ts`, `docs/design/*`): Spot-checks on `runs.ts`, `runTerminal.ts`, `runDrain.ts`, `admission.ts`, `grantedRuns.ts`, and `db/runWrites.ts` show zero non-whitespace/comment diffs. Admission snapshot/drain, revision-checked registration, frozen provider selection, abort-before-step guards, terminal settlement/timeout handling, shutdown storage-failure checks (`ShutdownRejectsFailedStorage`), `NoStaleRegistration`, `StopAnswers`, and `RunGrant` revocation/budget guards are unchanged.
- **No modeled effect** (`agentRuntime.ts`, `tools.ts`): `agentRuntime.ts:179` renames the endpoint path to `/api/sotai/runs`; `tools.ts:43-46` updates MCP server/tool names and adds `sotai_share_node` / `sotai_list_my_tasks` to the exclusion sets. `openAssistantTools`, `ToolStep`, and `RunWrites` scope are unchanged.

### 2. Auth, run grants, and MCP identity (`server/auth/**`, `server/mcpRoutes.ts`, `server/mcp/assetTransfer.ts`) — **Agree**

- **No executable change** (`accounts.ts`, `personalData.ts`, `auth/store.ts`): Spot-checked `accounts.ts`; comment/product-name updates only.
- **No modeled effect** (`identity.ts`, `runGrant.ts`, `mcpRoutes.ts`, `mcp/assetTransfer.ts`):
  - `runGrant.ts:24,82-99` renames the HKDF domain string and adds `signSotaiEvents` with `typ: 'sotai-events+jwt'` and empty payload (`{}`). `verifiedClaimsSchema` still requires `sub`, `run`, and `scp`, so an event token cannot be accepted as a run grant.
  - `mcpRoutes.ts:59-72` still checks `runGrantBearer` and `resolveGrantedRun` first, before falling through to `resolveIdentity(request.headers, 'mcp', httpWritePrecondition(request))`.
  - `identity.ts` adds `WritePrecondition` (`assertExpectedPrincipal`), OAuth registration locking (`lockRegistrationGrant`), delegated token rechecking (`recheckDelegatedToken`), `client`-aware `stillActive`/`credentialHolds`, and `bindWriteCredential(identity)` on ordinary credentials. Run-grant resolution and `RunGrant` properties (`NoGrantCallStartsAfterRevocation`, `NoToolStartsAfterStop`, `NoToolStartsAfterDisableRevocation`, `NoToolStartsAfterGrantClose`, `GrantToolBudget`) are unaffected.

### 3. SQL transaction context, pool, and after-commit hooks (`server/db/pool.ts`, `server/db/transactionContext.ts`, `server/db/afterWriteCommit.ts`, `server/db/personalTransaction.ts`, `server/indexV2/indexRun.ts`) — **Agree ("Already covered")**

- `pool.ts:116-142,220-239`: Both `toolQuery` (autocommit path under `inRunWrites()`) and `runTransaction` (`withTransaction`/`withReadTransaction`) execute inside `inSqlTransaction`, run `if (!readOnly) await admitCredentialWrite(client)` before the SQL work, and commit via `commitSqlWrite` -> `commitRunWrite(() => client.query('COMMIT'), readOnly)`.
  - Any `await` inside `admitCredentialWrite` occurs in `ToolWrites` `working` phase prior to `CommitStart`. If `Stop`/`OffBegin`/`RemovalDiscard` aborts the run during that await, `commitRunWrite` refuses `COMMIT` synchronously and the `catch` block issues `ROLLBACK` (`ToolWrites.Rollback`).
  - `readOnlyStatement` classifies `SELECT` or non-session credentials without `write` scope as `READ ONLY` (`BEGIN READ ONLY`), which cannot write durable application rows.
  - `query()` still routes `inRunWrites()` through `commitRunWrite(() => toolQuery(...), readOnly)` when no `activeTransactionClient()` is open.
- `transactionContext.ts:14-35`: `inSqlTransaction` sets `current.active = false` before `await commit()` and executes `current.afterCommit` callbacks only after `commit()` resolves (`CommitComplete`). `outsideSqlTransaction` clears the context for deferred jobs.
- `afterWriteCommit.ts:4-7`: Dispatches `afterCommit` (authorization transaction) or `afterSqlCommit` (SQL transaction); neither fires before `COMMIT`.
- `NoWriteStartsAfterAbort` and `NoWriteCommitsAfterTerminal` remain preserved.

### 4. Authorization store, state load, routes, and user sync (`server/authorization/**`) — **Agree ("Already covered" / "No modeled effect")**

- `stateLoad.ts` + `store.ts`: `read` and `load` are extracted into `stateLoad.ts` (replay/IO only). In `store.ts:122-175`, `transaction()` sets `tx.active = true`, runs `await admitCredentialWrite(client)` before `fn()`, clears `tx.active = false` before `COMMIT` (and in `finally`), and runs `tx.afterCommit` only after `COMMIT`. `withoutTransactionClient` now exits `context`, `RunWrites`, `SqlTransaction`, and `WriteCredential`.
- `routes.ts`, `removeUser.ts`, `syncUsers.ts`: `syncUsers.ts` has comment-only changes (`endAllSessions`/`revokeUserRuns` disable cleanup order is unchanged); `routes.ts` adds sharing/audit presentation with no change to disable-hook or run-drain order.

### 5. Content, rooms, collab, and storage (`server/collab.ts`, `server/content/**`, `server/storage.ts`) — **Agree ("Already covered" / "No modeled effect")**

- `roomWriteMode.ts:9-11`: `shouldStageRoomWrite()` returns `!!activeTransactionClient() || inRunWrites() || !!currentWriteCredential()?.identity`. `inRunWrites()` remains sufficient, so assistant edits cannot take the un-staged live-room path.
- `roomSaveOwner.ts:294-318`: `flushExplicit` still throws `if (inRunWrites())` before checking `activeTransactionClient()`, and consumes the room generation via `afterWriteCommit` only after the outer `COMMIT`.
- `tablePersist.ts:225-290` & `collab.ts:1086-1160,1539`: `replaceTableInRoom` and `editTableDoc` now unconditionally use `writeTableInTransaction` (staging into a private merged `Y.Doc`, committing via `content.writePageContent`, and publishing to the room only after `COMMIT`). `editBoardScene` retains `if (shouldStageRoomWrite())`. `RoomSaveScoped` and `RoomPublishAfterCommit` hold, with no `RoomRetryStart` escape.
- `pageContent.ts`, `pageOrderIcon.ts`, `roomMerge.ts`, `storage.ts`: Schema/product renames, artifact/author columns inside existing guarded transactions, and removal of unused `withDocFileLock` in `storage.ts`. `copyPage` extracts row read/insert to `copiedContent.ts` inside the same outer transaction.

### 6. Five newly added coverage files (bound at `32386683`) — **Agree**

1. `server/auth/writeAdmission.ts:6-15`: `admitCredentialWrite(client)` runs inside `inSqlTransaction` / `authorization.transaction` before SQL work and before `COMMIT`. If `currentWriteCredential()?.identity` is present, it awaits `credentialHolds(..., 'write', client)` and throws `unauthorized` on failure (causing `ROLLBACK`). Fits `ToolWrites` `working` -> `Rollback` or `CommitStart`.
2. `server/auth/writeCredential.ts:14-42`: Request-scoped `AsyncLocalStorage` (`bindWriteCredential`, `runWithWriteCredential`, `registerWriteCredentialContext`, `outsideWriteCredential`) enforcing single-credential consistency and exiting context for deferred work. Does not alter `RunWrites` or `OpenRun` guards.
3. `server/content/copiedContent.ts:16-29`: `readCopyContent` (`FOR UPDATE` row lock + artifact setting check) and `insertCopyContent` (`INSERT INTO page_content`) extracted from `storage.ts:copyPage`. Both execute within the caller's active `authorization.transaction` (`transactionDb()`), so `NoWriteStartsAfterAbort` and `NoWriteCommitsAfterTerminal` remain enforced by the outer guarded `COMMIT`.
4. `server/content/collabUpgrade.ts:69-262`: Extracted WebSocket upgrade, resync, and `installCollabDispatch` from `collab.ts`. Contains no assistant `ToolStart` or `COMMIT` action; socket authorization is outside the five TLA+ models.
5. `shared/tableColumns.ts:1-52`: Pure Zod schemas and `COLUMN_SCALAR_FIELDS` constant moved from `collab.ts`. No runtime order.

---

## Verdict

**APPROVE** the rebind at `32386683`.

None of the 63 changed covered files or the 5 newly added coverage files introduce an unmodeled execution order or put `NoWriteStartsAfterAbort`, `NoWriteCommitsAfterTerminal`, `ShutdownRejectsFailedStorage`, `NoStaleRegistration`, `RunGrant`, or `StopDrain` properties at risk.
