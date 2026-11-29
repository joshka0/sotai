# Carbon Second-Look Review: `jos-artifact-gc-rebind-lb1`

Reviewer: Gemini 4 Carbon (High)
Patch reviewed: `model-diff-2aaa4f09.patch` (`quint/artifact-gc/Lifecycle.qnt`, `quint/artifact-gc/check-model.py`, `quint/artifact-gc/FAILURES.md`)
Verdict: **APPROVE**

## Summary

The formalization faithfully represents the PostgreSQL lock and trigger sequence of ordinary artifact-page updates, binary-page replacements under both lock orders, and the deferred blob collector in migration 078. No blocking mismatch or missed cycle was found. Independent exhaustive state-space enumeration in Python reproduced the exact model-check counts (`TouchReplace`: 42 distinct states, 0 violations; `TouchReplaceOldOrder`: 49 total distinct states, `noDeadlock` violated at depth 6; `Deadlock`: 738 total distinct states, `noDeadlock` violated) and verified all 23 pre-existing checks before and after the patch.

## Findings by Review Question

### 1. Does `touch` match the code, and is targeting the current hash right?

Yes.

- **Row lock (`RowFor`, `Lifecycle.qnt:70, 86-92`)**: `writer("touch")` is `false` (`Lifecycle.qnt:59`), so `BeginFor` enters `phase = "row"`. `RowFor` checks `canRow(i, t.source)`, sets `row = t.source`, and moves to `"link"` (or `"done"` when no `rev == 0` row exists). This matches `SELECT ... FROM page_content WHERE page_id = $1 FOR UPDATE` followed by the missing/deleted early return in `server/content/pageContent.ts:161-176` and `server/indexV2/indexPage.ts:83-91`.
- **Unchanged reference and FK lock omission (`LinkFor`, `Lifecycle.qnt:63, 102, 107-115`)**: `touch` sets `adds = Set()`, `removes = Set()`, and belongs to `noShare` (`shared = Set()`). In PostgreSQL, an `UPDATE page_content` that keeps `NEW.artifact_sha256 = OLD.artifact_sha256` short-circuits `RI_FKey_check_upd` (`ri_AttributesEqual`), acquiring no `FOR KEY SHARE` lock on `html_artifact_blobs`.
  - Note on `insertVersion` (`server/content/pageContent.ts:192, 255-259`): `writePageContent` is the body store for `TEXT_KINDS` (`pageContent.ts:38`), whereas HTML artifacts are binary file pages (`docs/adr/0045-html-artifacts.md:98, 191`). Omitting `FOR KEY SHARE` at `LinkFor` is also necessary to match the `jos-artifact-deadlock-sfq` reproduction: with `FOR KEY SHARE` at `LinkFor`, `tx1` under `pageFirst = false` would block at `phase = "link"` against `tx2.exclusive` instead of completing `UPDATE` and blocking at `COMMIT` in `collect_html_artifact_blob()`. On the same page under `pageFirst = true`, adding a versioned `touch` (`adds = {(source, rev, h)}`, `shared = {h}`) still yields 42 states and 0 cycles because `RowFor` serializes both transactions first.
- **Deferred collector on `OLD.artifact_sha256` while holding the row lock (`Lifecycle.qnt:109, 114, 119-166`)**: Migration 078 defines `html_artifact_content_gc` as `AFTER DELETE OR UPDATE ON page_content DEFERRABLE INITIALLY DEFERRED` (`db/migrations/078_html_artifacts.sql:46-48`), with no `OF artifact_sha256` filter. Every `UPDATE` on `page_content` queues `collect_html_artifact_blob()`, which reads `target_sha := OLD.artifact_sha256` (`078_html_artifacts.sql:32`) and executes `PERFORM 1 FROM html_artifact_blobs WHERE sha256=target_sha FOR UPDATE` (`078_html_artifacts.sql:36`) inside `CommitTransaction` before row locks are released.
- **Modeling `target_sha` as `cur.map(r => r.hash)` (`Lifecycle.qnt:98, 109`)**: `touch` acquires `t.row = t.source` in `RowFor` before `LinkFor` reads `cur`. Every operation that mutates `own(p)` for an existing page `p` (`remove`, `rewrite`, `restore`, `touch`) must hold `row = p`, while `upload` and `copy` write only to fresh destination identities (`Lifecycle.qnt:57-58`). No concurrent transaction can change `own(t.source)` while `touch` holds `t.row`, so `cur.map(r => r.hash)` equals `OLD.artifact_sha256` at `LinkFor` and at `COMMIT`. `t.row` remains set until `CommitFor` resets `tx[i]` (`Lifecycle.qnt:165`), keeping the page row locked throughout `ChooseGcFor`, `LockGcFor`, and `CheckGcFor`.

### 2. Does `pageFirst=true` match `replaceBinaryContent`?

Yes.

- **`BeginFor` -> `RowFor` (`Lifecycle.qnt:61, 70, 86-91`)**: For `op == "rewrite"` with `pageFirst == true`, `rowBeforeUpsert("rewrite")` is `true`. `BeginFor` starts in `"row"`, and `RowFor` acquires `row = t.source` before transitioning to `"upsert"` (or directly to `"done"` without upserting when `!found`). This matches `server/content/binaryPages.ts:80-84`: `SELECT path, space_slug, rev, body, deleted FROM page_content WHERE page_id = $1 FOR UPDATE`, `if (!row || row.deleted) throw notFound('page')`, and only then `const blob = await newBlob()`. Both `replaceFilePage` (`server/filePages.ts:67`) and `writeFilePageBytes` (`server/content/binaryPages.ts:121`) pass `storeFilePageBlob` as `newBlob`.
- **`UpsertFor` (`Lifecycle.qnt:76-82`)**: While holding `row = t.source`, `UpsertFor` acquires `exclusive = Set(t.hash)`, sets `made = Set()` if `blobs.contains(t.hash)` else `Set(t.hash)`, and transitions to `"link"`. This matches `storeArtifactBlob` (`server/htmlArtifactStore.ts:16`): `INSERT INTO html_artifact_blobs (sha256, bytes) VALUES ($1,$2) ON CONFLICT (sha256) DO UPDATE SET sha256=EXCLUDED.sha256` locks the existing tuple `FOR UPDATE` (since `sha256` is the primary key) and does not fire the `AFTER INSERT` trigger `html_artifact_blob_created_gc` on the conflict-update branch.
- **`LinkFor` and GC (`Lifecycle.qnt:95-115`)**: `LinkFor` replaces `cur` (`rev = 0`), adds `(source, rev, h)` (`binaryPages.ts:105, 110`), holds `shared = Set(h)` (`078_html_artifacts.sql:18-19`), and sets `todo = removes.map(r => r.hash).union(t.made)`. Even on a same-byte replace (`h == OLD.artifact_sha256`), `removes.map(r => r.hash)` puts `{h}` in `todo`, matching `html_artifact_content_gc` firing on `UPDATE page_content`.
- **`restoreFilePageVersion` (`server/filePages.ts:77-95`)**: Calls `replaceBinaryContent(id, async () => blob, ...)` (`filePages.ts:89`), which locks `page_content` `FOR UPDATE` first, takes `FOR KEY SHARE` on `blob.sha256` at `UPDATE` / `insertVersion`, and locks `OLD.artifact_sha256` `FOR UPDATE` in the deferred collector at `COMMIT`. It also respects page-before-blob lock order.

### 3. Does `touch` cover `indexPage.ts`, or is a second ordinary writer needed?

`touch` is sufficient; no second ordinary writer operation is needed.

In `server/indexV2/indexPage.ts:82-155`, `writeIndex` executes:
1. `SELECT ... FROM page_content c WHERE c.page_id = $1 FOR UPDATE OF c` (line 83-86), locking `page_content` first.
2. `SELECT space_slug, path, kind FROM pages_index WHERE id = $1 FOR NO KEY UPDATE` (line 99). `replaceBinaryContent` also locks `page_content` (line 81) before updating `pages_index` (line 107), so `pages_index` introduces no reverse order.
3. `SELECT id FROM pages_index WHERE id = ANY($1::text[]) ORDER BY id FOR KEY SHARE NOWAIT` (line 112), which uses `NOWAIT` and aborts immediately on `55P03` without waiting (`indexPage.ts:175-177`).
4. `SELECT size FROM html_artifact_blobs WHERE sha256=$1` (line 134), an unlocked MVCC read.
5. `UPDATE page_content SET indexed_rev = rev, index_attempts = 0, index_retry_at = now() WHERE page_id = $1` (line 152), with `artifact_sha256` unchanged and no `insertVersion`.
6. `await run.commit()` (line 73), firing `collect_html_artifact_blob()` on `OLD.artifact_sha256` while holding `page_content`.

Its lock acquisition and deferred-trigger behavior on `(page_content, html_artifact_blobs)` is isomorphic to `touch`. Furthermore, two concurrent `touch` transactions cannot cycle either on one page (serialized at `RowFor`) or across two pages sharing blob `H` (disjoint page rows, no `shared` lock, and a single `exclusive(H)` lock at `LockGcFor`).

### 4. Is `n=2, hashes=1` enough, or can a cycle require three transactions?

`n=2, hashes=1` is sufficient; `touch` cannot enter a wait-for cycle of any length (`2, 3, ...`) under `pageFirst = true` for any `n` or `hashes`.

Proof from `Lifecycle.qnt`:
1. Under `pageFirst = true`, every operation in `{touch, rewrite, remove, copy, restore}` starts in `phase = "row"` with `row = 0, exclusive = Set(), shared = Set()`, and `{upload, orphan, rollback}` never enter `phase = "row"`. No operation re-enters `phase = "row"`. Any transaction with an outgoing page-row wait edge (`a.phase == "row" and a.source == b.row`, `Lifecycle.qnt:177`) holds zero locks, so its in-degree in `waitsFor` is 0 and it cannot participate in any cycle.
2. Every cycle under `pageFirst = true` therefore uses only blob-lock edges.
3. Before `LockGcFor`, `touch` holds `exclusive = Set()` and `shared = Set()`, so its in-degree among blob-lock edges is 0. At `LockGcFor`, `touch` acquires `exclusive` on its sole target hash `fired = cur.map(r => r.hash)` (cardinality 1). At `CheckGcFor`, `unused` is `false` (`cur` remains in `view(i)`), `todo` becomes `Set()`, and `CommitFor` requires no further lock (out-degree 0). Thus `touch` has either in-degree 0 or out-degree 0 in the blob-lock wait graph at every state and cannot belong to any cycle of any length.

Exhaustive Python state-space checks confirmed 0 cycles involving `touch` under `pageFirst = true` across `n = 3, hashes = 1` (`(touch, rewrite, remove)` on 1 page: 147 states; on 2 pages: 294 states; `(touch, rewrite, copy)`: 144 states; `(touch, rewrite, upload)`: 168 states) and `n = 3, hashes = 2` (`(touch, rewrite, remove)` on 2 pages: 2,940 states, where only the pre-existing 2-hash GC cycle between `rewrite` and `remove` occurs). Under `pageFirst = false`, a single-page cycle between `touch` and `rewrite` requires `tx2.hash == OLD.artifact_sha256` (`hashes = 1`), making `n = 2, hashes = 1` the exact minimal bound.

### 5. Is the witness (`TouchReplaceOldOrder`) meaningful?

Yes. In `TouchReplaceOldOrder` (`n = 2, hashes = 1, scenario = "touchReplace", pageFirst = false`), the shortest counterexample trace reaches the exact reproduced product cycle in 6 steps from `init` (`refs = {(1, 0, 1), (1, 1, 1)}`, `blobs = {1}`):

```text
Step 0 (init):          tx1(idle)                                        tx2(idle)
Step 1 (BeginFor(1)):   tx1(phase="row", op="touch", source=1)           tx2(idle)
Step 2 (RowFor(1)):     tx1(phase="link", row=1)                         tx2(idle)
Step 3 (LinkFor(1)):    tx1(phase="gc", row=1, todo={1})                 tx2(idle)
Step 4 (ChooseGcFor(1)):tx1(phase="lockgc", row=1, wanted=1, todo={1})   tx2(idle)
Step 5 (BeginFor(2)):   tx1(phase="lockgc", row=1, wanted=1, todo={1})   tx2(phase="upsert", op="rewrite", source=1, hash=1)
Step 6 (UpsertFor(2)):  tx1(phase="lockgc", row=1, wanted=1, todo={1})   tx2(phase="row", source=1, exclusive={1})
```

At Step 6:
- `waitsFor(1, 2)` holds (`Lifecycle.qnt:174, 178`): `tx1` at `lockgc` wants `exclusive` on blob `1` (`078_html_artifacts.sql:36` `FOR UPDATE`), which `tx2` holds from `UpsertFor(2)` (`htmlArtifactStore.ts:16` `ON CONFLICT DO UPDATE`).
- `waitsFor(2, 1)` holds (`Lifecycle.qnt:177`): `tx2` at `row` wants `source = 1` (`binaryPages.ts:81` `FOR UPDATE`), which `tx1` holds (`tx1.row == 1`).

In `TouchReplace` (`pageFirst = true`), `inCycle(i)` is `false` across all 42 reachable states and neither transaction is `"rollback"`, so `AbortFor` (`Lifecycle.qnt:181-184`) is never enabled; `live` (`progress and eventualGc`) holds strictly by both transactions committing.

### 6. Does anything weaken an existing property, bound, or witness?

No.

- Every existing module keeps its prior `n`, `hashes`, flags, and checked properties in `quint/artifact-gc/check-model.py:12-23`, with `pageFirst = true` added to match the amended product code (`Lifecycle.qnt:220-256`).
- Comparing full state graphs before and after `model-diff-2aaa4f09.patch` shows 21 of the 23 pre-existing checks have identical state counts and witness depths (`Small=62`, `Scale=4872`, `Writer=41`, `Copy=31`, `History=48`, `Rewrite=26`, `Birth=8`, `Orphan=9`, `Rollback=5`, `Deadlock=738`, `UnsafeWitness=28`, `NoLock=69`, `LostHistory=61`, `NoGc=60`, `NoCommit=26`, `FkMasksGc=28`, `OverRetain=60`, `WriterNoLock=47`).
- Only `HistoryRace` (`tx1 = "restore"`, `tx2 = "rewrite"` on page 1) changes state count, dropping from 243 to 182 distinct states because `tx2` no longer upserts before acquiring row 1 (eliminating 6 old-order deadlock states). `HistoryRace` still satisfies `ALL` and `live`, and `history-race-witness` still violates `noHistoryRace` (`tx1.row == 1` while `tx2.phase == "row"` and `tx2.source == 1`).

DONE artifact-gc review
