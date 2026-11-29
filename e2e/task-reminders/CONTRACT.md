# Task reminder acceptance contract

Authority: ADR 0031, `docs/design/task-reminders.md` and the E, O, W and C rows
of `docs/design/task-reminders-FAILURE-LIST.md`, at `bfda7abb`.
ADR 0018 defines tasks and declared person properties. ADR 0030 defines the
run grant key and JWKS. W11 includes both send and settlement fencing. W12 preserves terminal states.
W13 requires the 60-second request timeout.
This gate imports no product function and supplies no reminder implementation.

## Product entry points

The gate starts `server/index.ts` through the installed `tsx` loader.
It observes the real PostgreSQL database, receives HTTP events, and calls these
real routes. No new product route or export is assumed.

| Entry point | Use |
| --- | --- |
| `GET /api/health` | Wait for the server to listen |
| `POST /api/auth/sign-up/email` | Create the first administrator |
| `GET /api/auth/state` | Read the fixture session's user id |
| `POST /api/invites` | Invite invented users with no grants |
| `POST /api/invite/:token/accept` | Create each invited user's session |
| `PATCH /api/users/:id` | Set username; disable and enable an assignee |
| `POST /api/spaces` | Create the private fixture space |
| `PUT /api/nodes/:id/grants/user/:userId` | Give the active assignees viewer rights |
| `PUT /api/spaces/:slug/property-types` | Declare `assignee` and `reviewer` as `person` |
| `POST /api/pages` | Create document tasks with front matter and a non-document board |
| `GET /api/pages/:id` | Prove that the reader can read and the outsider cannot read |
| `GET /api/pages/:id/properties` | Read the etag before an update |
| `PUT /api/pages/:id/properties` | Change task eligibility after the scan |
| `PUT /api/nodes/:id/restriction` | Remove page read access after the scan |
| `DELETE /api/pages/:id` | Trash a task and clear fixture pages |
| `POST /api/me/tokens` | Make a valid read PAT for the MCP positive control |
| `POST /mcp` | Initialize MCP with a valid PAT, then a real event token |
| `GET /.well-known/jwks.json` | Verify real event signatures |
| `POST <AGENT_SERVICE_URL>/api/sotai/events` | Receive real outgoing events at the fake service |

The scanner is the server's 300000 ms interval. The worker is its 30000 ms
interval. The preload fires the callbacks the product registers. It does not
call a product-internal scan or worker export. Other jobs with these intervals
also run. The SQL and event outcomes distinguish the reminder behavior.
If the implementation uses another scheduler API, this adapter needs an update;
that is a gate integration assumption, not a new product interface.

## Product configuration

| Variable | Fixture value or assumption |
| --- | --- |
| `AGENT_SERVICE_URL` | Loopback fake service URL; empty in O04 |
| `AGENT_SERVICE_AUDIENCE` | `urn:example:task-reminder-service` |
| `TASK_REMINDER_TIME_ZONE` | `Europe/Helsinki`; `Invented/Unknown` in C01 |
| `TASK_DONE_STATES` | Unset for the default `Done,Closed,Cancelled`; explicitly empty in C02 |
| `PUBLIC_URL` | First server's loopback origin; both replicas share this issuer |
| `FOLIO_SECRET` | Invented local key input, shared by both replicas |
| `FOLIO_BOOTSTRAP_ADMIN_EMAIL` | `admin@example.com` |
| `DATABASE_URL` | Disposable Compose PostgreSQL database `task_gate` |
| `REDIS_URL` | Disposable Compose Redis |
| `PORT` | Separate loopback ports for the first server and its peer |
| `NODE_ENV` | `test` |
| `HOME` | Owned `data/task-gate-home` directory |
| `PATH`, `TMPDIR` | Inherited host tool and temporary directory locations |
| `AWS_EC2_METADATA_DISABLED` | `true`; no cloud credential or service is used |
| `SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `POSTHOG_API_KEY` | Empty |

No environment key is taken from `.env`. A pre-existing `.env` or `data/`
refuses setup. The reference network guard blocks external connections and
unapproved child processes in each product process.

## Tables and columns

| Relation | Assumed columns and use |
| --- | --- |
| `public.task_reminders` | `id` UUID, `page_id` text, `user_id` UUID, `due_date` date, `status` text, `attempts` integer, `next_attempt_at`, `created_at`, `settled_at` timestamps, `claim_id` nullable UUID. Read all columns. Delete rows only in the disposable database between cases. The migration, defaults and unique key are product-owned. |
| `pages_index` | `id`, `kind`, `frontmatter`, `title`. Verify API fixtures. Set `frontmatter` on the non-document board only, to test the kind filter even on a corrupt imported index. O02 holds an `ACCESS EXCLUSIVE` relation lock to pause the scanner's read. |
| `page_content` | `page_id`, `body`, `properties`, `rev`, `indexed_rev`, `index_attempts`, `index_retry_at`, `index_failed_rev`. Diagnostic read only if an API fixture fails to reach the index. No content row is injected. |
| `users` | `id`, `is_system`. Mark an otherwise valid fixture user as a system user, then restore the flag. User creation, username and disabled status go through HTTP. |
| `pg_locks` | `locktype`, `granted`, `pid`, `relation`. Count held advisory locks and blocked page reads in O02. |
| `task_gate.clock` | Gate fixture only: `singleton` boolean key, `instant` timestamp. The runner advances this one row. The SQL function `task_gate.now()` reads it. |
| `task_gate.default_probe` | Gate fixture only: `created_at` timestamp with a default compiled through the preload. The clock control inserts before and after a time advance to prove that an existing default follows the clock. |
| `information_schema.columns` | `table_schema`, `table_name`, `column_name`. Diagnose absent product migration columns before a scenario. |

`to_regclass('public.task_reminders')` diagnoses the absent migration without
turning a database query exception into a harness error. No gate creates the
outbox table or inserts a reminder row. Every acceptance row that needs the
outbox requires this prerequisite, including negative checks. An absent
feature therefore cannot pass by doing nothing. This prerequisite RED does
not show that the rest of that scenario executed.

The gate relies on the product's existing migrations for session, authorization,
content, property sidecar and trash state. It does not query or change those
relations directly, except for the diagnostic read listed above. It assumes no
other column names for those relations.

## Clock and interleavings

`clock.mjs` is a gate-only Node preload. No clock setting is added to product
code. It replaces JavaScript `Date`, and replaces SQL `now()` and
`CURRENT_TIMESTAMP` with `task_gate.now()` before `pg.Client.query` sends a
query. That function reads the runner-owned clock row. Other query text and
all query results remain unchanged. Timestamp defaults compiled during a
migration still follow later clock advances.
The adapter assumes promise-based `pg` queries and these two SQL clock forms.
It does not control an independent PostgreSQL background job or another SQL
clock function. The clock control proves JavaScript, SQL and existing-default agreement through
the real server process before any acceptance check.

The gate uses `2026-11-04T07:00:00Z`, which is 09:00 in Helsinki. E02 compares
`06:59:59Z` with `07:00:00Z`. E05 includes `2026-11-03T23:30:00Z` as November 4
and excludes `2026-11-04T23:30:00Z` as November 5. W07 expires a pending row at
`2026-11-04T22:00:00Z`, Helsinki midnight while UTC is still November 4.
The gate clock remains fixed until the runner advances it.

Node IPC sets the time and fires real 5-minute and 30-second interval callbacks.
The preload awaits returned promises. Expected rows, requests, lease changes
and settlement also use bounded polling. A scheduled callback that does not
finish within 65 real seconds fails as a product liveness assertion. Other IPC
failures are harness errors. Startup has a 5-minute deadline because cold
server imports exceeded 90 seconds during gate setup on this host.

O02 holds the index relation lock, starts one scanner, observes its advisory
lock, then starts the other scanner. Only one blocked reader and one advisory
holder are allowed. After release, the fake service holds delivery while both
scanners run again. One row and one event id must remain.

W05 blocks both real workers at the outbox relation lock, releases both claims,
then holds the service response. The non-owner must finish while the owner
waits. The fake service also detects duplicate active event ids. W06 kills
only the recorded server child after a claim and request, then tries the peer
at lease minus 1 ms and at the lease deadline. W11 holds the actual claim
query's returned promise after autocommit, or holds the returned `COMMIT`
promise for an explicit transaction. It matches the claim's `UPDATE
 task_reminders`, `claim_id` and `RETURNING` SQL. This query-shape dependency
is confined to the preload; a different claim statement needs an adapter update.
The pause changes no query result. The other worker must commit a different
claim before the old worker resumes. A second W11 case holds the first HTTP
result until a second claim sends, then returns the old result first.

Gate-only variables are `TASK_GATE_PORT_OFFSET` (default 17000),
`TASK_GATE_NOW` (epoch milliseconds), `TASK_GATE_CLOCK_RECEIPT`,
`TASK_GATE_SQL_RECEIPT` (records only reminder-query pid and time),
`TASK_GATE_PASSWORD`, `TASK_GATE_DB_PORT`, `TASK_GATE_REDIS_PORT` and the
reference guard's `BEDROCK_GATE_EGRESS_RECEIPT`. The runner supplies these.
No gate-only HTTP route is exposed.

## Chosen readings and limits

- A missing `state` is tested by omitting the field, not by naming a new state.
- `due` date-time conversion uses the instance zone. UTC string slicing is wrong.
  Existing YAML/index parsing stores an unquoted date as an ISO midnight-UTC
  string (`2026-11-04T00:00:00.000Z`). Fixture readiness compares that existing
  representation. Date-time fixtures retain their instant. This normalization
  is not the reminder eligibility oracle.
- Person properties are those declared in the space. A repeated user across
  `assignee` and `reviewer` still has one page/user/date key.
- The backoff exponent uses the incremented `attempts`: 2, 4, 8, 16, 30,
  then 30 minutes. The design's order, `attempts + 1` then `2^attempts`,
  supports this reading. The first delay is otherwise ambiguous.
- W06 permits a second send after lease expiry. W05 forbids concurrent sends
  within the live lease. W11 forbids the stale owner from sending after a
  new claim and from settling a new owner's row with an old result.
- Event `aud` is the service audience alone. It does not include `/mcp`.
  `exp` is send time plus 60 seconds; `sub`, `run` and `scp` are absent.
- W09 uses a freshly emitted event token, with successful PAT initialization
  before and after. A bad signature cannot substitute for event-token rejection.
- The event service's refusal of run grants belongs to agent-hub. This Sotai
  gate checks the emitted event protocol and Sotai's MCP refusal only.
- W10 requires ids and counts in reminder logs. It ignores earlier fixture
  traffic and checks a retry interval. The exact log field names are not fixed.
- Empty `TASK_DONE_STATES` means invalid, not the default. The default is
  exercised by leaving the variable unset. Empty and unset must stay distinct.
- The request timeout is 60 seconds (`bfda7abb`). W13 holds a successful
  response beyond that deadline, observes the pending retry, then releases
  the late response. The callback budget is 65 seconds. W02 allows 65 seconds
  for timeout handling.
- The preload's claim pause and timer API assumptions cannot be proven against
  reminder code while that code does not exist. They are explicit integration
  limits. The baseline receipt cannot claim live W11 or scheduler coverage.

Fixture controls are separate from acceptance counts. O02 proves real advisory
exclusion and rejects invalid lock snapshots. W02 accepts a valid retry and
rejects five bad transitions. W08 verifies an independently signed token and
rejects eight claim/signature mutations. Service controls exercise every reply
mode, mixed per-event replies, held responses, duplicate active-event detection,
and timeout aborts. Clock and HTTP controls prove the real fixture boundaries.

No browser, built-container, deployment, live Teams, TLA+ or Bend result is
claimed. These are independent acceptance checks derived before product code.
