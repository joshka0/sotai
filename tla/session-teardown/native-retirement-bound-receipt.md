# Native teardown binding receipt

The full guard exits 0 at `ea32765795cfa18b3af0ffea5acaa1eb33ecf0f8`.
One complete run takes 324.163 monotonic seconds, with one TLC worker and no timeout.
The cross-family review of `8cab3b65` / `e4b087a8` is CLEAN.

| Check | Before binding | Bound result |
| --- | --- | --- |
| Full session-teardown guard | Exit 1: deleted import anchor | Exit 0 |
| Positive configurations | Eight pass | Nine pass |
| Witnesses | 23 reached | 23 reached |
| Mutants | 65 exact catches | 65 exact catches |
| Source sync | Missing import path | In sync with reviewed `e4b087a8` |

## Fourth native profile

`NativeBoardStored.cfg` uses one board key, one independent stored key, import off, Workers={} and WorkKinds={}. Fault is none.
It checks all 24 progress/native safety invariants and all three existing temporal properties.
TLC completes this profile in 1 minute 58 seconds, with 558,204 distinct states and no error.
The previous eight positive configurations, every witness and every mutant configuration remain unchanged.
The TLA model code remains identical to the CLEAN review.

## Source binding

The sync marker is `e4b087a84957f5bda50fdee53fa530562c16fdbd`.
All covered product source is unchanged from that reviewed head.
`MARKDOWN_IMPORT_WORK_SITE` now locates native import registration at `web/src/app/sidebar/page/importCommand.ts:54`.
The binding keeps all 54 original site identifiers, refreshes 36 locations and adds 30 sites: 84 sites total.
The seven captured-outcome sites join the 23 native sites.
[The site audit](native-retirement-binding-sites.md) lists each refresh and addition.

Coverage and test exclusions are unchanged.
The strict source comparison still checks tracked, staged and untracked changes with null-delimited paths and rename folding disabled.
Only its required site inventory grows.
The README companion section moves intact to [the companion record](companion-models.md), with historical binding labels.

## Reproduce

Run from the repository root with a JDK on PATH:

```sh
bash tla/session-teardown/check.sh
```

This receipt runs in lfs orb workspace 8 with the cached portable JDK.
Every JVM uses one TLC worker, one active processor, Serial GC and a 1536 MiB heap.
The external timer has a 19-minute cutoff; this run does not reach it.
The run starts at 2026-11-10 10:35:24 UTC and ends at 10:40:48 UTC.
All 97 formal rows pass: nine positive configurations, 23 witnesses and 65 mutants.
The guard then verifies source sync and returns 0.
No Java process remains in workspace 8 after completion.

Archive: `ea327657-bound-exit0.tar.gz` in the task evidence store outside the worktree.
SHA256: `bd1b8cd440a326528b2d52e5ccc356d9a58bde9eff376081bf1c121904cdf412`.
All 107 checker input hashes and 215 receipt-file hashes verify.
The archive excludes stale diagnostic files and JVM state.
This is one bounded formal run plus source sync, not runtime replay or browser acceptance.
