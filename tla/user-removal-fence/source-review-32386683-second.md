# Second formal review: user removal fence rebind at 32386683 (JOS-53)

Date: 2026-11-17. Independent second review (Gemini 4 Hydrogen).
Target: `tla/user-removal-fence/source-review-32386683.md` against `tla/user-removal-fence/UserRemovalFence.tla`, `tla/user-removal-fence/EmailProofFence.tla`, `.claude/skills/verify-user-removal-fence/SKILL.md`, and `git diff 8d2e6bb2 32386683` on the eleven changed covered files plus the two newly covered helpers.
Evidence noted: dev-box TLC run at `32386683` (all six instances pass, MC 473,676 distinct states, every mutant caught by its named invariant, exit 2 only for the stale sync marker).

## Per-file review of the eleven changed covered files

1. `db/migrations/080_remove_ukrainian.sql` — **Agree** (`No modeled effect`).
   Boot-time migration (`db/migrate.ts` before `app.listen`). Converts `users.lang = 'uk'` to `'en'` and `instance_settings.ui_lang = 'uk'` to `'en'`, then updates both `CHECK` constraints. `users_lang_check` still permits `NULL`, so `removeUser.ts:60` tombstoning (`lang = NULL`) is unaffected, and an already-removed user does not match `lang = 'uk'`. Adds no runtime writer or lock.

2. `db/migrations/081_entra_delegated_upload.sql` — **Agree** (`Already covered`).
   Expands `asset_upload_sessions_credential_kind_check` to permit `'entraDelegated'`. Sessions are still created only through `server/assetTransfer/operations.ts:beginUpload` inside `authorization.transaction` and `asEnabledUser` (`withPersonalDataWrite` `FOR SHARE` fence). `removeUser.ts:96-97` deletes `asset_upload_sessions WHERE user_id=$1` regardless of `credential_kind`, and chunks cascade.

3. `db/migrations/082_personal_spaces.sql` — **Agree** (`Already covered` for lines 5–8; `No modeled effect` for line 10).
   Adds `kind`, `owner_id REFERENCES users(id) ON DELETE SET NULL`, `spaces_owner_only_personal`, and the partial unique index `spaces_one_personal_per_owner`. `spaces` is retained space metadata (ADR 0012, ADR 0047), not an erased personal row. `removeUser` tombstones `users` (`disabled = true`) rather than hard-deleting the row, so `ON DELETE SET NULL` does not fire on removal and `owner_id` remains on the retained space while `DeleteUser` revokes the owner's grants. Owner admission is fenced by the caller (`personalSpaces.ts:handOver`). The unique index can only refuse a duplicate personal space.

4. `db/migrations/083_welcome_tour_hint.sql` — **Agree** (`No modeled effect` for constraint drop; `Already covered` for constraint add).
   Adds `'welcome-tour'` to `users_dismissed_hints_known`. `removeUser.ts:60` still resets `dismissed_hints = '{}'`, and the preferences writer in `auth/routes.ts` is unchanged.

5. `package.json` — **Agree** (`No modeled effect`).
   Removes `devDependencies["driver.js"]`. No database, server, or adapter dependency changes.

6. `package-lock.json` — **Agree** (`No modeled effect`).
   Removes only the matching root dev dependency and `node_modules/driver.js` 1.10.2 entry.

7. `server/assetTransfer/credential.test.ts` — **Agree** (`No modeled effect`).
   Test-only additions (`vi`, `FakeEntra`, `__resetAuthConfigForTests`, and a Vitest case exercising `beginUpload` with an Entra delegated token). Not a production write path.

8. `server/auth/entraAccountKey.ts` — **Agree** (`Same AST / no executable change`).
   Comment-only change on line 8 (an internal host name -> `the production instance`).

9. `server/auth/identity.ts` — **Agree** (`No modeled effect` for import, `delegatedGrants` WeakMap, and `entraDelegatedIdentity` return construction; `Already covered` for `credentialStillValid:260-267`).
   `delegatedGrants` holds process-memory verification evidence for the exact `Identity` instance after `entraDelegatedIdentity`'s `authorization.transaction` finishes. In `credentialStillValid`, the `entraDelegated` branch requires that retained grant and calls `recheckDelegatedToken`, which re-verifies the raw token against the retained signing key and re-queries `accounts` (read-only, no new lock or write) before any domain write. Removal deletes `accounts`, so recheck fails after removal.

10. `server/authorization/routes.ts` — **Agree** (`No modeled effect` for imports; `Already covered` for `command:182-187` and `registerPersonalSpaces:244`).
    `Publish` on a personal space throws `S.AuthorizationError(409, 'personal_space')` inside the existing `S.transaction`, rolling back the transaction without adding any personal write or lock. `registerPersonalSpaces` exposes `POST /api/admin/personal-spaces`, whose sole creation path is `handOver`.

11. `server/storage.ts` — **Agree** (`Same AST / no executable change` for `SpaceKind` type import and `SpaceRow.kind`; `No modeled effect` for `randomBytes` import, `rowToSpaceInfo`, `SPACE_SELECT_BASE`, `personalSpaceOwners`, `spaceKinds`, `isPersonalSpace`; `Already covered` for `insertSpaceRow`, `createPersonalSpace`, and the unchanged erasure-only statements at lines 970, 978, 982).
    `insertSpaceRow` writes `kind` and `owner_id` in the same `INSERT`. `createPersonalSpace` is called in production only by `handOver` inside `S.transaction` after the owner fence; ordinary `createSpace` passes no `ownerId`. The newly reached cleanup queries in `insertSpaceRow` (`DELETE FROM page_change_history`, `UPDATE ai_runs SET space = NULL`, `UPDATE ai_unanswered_questions SET space = NULL`) are unchanged erasure-only statements.

## Newly covered helpers and implementer's review

- `server/authorization/personalSpaces.ts` — **Agree with adding to coverage**.
  `handOver` (`personalSpaces.ts:27-56`) enters `S.transaction` (process queue + `pg_advisory_xact_lock`, holding no user lock beforehand), then immediately executes `SELECT 1 FROM users WHERE id = $1 AND disabled = false FOR SHARE` on `S.transactionDb()` (line 31), throwing `S.AuthorizationError(409, 'inactive')` on `rowCount !== 1` (line 33) before any space or kernel writes. Nested calls reuse the active transaction context without re-entering the queue. This matches `UserRemovalFence.tla`'s queued `Enter` -> `Fence` -> `Write` -> `Commit` / `Abort` order and preserves `NoDeadlock`, `NoPersonalRowAfterRemoval`, `RefusedWritesWriteNothing`, and `UnqueuedOtherNotBlocked`.
- `server/auth/entraDelegated.ts` — **Agree with adding to coverage**.
  `recheckDelegatedToken` (`entraDelegated.ts:63-69`) and `verifyGrant` (`entraDelegated.ts:71-114`) perform local JWT verification using the retained key and a read-only `queryOne` on `accounts` (`entraDelegated.ts:106`). No network discovery inside the queue, no row lock, and no SQL write.
- `tla/user-removal-fence/source-review-personal-spaces.md` — **Checked**.
  Accurately describes `handOver`'s queue entry and `FOR SHARE` fence, and correctly notes that `removeUser` tombstones rather than hard-deletes `users` (so `owner_id` stays and `ON DELETE SET NULL` applies only to a hard delete), matching `source-review-32386683.md`'s clarification on the `082_personal_spaces.sql` comment.

## Invariants check

- `NoPersonalRowAfterRemoval`: Preserved. Personal spaces are retained space metadata (ADR 0012, ADR 0047); a removed owner is refused by `handOver:31-33` (`FOR SHARE` + `disabled = false`) and `entraDelegated` upload sessions are still fenced by `asEnabledUser` and deleted by `removeUser`.
- `NoDisabledWrite`: Preserved (`EmailProofFence.tla` paths are untouched; `handOver` and `beginUpload` fence `disabled = false FOR SHARE`).
- `NoDeadlock`: Preserved. All new/changed queued paths (`handOver`, `beginUpload` with `entraDelegated`) enter the authorization queue before taking `FOR SHARE` and never re-enter the queue while holding a user lock.
- `NoRunStoresAfterRemoval`: Preserved. No changes to `assistant/runStore.ts`, `assistant/runs.ts`, or `removeUser.ts`.
- `UnqueuedOtherNotBlocked`: Preserved. No unqueued path gains a dependency on removal or the authorization queue, and `removeUser` still locks only the target user row.

## Verdict

**APPROVE** the rebind of `.claude/skills/verify-user-removal-fence/SKILL.md` to `32386683` (and the addition of `server/authorization/personalSpaces.ts` and `server/auth/entraDelegated.ts` to the coverage list).
