# User removal: failure list

This list is the contract for ADR 0012. A separate gate author turns it into `gate:user-removal`. The implementer never edits the gate.

The gate starts the real server with Postgres, creates an admin and a target user, gives the target real data in every area below (pages edited, a space membership, page access grant, stars, notifications, saved search, assistant conversation, credentials, OAuth client and tokens, a share link, an invite, sessions, a linked OIDC account), then removes the target through the admin API and, in a second run, through SCIM. Each item is a failure. The gate passes when none happens.

## Removal

| Id | Failure |
|---|---|
| U1 | After removal, any row of the target's personal data listed in ADR 0012 still exists (checked table by table in Postgres). |
| U2 | After removal, the `users` row is missing, or keeps any of: original name, original email, username, image, password hash, OIDC subject, language, admin flag, or is not disabled. |
| U3 | Page history, versions, audit rows or page ownership rows that referenced the target are gone or changed id. |
| U4 | The original name or email of the target appears in any API or MCP response (history, versions, comments, presence, members, admin lists, search, page metadata, audit view), or in any rendered app screen the gate opens. |
| U5 | A session, cookie, PAT or OAuth token of the target still works after removal. |
| U6 | The target can sign in again with the old password or the old OIDC identity and reaches the old account. |

## Access and safety

| Id | Failure |
|---|---|
| A1 | A non-admin can remove a user (admin API) or a request without the SCIM token can remove one (SCIM). |
| A2 | An admin can remove the last enabled admin, or removes themselves without an explicit confirmation field. |
| A3 | Removing an unknown or already removed user returns success with changes, instead of 404 (unknown) or an idempotent no-op (already removed; on SCIM, 404 for an already removed user). |
| A4 | Removal is partial after a failure in the middle (for example the database stops): it must be one transaction, all or nothing. |
| A5 | No audit row records the removal, or the audit row contains the target's original name or email. |
| A6 | SCIM `DELETE /scim/v2/Users/:id` does not return 204, or SCIM `PATCH active` no longer disables as before. |

## Concurrent writes (amendment 2026-10-26, operator chose fence plus TLA+)

A request that was authenticated before a removal can still be running when
the removal commits. Each item is checked with the write held open while the
removal runs, then released. One way that needs no product hook: a gate
database session holds a lock on the table the write needs, so the request
blocks after authentication.

| Id | Failure |
|---|---|
| W1 | A personal-data write of the target that was admitted before the removal commits a row after the removal commits. Check every write path whose table ADR 0012 lists (stars, saved searches, notifications, PATs, OAuth consents, share links, invites, credentials, assistant settings and conversations). |
| W2 | A removal never finishes, deadlocks, or fails while writes of the target are in flight. |
| W3 | A live assistant run of the target keeps running, emits events, or stores messages after the removal commits. |
| W4 | A write of a different user that does not use the authorization transaction queue waits for the removal of the target; or any write of a different user is refused, or does not finish once the removal finishes. (Authorization transactions run one at a time in each server process, for every user, so a write that uses that queue may wait for the removal as it waits for any other authorization transaction. Amended 2026-10-26.) |
| W5 | The TLA+ model `tla/user-removal-fence/` fails its check, or its verify skill finds the values it reads from the code out of sync. |

## No regression

| Id | Failure |
|---|---|
| R1 | An existing gate fails: `gate:authz-http`, `gate:offline-ids`, the sign-in gate, `gate:content-layer23` content cases. |
| R2 | `npm test` has a failure. |
| R3 | A test is deleted, skipped, loosened, or given a longer timeout. |

## Budget

One gate invocation within 15 minutes, plus `-- --regressions` within 60 minutes.
