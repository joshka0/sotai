# Credential admission source review

Reviewed product: `b4a33f9bf35227909138b06f45ac858f08f460e7` (Foldkit main build).
This note replaces the review of `3d85ebc1`. Source binding is not advanced.

## Transaction ownership

| Source | Code quote | Modeled meaning |
|---|---|---|
| `server/db/pool.ts:185,192-208` | `type Db = Pick<PoolClient, 'query'>`; `withTransaction does not nest` | Every SQL transaction owns one explicit client and checks before its callback. |
| `server/authorization/store.ts:122` | `if (activeContext()) return fn();` | Only an existing authorization transaction can share queue admission. |
| `server/authorization/store.ts:133-139` | `pg_advisory_xact_lock`; `await admitCredentialWrite(client);` | Queue and fresh state precede admission; domain work follows it. |
| `server/auth/writeAdmission.ts:10-11` | `credentialHolds(request.headers, request.identity, 'write', client)` | The initiating credential is checked on the write client; failure throws before domain work. |
| `server/auth/writeCredential.ts:17-24` | `the initiating credential changed`; `headers: captured` | Identity cannot switch credentials; each request retains copied headers. |
| `server/db/transactionContext.ts:15-20` | `current.active = false`; `await commit();` | Finished scopes cannot be reused; callbacks follow commit. |
| `server/authorization/store.ts:141-154` | `commit.command !== 'COMMIT'`; `for (const action of tx.afterCommit) action();` | Confirm COMMIT before publication; release on failure too. |

## Removal mapping

| Source | Code quote | Model step |
|---|---|---|
| `server/authorization/removeUser.ts:19-20` | `removeUser opens its own transaction`; `S.transaction(() => removeUserWrites` | Removal enters the authorization queue first. |
| `server/authorization/removeUser.ts:40-53` | `WHERE id::text=$1 FOR UPDATE`; `disabled=true` | RemovalLock precedes personal DELETEs and the disabled tombstone. |
| `server/auth/personalData.ts:17-31` | `if (outer) return fencedWrite(outer, userId, write);`; `disabled = false FOR SHARE` | Personal writes use the existing client or open one transaction, then take the enabled-user fence. |
| `server/authorization/removeUser.ts:58-61` | `cancelRemovedUserRuns(user.id).then(resolve, reject)` | After COMMIT, removal starts cancellation and closes live connections. |
| `server/authorization/store.ts:138,153` | `await admitCredentialWrite(client);`; `await client.query('ROLLBACK')` | RemovalRefuse ends before FOR UPDATE, tombstone or run cancellation. |

RemovalCompletes previously required every queued removal to commit and cancel runs.
It now permits refusal before domain work. A refused removal does not disable the target or delete its rows.
Credential validity is nondeterministic here; CredentialAdmission separately models initiating credentials and revocation.
Existing writer refusal and enabled-user fences remain. The queue nests; the SQL transaction helper does not.
Removal completion covers the modeled cancellation step, not the external cleanup promise or its bounded shutdown error.

## Limits

This is source review plus a bounded model repair, not runtime acceptance or a completed source rebind.
Page storage, credential admission and removal each retain their own properties and bounds.
The expected-principal p2 rule follows ADR 0021:161-164: captured intent must match the admitted actor.
A matching in-flight request may be admitted after client retirement. Operator confirmation remains with the parent.
