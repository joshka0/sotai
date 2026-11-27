# User removal gate contract

This contract implements ADR 0012 and the supplied failure list. The gate
imports no product module. It uses a private database and local OIDC issuer.
Fixture names and addresses are invented. Page bodies contain neutral text,
so identity leaks cannot be confused with team content that must stay.

## Removal API

- `DELETE /api/users/:id` requires an enabled instance-admin session cookie.
  It is the existing user-administration route (`PATCH /api/users/:id` is its
  sibling) and the route `gate:authz-http` uses for `DeleteUser`. There is no
  second removal route (coordinator amendment, 2026-10-26).
- For self-removal, the JSON body must contain `confirmSelfRemoval: true`.
- Success returns 204 with no body. An already removed user also returns 204,
  without another audit event or any other change. An unknown id returns 404.
- A non-admin returns 403. A bearer credential cannot authorize this browser action:
  it returns 403 and changes nothing, as `gate:authz-http` requires for a forbidden
  command. A malformed user id returns 400; a well-formed unknown id returns 404.
  (Coordinator amendment, 2026-10-26.)
- An unconfirmed self-removal or removal of the last enabled admin returns 409.
- `DELETE /scim/v2/Users/:id` uses `SOTAI_SCIM_TOKEN` as a bearer credential.
  Success returns 204. Missing or wrong credentials return 401. An already
  removed or unknown user returns 404 with a SCIM error body and changes
  nothing (decision 16 of `e2e/authz-http/CONTRACT.md`; RFC 7644 3.6). The SCIM
  fixtures use Entra-linked users, including the last-admin safety case.
- Existing SCIM `PATCH` with `Operations: [{op:"replace",path:"active",value:false}]`
  disables the user without erasing personal data. Setting true enables again.
- Both removal routes perform the complete change in one transaction. A database
  error returns 500 and commits no partial user, personal, team or audit changes.
- `audit_log` gets one `user.removed` row with `actor_id`, target id in `target`,
  and time in `at`. A SCIM event has `meta.actor: "scim"`; its `actor_id` may
  be null. The event contains no original
  target name or email in `meta` or other fields.

The retained `users` row keeps its id and creation time. Its name becomes
`Former member`; its email becomes `removed-<id>@invalid`; `username`, `image`,
`password_hash`, `google_sub` and `lang` become null. `disabled` becomes true
and `is_admin` becomes false. Old credentials must never reach this user again.
A later OIDC sign-in may fail or create a different user id.

## Personal data checked by U1

The content-ingest schema at `17c50b6` has 33 foreign-key columns to `users`.
The gate queries `pg_constraint` and requires every column to be classified.
A schema change that adds an unclassified reference stops setup for review.
Each listed personal predicate has at least one target row before removal.
The gate checks each predicate again after admin removal and after SCIM removal.

| Table | Personal predicate |
|---|---|
| `access_requests` | `requester_user_id = target` |
| `accounts` | `user_id = target` |
| `ai_conversation_surveys` | `user_id = target` |
| `ai_conversations` | `user_id = target` |
| `ai_message_feedback` | `user_id = target` |
| `ai_runs` | `user_id = target` |
| `ai_unanswered_questions` | `user_id = target` |
| `asset_upload_sessions` | `user_id = target` |
| `confluence_credentials` | `user_id = target` |
| `git_credentials` | `user_id = target` |
| `invites` | `created_by = target` |
| `notifications` | `user_id = target` |
| `oauth_access_tokens` | `user_id = target` |
| `oauth_clients` | `user_id = target` |
| `oauth_consents` | `user_id = target` |
| `oauth_refresh_tokens` | `user_id = target` |
| `page_access_grants` | `user_id = target` |
| `saved_searches` | `user_id = target` |
| `sessions` | `user_id = target` |
| `share_links` | `created_by = target` |
| `space_members` | `user_id = target` |
| `stars` | `user_id = target` |
| `user_assistant_settings` | `user_id = target` |

U1 also checks these current personal links without a direct user foreign key:

| Table | Personal predicate |
|---|---|
| `api_keys` | `reference_id = target::text` |
| `ai_messages` | message ids owned by the target's conversations before removal |
| `asset_upload_chunks` | upload ids owned by the target before removal |
| `oauth_client_resources` | rows of client ids owned by the target before removal |
| `verifications` | fixture identifiers equal to the original email, or values that identify the target |

Old OAuth and chat-link tables dropped by migration 050 are not current tables.

## Team rows retained by U3

These user foreign keys describe team records and must keep the original id:
`access_requests.decided_by_user_id` on another user's request,
`assets.created_by`, `audit_log.actor_id`, `import_jobs.user_id` (import reports
are team history; coordinator decision 2026-10-26),
`instance_assistant_settings.updated_by`, `page_access.owner_id`,
`page_change_history.actor_id`, `page_comment_threads.created_by`,
`page_comment_threads.resolved_by`, `page_comments.author_id` (page comments, ADR 0017),
`space_assistant_settings.updated_by`,
`spaces.created_by` and `trash_items.deleted_by`.

The gate also retains page bodies, page versions, page ids and the append-only
authorization log prefix. Personal access grants and memberships are removed;
ownership is retained. Identity labels in APIs, MCP and browser screens must
use `Former member`. The gate opens the admin user list, page, history and
space access screens. It reads the corresponding APIs, search, mentionable
users, authorization audit and MCP page/search results.

## Fault and credential observations

The gate uses public sign-up, invitation, password, OIDC, PAT and OAuth flows.
SQL creates bounded fixtures for settings and records that need external
services to produce. It does not place usable external keys in those rows.
Before removal, every credential probe must succeed against its real endpoint.

A deferred constraint trigger raises at transaction commit after a tombstone
update. The gate checks rollback, drops its trigger, and retries removal.
This fault touches only the disposable database. No product test hook is needed.

The runner refuses occupied ports 5298, 5898, 6798 and 8198, `.env`, existing
`data/` and an existing web build. Content runs have a 15-minute budget.
`-- --regressions` has 60 minutes. Receipts identify the source, selected cases,
status, evidence and cleanup. A product refusal is RED; a broken fixture or
runner is HARNESS_ERROR. Each invocation removes its own services and data.

## Concurrent-write observations (W1–W4)

The gate owns these triggers in its disposable database. They are not product
migrations. The coordinator approved them on 2026-10-26 because a table lock
that blocks a write also blocks removal's DELETE and can hide the race.
For each case, the gate substitutes a validated table, owner expression,
target UUID and integer advisory key in this SQL:

```sql
CREATE FUNCTION removal_gate_hold() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF <owner expression for NEW> = '<target UUID>' THEN
    PERFORM pg_advisory_xact_lock(762601, <case key>);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER removal_gate_hold BEFORE INSERT OR UPDATE ON <table>
FOR EACH ROW EXECUTE FUNCTION removal_gate_hold();
```

A separate gate session holds `pg_advisory_lock(762601, <case key>)`.
`pg_blocking_pids` and `pg_stat_activity` prove that the real authenticated
HTTP request reached its write and waits on that session. Receipts keep
PIDs, lock relations and query hashes, never SQL parameters or credentials.
Only the target's rows wait. The gate releases its advisory lock, waits for
all requests, then drops the trigger and function in `finally`.

The gate starts removal while the write waits. It releases the write after
removal commits, after Postgres shows removal waiting for the write, or after
a bounded scheduling interval when the server queues removal internally.
The last schedule can prove only write-before-removal. A receipt identifies
which schedule occurred. The result depends on HTTP status and final rows,
not elapsed-time comparisons. A successful write may precede removal; a
write refused by the disabled-user fence returns 401. No personal row may
remain after a successful removal. Removal must finish within 15 seconds
after release. W2 repeats this progress assertion for each write path.

W4 holds the target's `users` row in a gate transaction, starts removal,
and proves through `pg_blocking_pids` that removal waits. It then writes as
another user while that row remains locked. Stars and saved searches must
complete with their normal success status and persist their row before the
lock is released. PAT creation uses the authorization transaction queue.
Under amendment `85fe8ba`, it may wait there. After the gate releases the row
and removal returns 204, PAT creation must complete normally and persist its
row within 15 seconds. Protocol rule 6 orders the queue before the user lock;
W2 checks progress with the PAT write held inside that queue.

W3 uses the real assistant HTTP run and event subscription with a local
Cursor backend, if the installed SDK can route its model requests there.
The gate records provider receipt, run state, stream events and message
counts. A missing local provider capability is a reported prerequisite gap,
never a simulated run or a passing cancellation check.

The W1 route inventory also identifies tables with no current product
writer. SQL-only fixtures for those tables do not prove a nonexistent HTTP
write path. The gate records these limits in GATE-REPORT.md.

The local backend uses port 8298. It serves the SDK's key exchange, privacy
mode, identity, catalog and startup requests. It holds only
`/agent.v1.AgentService/RunSSE`, `/RunPoll` or `/Run`. Text probes are real
Connect protobuf frames: `AgentServerMessage.interaction_update` contains
`InteractionUpdate.text_delta` with `TextDeltaUpdate.text`. W3 requires a
delivered pre-removal delta. It then sends a second delta after the removal
HTTP response. A post-removal delta is RED even when no message row survives.
Cancellation may emit a terminal `stopped` or `error` event. Other events,
an open subscription or a live model request after the cancellation bound
are RED. The assistant uses a gate-owned HOME under disposable `data/`.

W1 has 24 routes/schedules: three star kinds; saved searches; personal and
agent PAT creation; invitations; Confluence PAT and cloud credentials;
assistant model and key settings; OAuth consent and both refresh-token
storage stages; both conversation-start routes; user-message and run inserts;
message feedback; conversation surveys; notification delivery and mark-read;
access requests; and share-link creation. The active share-link route writes
`authorization_ids.metadata.createdBy`, not the legacy `share_links` table.
That schedule also checks that the link cannot read its page after removal.
The current server has no `git_credentials` writer. Its SQL fixture remains
covered by U1; there is no HTTP race case for that table.
