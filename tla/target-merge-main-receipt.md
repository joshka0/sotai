# Settled target merge guard receipt

Target source: `f6ea79e50dafbd19a0c1e268a439f0d63a0f4baa`. Prepared verification candidate: `da4cfc66b3cfb89f107107e85c738f982384ec5f`.
3 of 9 full guards pass on this source. Unverified sync markers retain their prior commits.
All model and CFG files remain byte-identical to the earlier formal branch head. All bounds, invariants, temporal properties, witnesses and mutants remain.

| Guard | Model decision | Full result | Wall seconds | Binding | Metadata commit |
| --- | --- | --- | --- | --- | --- |
| assistant-runtime | Rebind | 124 (19-minute timeout) | 1140.012 | held | `9b8bc26b` |
| entra-sync | Rebind | 0 | 424.827 | bound | `e3ee77f9` |
| expected-principal-writes | Rebind | 0 | 31.908 | bound | `3eb2600a` |
| mcp-transfer | Rebind | 0 | 433.646 | bound | `20d2eeff` |
| page-index | Rebind | interrupted (Docker runner 137) | — | held | `1d82e561` |
| page-write-order | Rebind | not run | — | held | `a4d7ba1e` |
| pdf-ocr | Rebind | not run | — | held | `8161b023` |
| session-teardown | Rebind | not run | — | held | `61555ef1` |
| user-removal-fence | Rebind | not run | — | held | `ba3bf634` |

## Result limits

- Exit 124 is the external 1140-second timeout outcome. The full guard did not complete.
- Docker runner 137 records interruption when the shared container was recreated. It is not a completed guard exit.
- A not-run row has no current-head result. Earlier receipts do not replace it.
- The existing Orb workspace 8 mount disappeared after container recreation. No new checkout or workspace was created.
- These are bounded model checks and source reviews. They do not replace the feature runtime gates.

Eighteen assistant positive instances pass before timeout. MC is incomplete; Lifecycle and all 39 mutants are not reached. Page-index logs seven positive configurations before interruption. The full guard has no result. The native session model keeps its earlier CLEAN review and historical ea327657 receipt; this merge has no fresh session guard receipt.

## Source review and resource changes

See [the source-step review](source-sync-target-merge-main-2026-11-10.md). The transfer README now lists sync 590165 and reminder 590164 beside upload 590162 and slot 590163. Different first keys prevent contention; no Locks action or bound changes.

The [retirement inventory](session-teardown/native-retirement-binding-sites.md) lists all fourteen refreshed path:line sites and each preserved model step.

Assistant MC and Lifecycle use a 5 GiB heap; other configurations keep 3 GiB. TLC keeps one worker. Page-index uses 3 GiB, one processor and SerialGC, with `-lncheck final`. It retains every full temporal obligation. No case is omitted or accepted from cache.

## Reproduce

After the existing sandgate workspace 8 mount is restored, select the prepared candidate in that workspace. Run each unfinished guard separately with the cached Temurin 21 JDK, one TLC worker, and an external 1140-second limit. Keep all existing configurations and properties.

```sh
ASSISTANT_TLC_WORKERS=1 JAVA_TOOL_OPTIONS="-XX:ActiveProcessorCount=1 -XX:ParallelGCThreads=1 -Xmx3g" \
  gtimeout --kill-after=10s 1140s bash tla/GUARD/check.sh
```

The JDK and gtimeout helper must be first on PATH. The recorded [machine-readable results](target-merge-main-results.json) distinguish tested and unrun candidates. The operator retains full Linux receipts outside Git.
