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

## Page-write mapping

| Source | Code quote | Model step |
|---|---|---|
| `server/content/pageContent.ts:100-108` | `type WriteScope = 'own' | Db`; `transactionClient() ?? 'own'` | Own SQL transaction or explicit authorization client; no implicit SQL nesting. |
| `server/content/pageContent.ts:156-169` | `WHERE page_id = $1 FOR UPDATE`; `if (current.deleted)` | BodyLock and BodyCommit retain row-lock and deleted-page checks. |
| `server/content/roomSaveOwner.ts:99-107,148-151` | `const ok = await persist({ version });`; `if (seen !== updates) return;` | Failed saves retain dirty work; consume only the matching generation. |
| `server/authorization/store.ts:138,153` | `await admitCredentialWrite(client);`; `await client.query('ROLLBACK')` | CredentialRefuse at l2/d2/r2 releases this request's locks without domain writes. |

BegunCompletes previously promised commit or domain completion after the first lock.
It now permits credential refusal after that lock. Admitted body and snapshot work retain their existing order.
Credential validity is a nondeterministic admission outcome here; CredentialAdmission owns revocation timing and request isolation.
The existing fairness assumes progressing database operations and eventual successful background persistence.
It does not force credential acceptance or make an unavailable database available.
No ambient nested explicit save or nested SQL commit is claimed.

## Limits

This is source review plus a bounded model repair, not runtime acceptance or a completed source rebind.
Page storage, credential admission and removal each retain their own properties and bounds.
The expected-principal p2 rule follows ADR 0021:161-164: captured intent must match the admitted actor.
A matching in-flight request may be admitted after client retirement. Operator confirmation remains with the parent.
