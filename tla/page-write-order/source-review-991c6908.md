# Page write order source review at `991c6908`

Reviewed product: `991c6908be74f045efb759d626390d013a2fbad8` (branch `lfs/jos-marker-read-alias`). Previous binding: `b6343354`.
This is step 1 and step 2 of **Keep the model in step**. It is a source review only. I did not run TLC, `check.sh` or any test, and I did not change the repository.

## Verdict

**No model change is needed.** No lock, transaction, retry, revision rule, version insert, room step or publication step changed. The model can be rebound to `991c6908` once `check.sh` passes. Two statements should be corrected at the rebind (see "Stale statements").

## Governing records

- `.claude/skills/verify-page-write-order/SKILL.md` and `tla/page-write-order/PROTOCOL.md`, rules 1, 3, 3a, 4, 6, 14, 17 and 19.
- `docs/design/sotai-rename-FAILURE-LIST.md:59`: the owner decided on 2026-11-18 that the server does not rewrite stored data. Failure items LR1 and LR11 to LR15 describe this delta.
- `tla/page-write-order/source-review-32386683-addendum.md`, item B6: it put the start-up rewrite under the guard as an initial-state dependency. This review supersedes that reason.
- ADR 0007 (content and version in one transaction) and ADR 0025 R6 (work after commit). ADR 0025 R6 gained an amendment in this range. It changes no code.

## Inventory

```sh
paths=$(sed -n '/^<!-- coverage:start -->/,/^<!-- coverage:end -->/s/^- `\([^`]*\)`.*/\1/p' .claude/skills/verify-page-write-order/SKILL.md)
git diff --name-only b6343354 991c6908 -- $paths
```

The command checks 104 covered paths and returns 5. All 104 paths exist at `991c6908`. No file under `db/migrations` changed.

| Changed covered file | Change |
| --- | --- |
| `server/index.ts` | Removes the `migrateStoredMarkers` import and call. |
| `server/properties.ts` | Adds `reservedKeyError` and a refusal inside the locked property save. |
| `server/sotaiDataMigration.ts` | Comment only: the module no longer runs. |
| `server/storage.ts` | `withTablePageFields` rewrites old markers in `carryFrom` before it carries keys. |
| `shared/legacyMarkers.pure.ts` | Adds `LEGACY_KIND_KEY` and `hasLegacyKindMarker`. `rewriteLegacyMarkers` rewrites one kind key, and none when a `sotai` key exists. |

The whole range changes 92 files. I read every hunk of product code, inside and outside the coverage list.

## Function review

| Function | Class | Design step and reason |
| --- | --- | --- |
| `main` start-up, `server/index.ts:206` | No modelled effect | Outside every step. `runMigrations` is now followed directly by `interruptImportJobs` (`:207`), still before `app.listen` (`:345`). The removed step changed `body`, `properties` and `ydoc` with no `rev` change (`server/sotaiDataMigration.ts:100`). No model step represented it. See "Start-up removal". |
| `migrateStoredMarkers`, `server/sotaiDataMigration.ts:142` | No modelled effect | Only tests call it now. The code is unchanged apart from the comment at `:8`. |
| `updateEmbeddedProperties`, `server/properties.ts:509` | Already covered | `BodyLock`, `BodyCommit`, `Commit`. The new check at `:516` reads `block.data`, parsed from the locked `raw` (rule 1). It runs before the `UPDATE`. |
| `reservedKeyError`, `server/properties.ts:465` | No modelled effect | Synchronous: `badRequest` and `productName`. `productName` reads the theme (`server/theme/index.ts:44`). It takes no pool connection while the row lock is held. |
| New refusal, `server/properties.ts:516` | Already covered | A new abort path that matches the throw at `:514`. `writePageContent` runs `apply` at `server/content/pageContent.ts:179`, before any `UPDATE`, in `withTransaction` (`:199`), which rolls back on throw (`server/db/pool.ts:238`). The result is no row change, no `rev` and no version. The MCP retry loop retries only `PropertiesConflictError` (`server/mcp/propertyWrites.ts`), so this error is not retried. |
| `assertNoReservedKey`, `server/properties.ts:470` | No modelled effect | Same check, with the message moved to the helper. It runs before the lock. |
| `ownProperties`, `server/reservedPropertyKeys.ts:27` | No modelled effect | Pure and synchronous. It filters the old kind key from the map. Callers: `server/properties.ts:336`, `:517` and `server/indexV2/deriveKind.ts:79`. Its file is outside the coverage list. |
| `withTablePageFields`, `server/storage.ts:215` | Already covered | Pure text work inside the existing callback (`:237`). Callers under the row lock: `server/content/pageOrderIcon.ts:98`, `server/storage.ts:1307`, `:1334`. Copy callers `:1435`, `:1444` hold no new lock. `parseTableFile` already applies the same rewrite in the same table callback (`server/content/tablePersist.ts:118`), so the lock hold time keeps its order of size. The model abstracts time. |
| `composeTableFile`, `server/storage.ts:1208` | Already covered | Signature and call sites are unchanged. Row-lock callers: `server/storage.ts:1226`, `server/content/tablePersist.ts:162`, `:278`, `server/content/derivedWrites.ts:60`, `:62`. Callers with no lock: `server/tables/core.ts:167`, `server/content/liveCopyContent.ts:13`, `server/content/snapshotBody.ts:38`. |
| Skip checks, `server/content/tablePersist.ts:165`, `server/content/derivedWrites.ts:62`, `server/storage.ts:1308` | Already covered | **One behaviour to record.** An old table or form body differs from its rebuilt text, so a save that would have been skipped now commits once. That is an ordinary `FlushCommit` or `BodyCommit`, with `rev + 1` and the snapshot in the same transaction. The model commits unconditionally and treats a skip as a stutter. |
| `createRoomSave`, `server/content/roomSaveOwner.ts:95` | Already covered | Unchanged. A room with no edit writes nothing, so an old table does not commit on open or close. The `dirty` guard of `FlushStart` still matches the code. |
| `initRoomSnapshot`, `server/content/roomSnapshot.ts` | Already covered | Unchanged. `RoomOpenLoad` still loads the stored snapshot under the row lock. An old body seeds through `parseTableFile`, which accepts old markers (`shared/tables/codec.ts:192`). |
| `hasLegacyKindMarker`, `shared/legacyMarkers.pure.ts:130` | No modelled effect | Pure. |
| `rewriteLegacyMarkers`, `shared/legacyMarkers.pure.ts:143` | No modelled effect | Pure text transform. It changes which front matter parses, which the scope excludes (YAML parsing is not proved). Other callers: the table and form codecs and `server/content/boardFile.ts:51`. |

## Changed files outside the coverage list

None affects a modelled step.

| File | Why it has no modelled effect |
| --- | --- |
| `server/reservedPropertyKeys.ts` | Reviewed above. Pure. |
| `shared/legacyMarkerClasses.ts`, `server/export/print.ts:68`, `web/src/markdown/pipeline.ts:185` | Render-time class alias. No write. |
| `server/export/css.ts:75`, `shared/siteCss.ts:125` | Sanitizers rewrite selectors in their output. No `page_content` write. |
| `server/tables/transfer.ts:151` | Same result: `reduce` became `flatMap`. |
| `web/src/editor/table-widget.ts:2319`, `:2324` | Client setters no longer return a value. |
| `server/content/artifactLockOrder.test.ts` | Takes its database URL from the environment. The lock-order cases are unchanged, so the blob-order obligation keeps its evidence. |
| `package.json`, `package-lock.json`, `oxlint.config.ts`, `scripts/` | Lint and type-check tools, the rename script and the test baseline. `pg`, `yjs` and `y-websocket` entries in `package.json` are unchanged. |

## Start-up removal

The model has no dependency on the removed step. `Init` (`tla/page-write-order/PageState.tla:96`) needs a body, a snapshot and a version from one commit. An unmigrated row keeps the relation that its last commit gave it, with the old markers on both sides. The removed step edited rows outside the protocol: it read them without `FOR UPDATE` and changed no `rev`. Removing it removes the only reason for item B6's initial-state dependency.

I could not check real data. Whether a deployed database already ran the step, and whether its rows hold a consistent body and snapshot, is not visible from source.

## Stale statements

| Where | Statement | Action |
| --- | --- | --- |
| `.claude/skills/verify-page-write-order/SKILL.md:363` | `server/sotaiDataMigration.ts` is labelled "B6 startup content rewrite". | Correct at the rebind. Start-up no longer runs it. Keep the path while the file exists. |
| `.claude/skills/verify-page-write-order/SKILL.md:364` | `shared/legacyMarkers.pure.ts` is labelled "B6 rewrite transform". | Correct at the rebind. It is now the read and save transform. |
| `tla/page-write-order/PROTOCOL.md:191` | "The serializers must be functions of the merged document only." | Wording fix, not caused only by this delta. `composeTableFile` also reads order, icon and own properties from the locked body (`server/storage.ts:1208`). The model does not prove serialization. |
| `server/sotaiDataMigration.ts:9` | "Remove this module with its tests when the formal checks that name it are rebound." | Rebinding this model is not enough. `tla/mcp-transfer/bindings.py:155` and `:168` also pin the file, so removing it fails that check. Removing it also makes this model's covered path report a change. |
| `shared/legacyMarkers.pure.ts:2` | "the data migration and the parsers both use this function". | Minor. The migration no longer runs. |

No covered path is missing at `991c6908`.
