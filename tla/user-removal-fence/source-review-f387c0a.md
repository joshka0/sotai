# Content ingest source review at f387c0a

Reviewed source: `f387c0ab25a2bbe345cb985807fc5066a1c3a114`.
Previous sync: `e169d871ae0f5a24176b1da79b9798ed214e2575`.
The covered diff has six files. No model action, property, bound or mutant
needs a change.

| Covered file | Source change and mapping |
| --- | --- |
| `server/authorization/store.ts:112-137` | Takes the process queue, then a database advisory lock, then invokes the callback. Nested transactions reuse the client. An unqueued personal write still cannot enter the queue. |
| `server/authorization/removeUser.ts:22-66` | Deletes the user's transfer reservation and sessions after the exclusive user lock. Chunk deletion cascades. All deletes and the tombstone commit together. |
| `server/auth/identity.ts:132-183` | Refreshes kernel state before resolution. Raw token and R03 session checks are read-only. They take no personal-data lock and create no rows. |
| `server/auth/tokens.ts:104-109` | Reads the hashed token's current scope, owner, enabled state and expiry. Existing fenced token creation is unchanged. |
| `db/migrations/060_content_ingest.sql` | Adds transfer staging and authorization revision storage. Sessions reference their owner; chunks cascade from sessions. |
| `package.json` | Adds the two ingest gate commands. No fence dependency or runtime setting changes. |

## Queue abstraction

The model's single `queue` now represents admission through the shared
database authorization lock. Each process's promise queue precedes that
lock. A waiter holds no user lock, and no callback enters another process's
promise queue. Hiding the process-queue wait adds no lock inversion.
`Enter` and `RemovalEnter` still precede `Fence` and `RemovalLock`.
Unqueued writes still use only their owner's row and do not wait for this
database queue. The bounded fairness assumption still requires database work
to finish; it does not prove availability under permanent database failure.

Transfer begin, chunk, cancel and completion use `session.ts:asEnabledUser`
inside authorization admission. Their personal writes use the generic queued
writer actions. Removal deletes their rows under its exclusive user lock.
The reservation/session lock suffix and cross-replica transfer operations
belong to `tla/mcp-transfer/Locks.tla`; this model does not prove that suffix.
System expiry changes existing rows and deletes chunks. It cannot recreate
staging after removal. Coverage includes these added writer dependencies.

The session branch at `identity.ts:148-150` checks token, owner and expiry.
It does not replace `withPersonalDataWrite` or its enabled-user `FOR SHARE`.
The transfer caller rejects sessions through its write-scope requirement.

Run cancellation and all three conditional terminal SQL updates match the
previous binding. The original eight fence mutants and four terminal mutants
remain unchanged. Results and commands are in `receipts/f387c0a-rebind/`.
