# Mirror-free page write model

Model commit: `cc52e45`. Gate commit `13f261c` also removes the retired mirror
labels from the trace formatter. No product code or verify-skill binding was
edited by the gate author.

## Changes

ADR 0007, amendment 2026-10-23, removes the mirror. `PageMirror.tla`, mirror
state, file images, jobs, workers, retry bounds, actions and fairness clauses
are removed. The subtree model keeps paths, revisions, locks and structural
completion. No disk state remains in either model.

Rules 9, 10, 11 and 20 keep their numbers and say
"Removed (ADR 0007, amendment 2026-10-23)". Rules 16, 18 and 19 retain their
non-mirror requirements. The pending list at the end of
`tla/page-write-order/PROTOCOL.md` names every removed rule or rule part.

Removed properties: `MirrorMonotonic`, `MirrorNoResurrection`,
`FileMonotonic`, `QuietMirrorMatches`, `MirrorConverges`, and their tree
counterparts `TreeNoResurrection`, `TreeQuietMatches`, `TreeFileMonotonic`
and `TreeConverges`. `TreeBegunCompletes` is retained: it is structural
liveness, not a mirror property. Every other invariant and property remains.

| Removed mutant | Reason |
|---|---|
| `delete-skips-mirror` | No mirror queue exists. |
| `mirror-clears-late` | No mirror job or read exists. |
| `mirror-keeps-old-path` | No page file exists. |
| `mirror-stops-on-failure` | No mirror write or retry exists. |
| `mirror-two-writers` | No mirror worker exists. |
| `mirror-writes-own-rev` | No mirror read or file revision exists. |
| `tree-child-no-mirror-job` | No subtree mirror job exists. |
| `tree-directory-rename` | No directory rename exists. |
| `tree-mirror-copies-file` | No old file or tree mirror reader exists. |
| `relink-reads-mirror` | `Target` and `BodyObserved` have no file reader or mirror value. |

`mcp-reads-mirror` was not present in the starting mutant catalogue. MCP
remains a full-body replace and `mcp-skips-room` remains a caught mutant.

Two historical mutant names stay, with inputs that still exist:

- `room-seeded-from-file` builds a new Yjs document from `pgBody`, instead of
  loading its snapshot. It still breaks `NoDuplicateText`.
- `untrash-reads-file` uses an old cached body instead of the locked row.
  It still breaks `NoLostUpdate`. The cache stands for an unlocked stale
  source; it contains no file state.

Every other mutant keeps its switch and expected failure. The edit labels,
requests, reopen bounds, quiet-period ticks and subtree size are unchanged.
Removing mirror states reduces the explored state counts. This is a change
to the promised storage contract, not a reduced bound on retained behavior.

`check.sh` now enumerates mutant configs from the source directory. It still
runs TLC in its scratch directory. This prevents retired configs in an old
`.run/mutants/` from re-entering a later run. No sync guard was bypassed.

## Verification

Before the change, the real command returned 2 after six instance passes
and 28 caught mutants. The original summary is retained in
`artifacts/model-before.txt`.

After the change, `bash tla/page-write-order/check.sh` returned 2. Exact
output follows. All six instances pass and all 18 kept mutants are caught.
The final failure is the code-binding guard, not a model violation.

```text
MC-mcp.cfg: PASS: no violation (1155 distinct states)
MC-reopen.cfg: PASS: no violation (1621 distinct states)
MC-structure.cfg: PASS: no violation (3913 distinct states)
MC-timer.cfg: PASS: no violation (93 distinct states)
MC.cfg: PASS: no violation (5658 distinct states)
Tree.cfg: PASS: no violation (90 distinct states)
caught   authz-event-dropped (Invariant AuthzWithContent is violated)
caught   authz-event-second-tx (Invariant AuthzWithContent is violated)
caught   flush-overwrites (Invariant NoLostUpdate is violated)
caught   lock-order-inverted (Deadlock reached)
caught   mcp-skips-room (Invariant ReplaceHolds is violated)
caught   no-deleted-check (Invariant NoResurrection is violated)
caught   put-skips-room (Invariant ReplaceHolds is violated)
caught   read-before-lock (Invariant NoLostUpdate is violated)
caught   restore-resets-snapshot (Invariant RestoreHolds is violated)
caught   retry-gives-up (Temporal properties were violated)
caught   room-seeded-from-file (Invariant NoDuplicateText is violated)
caught   snapshot-separate-tx (Invariant SnapshotMatchesBody is violated)
caught   timer-armed-on-edit (Temporal properties were violated)
caught   timer-not-restarted (Invariant TimerWaitsQuiet is violated)
caught   tree-child-rev-not-bumped (Invariant TreeRevFollowsPath is violated)
caught   tree-no-authz-tail (Deadlock reached)
caught   untrash-reads-file (Invariant NoLostUpdate is violated)
caught   version-after-commit (Invariant ExplicitVersions is violated)
STALE: layer 1 code exists, but the sync commit is pending. Bind the model to it:
  ./server/storage.ts
  ./server/collab.ts
  ./server/content/history.ts
  ./server/content/pagePath.ts
  ./server/content/versions.ts
  ./server/content/pageContent.ts
  ./server/content/mirror.ts
  ./server/content/moveContent.ts
  ./server/content/restoreVersion.ts
  ./server/content/import.ts
  ./server/trash/restoreText.ts
  ./server/index.ts
  ./db/migrations/052_page_content.sql
  ./db/migrations/053_page_content_ydoc.sql
  ./e2e/content-store/harness.ts
```

The focused regression invocation at `9df70b3` repeats the same six
instance passes and 18 caught mutants, then returns 2. Its complete output
is retained in [model-regression.txt](artifacts/model-regression.txt).

## Binding conflict

The brief requires exit 0 and forbids code-binding edits. The verify skill
still has `Sync commit: pending`, while product code already contains
`page_content` and `page_versions`. Under those inputs, the unmodified guard
must return 2. Both requirements cannot hold at once in this checkout.

The gate author leaves the guard RED. The implementer must review and rebind
retained rules, remove obsolete mirror bindings and update the sync commit.
The whole `.claude/skills/verify-page-write-order/SKILL.md` is unchanged.
The model pass is design evidence. It is not proof that current product code
follows the mirror-free protocol.
