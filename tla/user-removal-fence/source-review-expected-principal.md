# Expected-principal admission source review

Status: source review complete at `9d1fbf03cc7756a01f9a6320b36ed88fba69a82b`.
The final synchronized full gate exits 0 with one worker. All instances pass
and all mutants are caught. Final input hashes match the baseline.

The previous binding is `21c2431e4a294bc9742acec458c2b7fcc598e77f`.
The bounded model, both configurations and all twelve mutants are unchanged.
The complete baseline passes MC (384396 states), Recovery (88 states), and
12/12 mutants. It exits 2 for the three covered source changes below.
The exact inputs and logs are in `receipts/expected-principal-rebind/baseline/`.

| Covered change | Order checked | Effect on the fence |
| --- | --- | --- |
| `server/auth/http.ts:forward` | Read the session and check the declaration before `authTransaction`, the sign-in limiter and Better Auth. | The new read takes no user-row lock and writes no row. Refusal never enters the modeled writer. Accepted work keeps its queued transaction and adapter fence. |
| `server/auth/identity.ts` | A session declaration is checked before `attach` and before returning an identity. PAT verification gets a callback before usage recording. MCP OAuth checks before its agent-binding transaction. | Each existing personal write still uses the same adapter or authorization transaction. No queue or fence moves. |
| `server/auth/tokens.ts:verifyPersonalToken` | A read-only lookup of an immutable token owner precedes the precondition callback and `verifyApiKey`. | The lookup takes no explicit row lock. It grants no authority. The plugin still validates the token and its existing fenced adapter records use. |

The new `server/auth/expectedPrincipal.ts` and `shared/expectedPrincipal.ts`
contain the precondition and typed refusal. Neither can write storage, take a
lock or enter the authorization queue. Add both files to this model's source
coverage so future changes at that boundary require review.

The shared port moved unchanged to `shared/ports.ts` in `ba76d881`.
The default remains 4870. The collab upgrade handler moved in `7ad794bf`.
These moves do not introduce a personal-data writer. The API and Discard
moves are client code and do not participate in this server fence.

`Fence` remains the enabled-user `FOR SHARE` read in the writer's transaction.
Removal still takes its target `FOR UPDATE` after entering the authorization
queue. No check replaces either lock. No commit, rollback, terminal update,
run cancellation or writer ownership changes. Refusal happens before a write
begins; it is not counted as completion of a begun write.

This model does not prove the new principal comparison or browser retirement.
The independent expected-principal model and acceptance gate own those checks.
Per-user ownership of old offline records is outside this change.
