# Admin Activity: layer 1 failure list

Status: contract for independent tests, before implementation.
Date: 2026-11-09.
Topic: `effect-folio-admin-observability`.

Source: the approved admin observability plan and the coordinator's layer 1
brief. The operator chose a generic feature on both builds, instance-admin
access, changes logged per person, and 365-day retention.

An independent author owns the acceptance tests. The implementation author
does not write or change those tests. Implementation waits for the
coordinator's GO after the tests exist and fail for the intended reasons.

## Scope

Layer 1 adds an Activity page with an audit list, filters, paging, CSV export,
query indexes, a daily audit retention job, and `activity.viewed` events.
The server API, SQL and shared wire contract must match on `main` and
the legacy React build. The UI uses Foldkit on `main` and React on the legacy React build.

Layer 2 adds page-view counts later. Layer 1 adds no page-view collector or
table. Content health and system metrics also remain outside this brief.
Existing privileged-read audit requirements remain in force.

## Acceptance contract

The following API names and bounds define the test boundary before code.
Shared response types belong in `shared/contracts.ts` before implementation.

- The UI route is `/admin/activity`. The admin navigation calls it
  **Activity**.
- `GET /api/admin/activity` returns `{ items, nextCursor }`.
- Each item has `id` (decimal string), `at` (UTC ISO timestamp), `actor`
  (`{ id, name, email }` or null), `action`, `target` (string or null), and
  `meta` (JSON object or null). Null actors include deleted users and guests;
  the API must not invent an identity for them.
- List filters are `actorId` (user UUID), `action` (exact action), `space`
  (exact space slug), `pageId` (26-character page ULID), `from` and `to` (UTC dates in
  `YYYY-MM-DD` form). Filters combine with AND. Empty filters mean unset.
- `from` includes that day's midnight. `to` includes the whole day and
  excludes the next midnight. Either bound can stand alone.
- `space` includes direct space targets and page targets associated with
  that space in the current page index. `pageId` matches the exact stored
  page target, including after deletion. Historical rows stay visible
  without a filter when their space can no longer be resolved. The list
  must not claim it can reconstruct missing historical space information.
- Results sort by `at DESC, id DESC`. `limit` defaults to 50 and accepts
  integers from 1 through 200. `cursor` is an opaque continuation after the
  last row returned. `nextCursor` is null when no more matching rows exist.
  Changing filters starts a new traversal.
- `GET /api/admin/activity.csv` exports every matching row in that order,
  independent of the displayed page. It accepts the same filters, without
  `limit` or `cursor`. Columns are `id,at,actorId,actorName,actorEmail,action,
  target,meta` in that order. `meta` is JSON inside a CSV cell.
- Every successful list or CSV request records one `activity.viewed` event
  for the requesting admin. The event identifies whether the request was a
  list or an export. Rejected requests record no successful view. Responses
  need not include their own new view event.
- Only an active instance admin with a cookie session can use these routes.
  Space administration grants no access. API credentials grant no access,
  even when their owner is an instance admin.
- Retention deletes rows with `at < now - 365 * 24 hours`, using UTC time.
  Rows exactly at the cutoff remain. The server runs cleanup on startup and
  once per 24 hours after that. Cleanup does not depend on an Activity visit.

## Access and privacy failures

| ID | Failure |
|---|---|
| A01 | An anonymous request reads audit rows or exports CSV instead of receiving 401. |
| A02 | A signed-in viewer, editor or space admin reads any Activity data instead of receiving 403. This includes an admin of every space who is not an instance admin. |
| A03 | A disabled or revoked admin session still reads Activity data. |
| A04 | A PAT, OAuth token, Entra API token or assistant run grant reads Activity data, including a token owned by an instance admin. |
| A05 | A filter, cursor, export or alternate URL bypasses the route's instance-admin or cookie-only checks. A refused response leaks rows, actor choices or targets. |
| A06 | A non-admin sees the Activity navigation entry or private rows through direct navigation, cached state, back navigation or a late response after sign-out. |
| A07 | An active cookie-authenticated instance admin cannot open Activity across the instance because the admin lacks space membership. |
| A08 | Opening Activity or exporting CSV changes domain content, grants, sessions or existing audit rows. The new view event and the scheduled retention delete are the only intended audit mutations. |
| A09 | Layer 1 adds person-level tracking for normal page reads, sends Activity data to analytics, or stores an IP address, session ID or credential in the new view event. |
| A10 | The implementation removes or weakens existing privileged-read audit events to satisfy the page-view privacy rule. |

## List and filter failures

| ID | Failure |
|---|---|
| L01 | A seeded existing audit row is missing from an unfiltered traversal, or a row appears twice. Cover different actions, actor identities and target forms. |
| L02 | A missing, deleted or null actor causes an error, removes the row through an inner join, or assigns the row to another person. Null targets and metadata cause the same failures. |
| L03 | Rows with the same timestamp have an unstable order, or a bigint audit ID loses precision in JSON, paging or CSV. |
| L04 | The person filter returns another actor's rows, compares a display name instead of the UUID, or fails when two people have the same name. |
| L05 | The action filter uses a prefix or substring match instead of the exact action, or cannot select an action already stored in the log. |
| L06 | The space filter misses a direct space event or an event on a page currently in that space. It includes another space because slugs share a prefix or a target has the same text in an unrelated action. |
| L07 | The page filter includes another page, misses its exact target after deletion, or requires a live page join for a stored target. |
| L08 | Combined filters use OR, a filter is silently dropped, or resetting filters keeps an old hidden constraint. |
| L09 | Date filtering excludes either selected UTC day boundary or includes the following midnight. Cover one-sided ranges, leap days and a browser in a different time zone. |
| L10 | An impossible date, reversed date range, invalid actor UUID or page ULID, malformed cursor, negative or fractional limit, or limit above 200 produces a 500, is silently broadened, or reaches SQL as unvalidated syntax. Invalid input must receive 400. |
| L11 | SQL metacharacters or wildcard characters in filter values broaden the result, execute SQL, or expose database errors. |
| L12 | A page exceeds its limit, lacks a continuation when more rows exist, or offers a continuation after the final row. Empty results fail instead of returning an empty list. |
| L13 | New rows, including the list's own `activity.viewed` events, make the next cursor page repeat or skip pre-existing matching rows. Cover ties at the cursor timestamp. |
| L14 | A filter change keeps a cursor from the old traversal in the UI, or an older in-flight response overwrites the latest filter result. |
| L15 | Deleted or unresolvable targets crash the page, appear as a different live target, or disappear from the unfiltered log. |

## CSV failures

| ID | Failure |
|---|---|
| C01 | Export contains only the displayed page, ignores any selected filter, uses a different order, or silently truncates matching rows. |
| C02 | Commas, quotes, CR/LF, Unicode, nulls or JSON metadata corrupt CSV columns or rows. A standard CSV parser must recover the original cell values, subject to formula protection. |
| C03 | Actor, action, target or metadata text that starts a spreadsheet formula executes when the file opens. Cover `=`, `+`, `-`, `@` and leading control whitespace. |
| C04 | The response lacks a CSV content type or download disposition, or untrusted filter text controls response headers or the filename. |
| C05 | Export fails on an empty result instead of returning the header row, or exposes a SQL error or stack trace as CSV. |
| C06 | Export includes rows inserted by its own export loop, writes one view event per row or chunk, or never finishes because new view events keep entering the result. |

## Audit-of-access failures

| ID | Failure |
|---|---|
| V01 | A successful list request, including an empty result, leaves no `activity.viewed` row for the current admin. |
| V02 | CSV export is not recorded, is attributed to the filtered person, or is indistinguishable from a list request in its event metadata. |
| V03 | A failed authentication, refused permission, invalid query or failed data query records a successful view. |
| V04 | Rendering a recorded event recursively creates audit requests or an unbounded stream of `activity.viewed` rows without further user requests. |

## Retention and persistence failures

| ID | Failure |
|---|---|
| R01 | Cleanup keeps a row one millisecond older than the 365-day cutoff, or deletes a row exactly at or newer than that cutoff. Cover leap years and daylight-saving changes. |
| R02 | Startup with expired rows leaves them indefinitely, or later expiration is never cleaned without a request to the Activity page. |
| R03 | A failed cleanup stops the server or prevents all future daily attempts. Overlapping or repeated cleanup deletes retained rows or corrupts concurrent audit inserts. |
| R04 | Cleanup affects any table except `audit_log`, depends on the trash retention setting, or uses an administrator-adjustable period instead of the fixed 365 days. |
| R05 | Server shutdown leaves the retention timer alive, or restarting creates multiple active timers within the same server instance. |
| R06 | A new database cannot apply the migration, an existing database loses audit rows during migration, or the migration modifies an older numbered SQL file. |
| R07 | The migration lacks usable timestamp and actor/timestamp indexes for the list and cleanup. Validate the migrated database and representative query plans, rather than an exact source string. |
| R08 | Audit rows or Activity results vanish on an ordinary server restart before their retention cutoff. |

## Browser and build failures

| ID | Failure |
|---|---|
| U01 | Either build lacks a working Activity route, admin navigation, filter controls, next-page control or CSV download. |
| U02 | The list omits the time, person, action or target, or makes an unknown person or target look like a known one. Metadata renders as executable HTML. |
| U03 | Loading, no matches or a failed request appears as a blank panel, stale success or an endless spinner. A failed request cannot be retried. |
| U04 | Controls cannot be named and used from the keyboard, focus is invisible, or loading and error states are unavailable to assistive technology. |
| U05 | At 390x844, a filter, paging or export control is clipped or unreachable. At 1440x900, rows or controls overlap. Check light and dark modes. |
| U06 | Visible strings are absent from the English bundle, use company-specific examples, or leave used translation keys missing in another shipped language. |
| U07 | `main` adds React UI for Activity, or the React build depends on the Foldkit Activity view. |
| U08 | The two builds disagree on access, filters, ordering, CSV data, audit events, retention or shared response types. |
| U09 | `npm run typecheck`, the focused existing checks, or `npm run build` fails on either build because of the change. |

## Evidence and ownership

The independent gate must exercise the real server with a disposable
Postgres database. It must drive each built UI in a real browser. Run one
test worker. Use invented users and `example.com` addresses. Test data must
not include real company or personal data.

Clock control may live in the test runner. Do not add a public cleanup route,
retention override or production flag solely for tests. An isolated check
may cover the pure cutoff or timer lifecycle when waiting 24 hours in E2E
would add no value. The real retention shell must also delete seeded rows
through its production startup or scheduled path.

Each run saves a report with case IDs, exit codes, source SHA, exact repeat
command, and browser traces or screenshots. A setup failure is a harness
failure; it does not prove that downstream cases ran. Record a failing run
against the pre-feature source before implementation begins.

The implementation report must identify unrun checks. Formal checks for new
decision logic remain separate from browser and database acceptance. The
implementer must not alter an independent expectation to obtain a pass.
