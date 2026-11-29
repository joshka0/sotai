# Source review at be9c765

Reviewed source: `be9c76542829853a4cc5c08d63577d222b237530`.
This task changes no product code or E2E tests.

## Fixed source order

| Source | Model binding |
| --- | --- |
| `runtimePolicy.ts:40-44` | `CacheChecksRevision = TRUE`; adoption drops equal or older replies. |
| `runtimePolicy.ts:43,57,92` | `ColdReadsNotify = TRUE`; both cold reads and saves use adoption and listeners. |
| `runtimePolicy.ts:41-44`, `runtimeRoutes.ts:40-42` | A delayed save returns the policy in effect. Each writer retains that returned shutdown target. |
| `runs.ts:399` | `AbortUnsettled = TRUE`; policy changes abort other runtimes until their done promise settles. |
| `runs.ts:404` | `ShutdownTracksUnsettled = TRUE`; terminal status alone no longer removes a pending save from shutdown. |
| `runs.ts:316-317` | The settled flag changes immediately before done resolution, after terminal emission. |
| `runs.ts:375-379` | Stop still aborts running status, but awaits done even for a terminal status with pending storage. |

Cursor send, Bedrock send, and the shared tool entry retain their synchronous
abort-before-start checks. `CursorChecksBeforeSend` and `ToolChecksBeforeCall`
remain `TRUE`. Runtime selection, terminal emission, and the shutdown timer
remain unchanged. The other positive constants remain `TRUE` for the reasons
in the earlier source review.

The revised model applies the same adoption decision to reads and writes.
It notifies listeners only for adopted revisions. A PUT's shutdown target is
the returned policy, which can be newer than its own stored row.

## Remaining callback boundary

The new trace reaches this order:

1. Cursor starts a run and queues a tool callback.
2. The adapter returns an error.
3. Terminal storage and emission finish. The run becomes settled.
4. Off is adopted. The listener skips the settled run.
5. The queued callback starts with an unaborted signal.

Source references:

- `runs.ts:316-317` marks settlement without aborting the run signal.
- `runs.ts:399` excludes settled runs from later policy aborts.
- `tools.ts:232` checks only the signal before dispatch.
- `tools.ts:233-235` closes transports without closing the local call entry.
- `cursorRuntime.ts:213` wraps `agent.close()` in a promise.

The pinned `@cursor/sdk` 1.0.35 declaration has `close(): void` and a separate
asynchronous-disposal method. The wrapper therefore does not wait for SDK
disposal. The official reference describes close as starting disposal without
waiting. [Pinned declaration](https://unpkg.com/@cursor/sdk@1.0.35/dist/esm/agent.d.ts),
[SDK resource management](https://cursor.com/docs/sdk/typescript).

The model conservatively permits delayed callbacks after the adapter returns.
Neither the app guard nor the cited close contract establishes quiescence at
settlement. Actual callback delivery after this point is not independently
reproduced. This is a conditional model counterexample, not a runtime test.
Do not suppress the schedule without a verified SDK guarantee.

A local boundary that refuses calls after handle close or lifecycle settlement
would establish the required condition without relying on SDK scheduling.
That product change is outside this task's write scope.

## Commands and limits

- `bash tla/assistant-runtime/check.sh` exits 1 at `Cursor.cfg`.
- `bash tla/assistant-runtime/check.sh mutants` exits 0; all nine mutants are caught.
- The policy/storage projection passes 790,471 states at depth 19.
- That projection has two policy updates, two cold reads, and zero outbound starts.
- Full current-source lifecycle certification stops at the callback counterexample.
- The full lifecycle pass at source `564040f` remains historical.

Current receipts are in `receipts/be9c765/`. The sync marker stays pending.
