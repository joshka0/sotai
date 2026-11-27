# Task reminders failure list

Date: 2026-11-04. Status: proposed acceptance contract.

Use the [design](task-reminders.md) as ground truth. An independent author
writes the checks before product code. Observable results: rows in
`task_reminders`, requests received by a fake agent service, and HTTP status.
Use invented people, spaces and text. Control the clock and the zone.

## Eligibility

| ID | Failure trigger | Required result |
| --- | --- | --- |
| E01 | A task due today, open, assigned to an active reader, after 09:00 | One row; one event |
| E02 | Same, before 09:00 local time | No row until 09:00 |
| E03 | `state` in the done set, in another case or with spaces | No row |
| E04 | Due yesterday, or due tomorrow | No row today |
| E05 | A due date-time whose local date differs from its UTC date | The local date decides |
| E06 | The assignee cannot read the page, is disabled, is a system user, or does not exist | No row for that user; rows for the others |
| E07 | Two assignees in two `person` properties | One row each |
| E08 | A page in the trash, or not a document page | No row |
| E09 | Not a date in `due` (text, empty, a number) | No row; the scan continues |

## Scanner and outbox

| ID | Failure trigger | Required result |
| --- | --- | --- |
| O01 | The scan runs many times on the due day | One row per key |
| O02 | Two replicas scan at once | One row per key; one scan holds the lock |
| O03 | The due date changes to another day after a row exists | The old row is dropped at send; a new key for the new day when it comes |
| O04 | `AGENT_SERVICE_URL` empty | No scanner or worker activity; no rows |

## Worker and delivery

| ID | Failure trigger | Required result |
| --- | --- | --- |
| W01 | The task is finished, unassigned, unreadable or re-dated between scan and send | `dropped`; not sent |
| W02 | The service answers 5xx, times out, or omits a result | Row stays `pending`; retried with the same event id and backoff |
| W03 | The service answers `no_chat` | `no_chat`; not retried |
| W04 | The service answers `delivered` | `delivered`; not sent again |
| W05 | Two workers claim at once | Each row is in one request at a time |
| W06 | A worker dies after the claim | The row is claimed again after the claim time; same event id |
| W11 | A slow worker's claim expires and another worker claims the row | The slow worker does not send it, and its late result does not settle the row |
| W07 | Still pending when the due day ends | `expired`; not sent again |
| W12 | The expiry sweep or a stale worker meets a `delivered`, `no_chat` or `dropped` row | Its status does not change |
| W13 | The agent service answers after 60 s | Treated as no result: the rows stay `pending` and are retried |
| W08 | Any request | Event token: EdDSA, `typ` `sotai-events+jwt`, service audience, 60 s expiry; verifies with `/.well-known/jwks.json` |
| W09 | An event token sent to `/mcp` | 401 |
| W10 | Logs | Ids and counts; no title |

## Configuration

| ID | Failure trigger | Required result |
| --- | --- | --- |
| C01 | Unknown `TASK_REMINDER_TIME_ZONE` | Start fails naming the variable |
| C02 | `TASK_DONE_STATES` empty | Start fails naming the variable |
