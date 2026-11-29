# Page index source review at `991c6908`

Reviewed product: `991c6908be74f045efb759d626390d013a2fbad8` (branch `lfs/jos-marker-read-alias`). Previous binding: `b6343354`.
This is step 1 of **Keep the model in step**. It is a source review only. I did not run TLC, `check.sh` or any test, and I did not change the repository.

## Verdict

**No model change is needed.** No index lock, transaction, revision rule, dirty rule, retry or generation step changed. The model can be rebound to `991c6908` once `check.sh` passes. One skill statement is stale (see "Stale statements").

## Governing records

- `.claude/skills/verify-page-index/SKILL.md` and `tla/page-index/source-review-design.md`.
- `docs/adr/0025-page-index-consistency.md`, R1, R4, R5 and R6. R6 gained an amendment at `:226`, dated 2026-11-18. It records existing code and changes none.
- `docs/design/sotai-rename-FAILURE-LIST.md:59`: the owner decided on 2026-11-18 that the server does not rewrite stored data. LR1 and LR12 name the index.

## Inventory

```sh
paths=$(sed -n '/^<!-- coverage:start -->/,/^<!-- coverage:end -->/s/^- `\([^`]*\)`.*/\1/p' .claude/skills/verify-page-index/SKILL.md)
git diff --name-only b6343354 991c6908 -- $paths
```

The command checks 60 covered paths and returns 2. All 60 paths exist at `991c6908`.

| Changed covered file | Change |
| --- | --- |
| `server/properties.ts` | Adds `reservedKeyError` and a refusal inside the locked property save. |
| `server/storage.ts` | `withTablePageFields` rewrites old markers in `carryFrom` before it carries keys. |

The whole range changes 92 files. I read every hunk of product code, inside and outside the coverage list.

## Function review

| Function | Class | Design step and reason |
| --- | --- | --- |
| `updateEmbeddedProperties`, `server/properties.ts:509` | Already covered | `WLockC`, `WCommit`, then `IndexStep`. The save still goes through `rewriteTableFormFrontmatter` (`server/storage.ts:1111`) and `writePageContent`. The commit still sets `rev` and `CONTENT_COMMIT`. |
| New refusal, `server/properties.ts:516` | Already covered | `TxClientOnly` holds: the check reads the parsed locked body and makes no query. It throws before the `UPDATE` (`server/content/pageContent.ts:179`), like the throw at `:514`. `withTransaction` rolls back (`server/db/pool.ts:238`). `rev` stays, the page does not become dirty and no index work starts. |
| `reservedKeyError`, `server/properties.ts:465` | No modelled effect | Synchronous. No pool connection is taken under the row lock. |
| `assertNoReservedKey`, `server/properties.ts:470` | No modelled effect | Same check before the lock. |
| `withTablePageFields`, `server/storage.ts:215` | Already covered | Pure text work inside `apply` (`:237`). No new query. |
| `composeTableFile`, `server/storage.ts:1208` | Already covered | Same callers. An old table body differs from its rebuilt text, so a save that would have been skipped (`server/content/tablePersist.ts:165`, `server/content/derivedWrites.ts:62`) now commits once. That is an ordinary `WCommit`: `rev + 1`, the page is dirty, and the usual index run follows. |
| `ownProperties`, `server/reservedPropertyKeys.ts:27` | No modelled effect | Called by `deriveIndex` at `server/indexV2/deriveKind.ts:79`, inside `DRead`'s derivation, with no transaction open. It stays pure, and it imports only a shared pure module, so the worker keeps "no database and no server module behind it". It selects what `ixFm` holds at a revision. It does not change when `ixFm` is written (`DCommit`, `server/indexV2/pageMeta.ts:100`). |
| `hasLegacyKindMarker`, `shared/legacyMarkers.pure.ts:130` | No modelled effect | Pure. With a non-object front matter it fails or passes as `Object.entries` did before: a `null` still raises a `TypeError`, and a scalar has no `folio` key. |
| `rewriteLegacyMarkers`, `shared/legacyMarkers.pure.ts:143` | Already covered | `DRead` with `Broken`. Pure. It can change whether a body parses: a file with both `sotai:` and `folio: table` used to get a duplicate `sotai` key and fail. It now parses. The model treats parsing as a per-revision input. |
| `deriveIndex`, `writeIndex`, sweeper, `DUE_SQL` | Already covered | Unchanged. The diff touches no file under `server/indexV2`. |

## Changed files outside the coverage list

None affects a modelled step. `server/reservedPropertyKeys.ts` and `shared/legacyMarkers.pure.ts` are outside this list. Both are pure and synchronous, so neither can add a lock or a query. I do not require a coverage addition. The other changed files are render code, CSS sanitizers, `server/tables/transfer.ts:151` (same result), a client setter, tests, and lint or type-check tools. `server/index.ts` changed too and is outside this list.

## Start-up removal

The model has no dependency on the removed step. `Init` (`tla/page-index/IndexState.tla:124`) has every page indexed at its revision. The removed step changed `body` and `ydoc` with no `rev` change and no index work (`server/sotaiDataMigration.ts:100`). It could therefore leave a clean page whose index was derived from the earlier text. Removal makes `Init` easier to meet.

## Data outside the model

These two points need no model change. They can leave a row that the code does not reindex by itself. I could not check any real database.

1. A database where the start-up step already ran can hold a rewritten body with an index from the earlier text. `indexed_rev` equals `rev`, so the page is not due (`server/indexV2/dirty.ts:14`). The next commit of that page repairs it.
2. A page that reached `index_failed_rev` at its current `rev` under the old parser stays out of `DUE_SQL`, even if it now parses. The next commit repairs it. No code clears the field at start. The model has one parser version, so this upgrade case is outside it.

## Stale statements

| Where | Statement | Action |
| --- | --- | --- |
| `.claude/skills/verify-page-index/SKILL.md:103` | "Open: ADR 0025 R6 wording for the limited ambient query reuse." | Closed by `43a92bab` (`docs/adr/0025-page-index-consistency.md:226`). Remove the open item at the rebind. |

No covered path is missing at `991c6908`, and every coverage description still fits its file.
