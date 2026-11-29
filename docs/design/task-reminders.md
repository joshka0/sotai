# Task due reminders

Date: 2026-11-04. Status: proposed. Decision: [ADR 0031](../adr/0031-task-due-reminders-in-chat.md).
Agent service side: agent-hub `docs/design/layer-4-task-reminders.md`.

## Which reminders exist

A reminder is the key (page, user, due date). It exists when all hold:

- The page is a document page in `pages_index`, not in the trash.
- Its front matter `due` is a date `YYYY-MM-DD`, or a date-time whose date
  part in `TASK_REMINDER_TIME_ZONE` is that date.
- Its `state`, trimmed and compared case-insensitively, is not in
  `TASK_DONE_STATES`. A missing `state` is open.
- The user's username is in a `person` property of the page (the property
  types of ADR 0018), and the user exists, is active, is not a system user,
  and can read the page.

## Scanner

- Runs every 5 minutes when `AGENT_SERVICE_URL` is set. One replica at a time
  holds a PostgreSQL advisory lock for the scan; the others skip.
- When the local time is 09:00 or later on date D, it inserts one outbox row
  per reminder with due date D: `INSERT … ON CONFLICT (page_id, user_id,
  due_date) DO NOTHING`. A key is inserted at most once, ever.
- Before 09:00 it inserts nothing. A due date that is already past inserts
  nothing.

## Outbox

`task_reminders(id uuid, page_id, user_id, due_date date, status, attempts,
next_attempt_at, claim_id uuid, created_at, settled_at)`; `status` is `pending`,
`delivered`, `no_chat`, `dropped` or `expired`; unique
`(page_id, user_id, due_date)`.

## Worker

1. Every 30 seconds, claim up to 50 `pending` rows whose `next_attempt_at`
   has come (`FOR UPDATE SKIP LOCKED`, in a short transaction that sets
   `next_attempt_at` to now + 2 minutes and a fresh `claim_id`). A claim never
   waits for another worker's rows.
2. Just before sending, keep only rows still `pending` with this worker's
   `claim_id`. An expired claim taken by another worker is not sent by the
   first one. A send that overlaps a later claim anyway carries the same
   event id, and the agent service posts it at most once.
3. Check each reminder again (the rules above, with the stored due date). A
   row that no longer holds becomes `dropped`, only while it is still
   `pending` with this worker's `claim_id`.
4. Send the rest in one request to the agent service (below), with a 60 s
   request timeout, well below the 2-minute claim. A timeout counts as no
   result for every event of the request.
5. Per event result, only while the row still has this worker's `claim_id`:
   `delivered` and `no_chat` settle the row. Any other
   answer, a timeout, or a missing result keeps it `pending` with
   `attempts + 1` and `next_attempt_at` = now + min(2^attempts, 30) minutes.
6. A `pending` row still unsettled when its due date ends in the time zone
   becomes `expired`.

A settled row never changes status: every status change is a conditional
update from `pending` (`… WHERE status = 'pending'`), and the worker's
changes also require its `claim_id`. The claim check before sending (step 2)
and the HTTP send (step 4) are separate steps, so a claim can expire between
them; the agent service's per-event dedupe covers that overlap.

The event id is the row id, so every retry of one reminder carries the same
id.

## Request to the agent service

`POST <AGENT_SERVICE_URL>/api/sotai/events`,
`Authorization: Bearer <event token>`, JSON body:

```json
{ "events": [ { "id": "<uuid>", "kind": "task_due", "due": "2026-11-04",
    "user": { "id": "<sotai user id>", "entraOid": "<oid or null>" },
    "page": { "id": "<page id>", "title": "<title>", "url": "<PUBLIC_URL>/s/<space>/p/<id>" } } ] }
```

The event token is a JWT signed with the run grant key (EdDSA, same JWKS):
`iss` = `PUBLIC_URL`, `aud` = the service audience, `typ` header
`sotai-events+jwt`, `exp` = now + 60 s, no `sub`, `run` or `scp`. `/mcp`
refuses an event token; the agent service refuses a run grant as an event
token.

Response `200` with `{ "results": { "<id>": "delivered" | "no_chat" | "retry" } }`.
Any other status means every event of the request is retried.

## Configuration

| Variable | Meaning |
| --- | --- |
| `AGENT_SERVICE_URL` | Set: reminders run. Empty: no scanner, no worker |
| `TASK_REMINDER_TIME_ZONE` | IANA zone, default `Europe/Helsinki`; an unknown zone fails start |
| `TASK_DONE_STATES` | Comma-separated, default `Done,Closed,Cancelled` |

## Proof

- Failure list: [task-reminders-FAILURE-LIST.md](task-reminders-FAILURE-LIST.md).
- TLA+: scanner, outbox, worker replicas, the agent service's dedupe and
  post, crashes and ambiguous posts (agent-hub `tla/reminder-delivery/`).
