# Bedrock layer 3 removal-fence review

Reviewed source: `a74d65d8f099c943e90403bd5d3de75a6f1600c0`.
Previous reviewed source: `e169d871ae0f5a24176b1da79b9798ed214e2575`.
The implementer's binding is commit `29873c2`. This review checks its claim
against the source, rather than relying on that commit message.

## Covered changes

| File | Change | Effect on the fence model |
| --- | --- | --- |
| `server/assistant/cursorRuntime.ts:174` | The prompt no longer takes the tool-name array. | No transaction, user lock or terminal ordering changes. |
| `server/assistant/routes.ts:100` | Admission no longer takes the run mode. | The call still precedes conversation writes and fenced run insertion. |
| `server/assistant/store.ts:165` | The public insert adds runtime and permits a null Cursor agent ID. | The same `withPersonalDataWrite` callback owns the entire insert. |
| `server/authorization/store.ts:87` | `commitRunWrite` wraps COMMIT. | The queue still precedes BEGIN and the user lock. A rejected guard rolls back. |
| `server/db/pool.ts:96` | `commitRunWrite` wraps COMMIT. | The existing transaction still owns every statement and its rollback. |

`server/db/runWrites.ts:57-64` checks the tool's signal and starts COMMIT
without yielding. It either starts the original commit or throws. It does
not add a write, skip the fence or acquire a user lock. Nested transactions
still reuse the active client. A tool scope tracks started COMMIT promises;
`server/assistant/tools.ts:238` waits for them after cancellation.
Coverage now includes both files because the COMMIT behavior depends on them.

The public insert still locks the enabled owner's row before its insert.
Removal still takes the exclusive user lock before deleting personal rows.
The new guard adds possible rollbacks, which the existing model already
permits. The five changes therefore preserve the modeled lock and fence order.
All original model actions, configurations, properties, bounds and 12 mutants
remain unchanged. The implementer's sync marker can remain at `a74d65d`.

## Separate runtime failure

The new content-write lifecycle is outside the personal-row model.
`update_page` uses an unqueued content transaction with no enabled-user share
lock (`server/content/pageContent.ts:129`). In `discardRun`, the terminal
event, settlement and registry eviction precede the wait for execution
(`server/assistant/runs.ts:280-290`). The new runtime projection finds a
content COMMIT completing after that terminal event. A passing personal-row
fence does not prove terminal or shutdown ordering for those writes.

## Results

The unchanged checker baseline exits 0. Both instances pass:
`MC.cfg` checks 384,396 distinct states at depth 36; `Recovery.cfg` checks
88 at depth 12. All 12 mutants fail their original expected property.
The baseline uses two workers and a checker-specific Java temp directory
through `JAVA_TOOL_OPTIONS`; it runs before script and coverage changes.
The raw baseline logs are retained in `receipts/bedrock-l3-rebind/baseline/`.
The final rerun result is recorded separately after the script changes.

The final full rerun also exits 0 after temp isolation and coverage updates.
Both state counts and depths match the baseline, and all 12 mutants are caught.
