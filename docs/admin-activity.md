# Admin Activity

An active instance admin opens **Activity** from the user menu, or visits
`/admin/activity`. Space roles and API credentials grant no access.

The page lists stored audit rows with their time, person, action, target and
metadata. A deleted person appears as unknown. Filters select a person, exact
action, space, page ULID and UTC date range. **Apply** starts a new traversal.
**Reset** clears the filters. **Next** loads the next page. **Export CSV**
downloads every matching row, independent of the displayed page.
If the audit rows or person list fail to load, the page shows one error.
**Retry** reloads both requests. Late responses cannot replace a newer load.

`GET /api/admin/activity` returns `{ items, nextCursor }`. Its query fields
are `actorId`, `action`, `space`, `pageId`, `from`, `to`, `limit` and `cursor`.
`limit` defaults to 50 and accepts 1 through 200. `from` and `to` use
`YYYY-MM-DD`, with both selected UTC days included. Filters combine with AND.
`GET /api/admin/activity.csv` accepts the filters without paging. Both
responses use `Cache-Control: no-store`.

Audit IDs remain decimal strings. Cursors retain the database timestamp's
precision and sort by time then ID, both descending. New view events do not
shift the next page. CSV quotes separators and protects spreadsheet formula
prefixes. Export reads its rows in one database statement before recording
the export event.

Space filtering uses direct space events and the current page index. It
cannot recover a deleted page's former space. Page filtering matches the
stored page ULID and still works after deletion. Unfiltered rows remain
visible when their target no longer exists.

Each successful list or CSV request writes `activity.viewed` for its admin.
The metadata holds `mode: list` or `mode: export`. It holds no query text,
IP address, session ID or credential. Ordinary page reads add no tracking.
Existing privileged-read audit rules remain in force.

Audit retention is fixed at 365 periods of 24 hours. Startup and a daily
timer delete older audit rows. Rows exactly at the cutoff remain. A failed
delete leaves the next attempt scheduled. The job does not use trash
retention and changes no other table. ADR 0035 records the privacy rules.
Migration 073 adds indexes for time, person, action and target queries.

## Code and checks

Shared response types live in `shared/adminActivity.ts`. Server code lives
in `server/activity/`. `rules.pure.ts` parses filters, checks permission and
exports `auditRetentionCutoff(nowMs)`. `retention.ts` exports
`deleteExpiredAudit(nowMs)` and the `AuditRetention` lifecycle with `start()`
and `stop()`. These are the production entry points for independent cutoff
and timer checks; there is no public cleanup route or retention override.

The Foldkit view lives in `web/src/app/fk/adminActivity/`. The React build
uses `web/src/app/admin/activity/Activity.tsx`. Both use the same API, SQL
and shared response types. The Activity strings ship in all twelve app
languages.

Run `npm run typecheck` and `npm run gate:admin-activity` in each build.
The independent gate uses Docker, one worker, a real database and browser.
Its [README](../e2e/admin-activity/README.md) gives the repeat commands and
evidence paths. The gate checks startup retention. The independent
`server/activity/rules.pure.test.ts` and `server/activity/retention.test.ts`
check cutoff boundaries, daily repeats, failure recovery, overlap and timer
shutdown. With a disposable `DATABASE_URL` set, run
`npx vitest run server/activity/rules.pure.test.ts server/activity/retention.test.ts --maxWorkers=1`.
Check the run reports before treating an unrun case as a pass.

The coordinator approved this feature note in place of edits to the
oversized hand-off and changelog files. The ADR and merge requests carry
the change record.

## Planned layers

Page-view counts, usage summaries, content health and a generic metrics
export remain outside layer 1. Page-view counts will use only a page,
UTC day and count, with the same retention. No page-view collector or
infrastructure-specific metrics configuration is added here.
