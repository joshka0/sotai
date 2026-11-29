# Source-sync audit at the guard heads

This audit checks Foldkit `a653d32706c44b1891455b34b050d1c0f9906e54` and React `a94b764ed50dc1eee9baa8337903d66f9e5df812`.
It does not certify later target-branch commits.

## Source review

The comparison reads each guard's coverage from its verify skill.
For PDF OCR, it reads the exact path list in `check.sh`.
Each non-session guard has no covered-source difference between its sync commit and the checked head.
No new model, property, bound, mutant, covered path or sync marker is needed.
The earlier source review therefore applies to the same covered source at these heads.
This continuity check is not an independent review of the original formalization.

| Guard | Covered roots or files, Foldkit / React | Sync on Foldkit | Sync on React | Decision |
| --- | --- | --- | --- | --- |
| assistant-runtime | 61 / 61 | `e9e0d4fb` | `3c3931dc` | Keep reviewed binding |
| entra-sync | 13 / 13 | `e9e0d4fb` | `3c3931dc` | Keep reviewed binding |
| expected-principal-writes | 71 / 65 | `e9e0d4fb` | `3c3931dc` | Keep reviewed binding |
| mcp-transfer | 7 / 7 | `e9e0d4fb` | `3c3931dc` | Keep reviewed binding |
| page-index | 54 / 54 | `e9e0d4fb` | `3c3931dc` | Keep reviewed binding |
| page-write-order | 89 / 89 | `2845896c` | `3794e94d` | Keep reviewed binding |
| pdf-ocr | 17 / 17 | `e9e0d4fb` | `3c3931dc` | Keep reviewed binding |
| user-removal-fence | 55 / 55 | `e9e0d4fb` | `3c3931dc` | Keep reviewed binding |
| session-teardown | 8 / absent | `fb0d9693` | absent | MODEL CHANGE; do not rebind |

Directory coverage includes its tracked descendants.
The session guard applies its existing test exclusions separately.
Its covered source differs, and its import anchor names a deleted file.
Of 54 source anchors, only `MARKDOWN_IMPORT_WORK_SITE` has a missing path or out-of-range line.
The other 53 paths and line ranges still exist; that fact does not establish their current semantic binding.
Read [the session review requirements](session-teardown/review-needs-2026-11-10.md) before changing that model or binding.

## Advisory-lock inventory refresh

The earlier MCP rebind adds source captures for Entra sync and reminder scanning.
The refreshed inventory contains six callers on both builds.
The source positions below are identical at both checked heads.

| Caller | Source site | Key and model-step result |
| --- | --- | --- |
| Transfer permits | `server/assetTransfer/permits.ts:55`, `:57`, `:59`; constants `server/assetTransfer/limits.ts:44`, `:45` | Two-integer session locks, upload `590162` before slot `590163`. `First`, `Second` and `Exit` keep their order. |
| Authorization | `server/authorization/store.ts:32`, `:133` | Blocking two-integer transaction lock, namespace `590161`. Existing lock-order step stays unchanged. |
| Entra sync | `server/entraSync/runStore.ts:10`, `:76`, `:80` | Nonblocking two-integer session lock, namespace `590165`, schema hash; connection cleanup unlocks it. |
| Reminder scanner | `server/taskReminders/scanner.ts:16`, `:24` | Nonblocking two-integer transaction lock, namespace `590164`, schema hash. |
| Saved searches | `server/savedSearches.ts:35` | One-bigint transaction lock; separate PostgreSQL key domain from transfer's two-integer locks. |
| Assistant analytics | `server/assistant/analytics.ts:138` | One-bigint transaction lock; separate PostgreSQL key domain from transfer's two-integer locks. |

Entra `590165` and scanner `590164` differ from upload `590162` and slot `590163`.
Equal second-key hashes cannot make these distinct first-key namespaces contend.
Neither newly inventoried call adds a blocking transfer dependency.
`NamespaceDisjoint` retains its meaning. The `Locks` model needs no new step for this refresh.
`bindings.py` checks the closed caller inventory, exact key expressions and source-derived namespace disjointness.
The earlier report preserves the collision found before the product fix: [MCP transfer source audit](mcp-transfer/source-review-2026-11-09.md).
No session-teardown source-site metadata is refreshed; that change needs the separate model review.

## Execution environment

Heavy checks run only in the supplied Linux container workspace.
The runner switches between `guards-main` and `guards-react` in that workspace.
It asserts each full source hash before starting a build.
Checks run serially, with one TLC worker.

Portable Temurin `21.0.13+9`, Linux aarch64, is extracted under the container user's cache.
Archive SHA-256: `e3522e707fc7dbe2a72c30746b1e7068301a0213ecd213d4491f35a14eb55578`.
No system package is installed.
A command-local PATH selects Java and the Linux GNU timeout binary under its `gtimeout` name.
JVM options expose one processor and one parallel-GC thread.
The default heap cap is 3 GiB; existing command-specific heap flags remain.

The collector records each command's exit code and complete stdout/stderr.
It saves per-guard input hashes, TLC logs and source-binding diagnostics.
Source audits record exact sync hashes, coverage and changed paths.
No application build, database test or browser acceptance is claimed.

## Full main results

Checked head: `a653d32706c44b1891455b34b050d1c0f9906e54`.
Eight full guards exit 0. Session teardown exits 1 at its unchanged missing source anchor.
The historical before-rebind receipts disappeared from temporary storage after a session restart.
The table does not reconstruct those exits from commit messages.

| Guard | Decision | Historical before | lfs exit | Existing rebind or report commit |
| --- | --- | --- | --- | --- |
| assistant-runtime | Rebind retained | Not retained | 0 | `cf4ffced` |
| entra-sync | Rebind retained | Not retained | 0 | `a8c4dac7` |
| expected-principal-writes | Rebind retained | Not retained | 0 | `5de55160` |
| mcp-transfer | Rebind retained | Not retained | 0 | `a06cbbdf` |
| page-index | Rebind retained | Not retained | 0 | `170b4907` |
| page-write-order | Unchanged | Not retained | 0 | Unchanged |
| pdf-ocr | Rebind retained | Not retained | 0 | `a653d327` |
| session-teardown | MODEL CHANGE; unbound | Not retained | 1 | `5b7d5c01`, `d68f6829`, `ae92de81` |
| user-removal-fence | Rebind retained | Not retained | 0 | `a029589c` |

Session teardown passes all five models, ten witnesses and 42 mutants.
Its source check then prints:

```text
ERROR: source sync check: missing or external binding path: MARKDOWN_IMPORT_WORK_SITE
```

This is a source-binding failure, not a TLC counterexample.
Its model, source bindings, coverage and sync marker remain unchanged.
The independent reviewer needs the [source-step table and proposed spec changes](session-teardown/review-needs-2026-11-10.md).
No formalization approval is claimed by this lane.

The main receipt archive is `main-receipts-20261110.tar.gz`.
SHA-256: `65e5878b0d084778a6ee04e95194b6bc0a19af33cb5f1a2c4fd476fef39aeeda`.
It contains all nine command logs, detailed model logs, input hashes, source audit and toolchain metadata.
The private task summary gives the durable receipt location.
The React source audit also has zero drift; its full guard run remains active when this main report is written.
