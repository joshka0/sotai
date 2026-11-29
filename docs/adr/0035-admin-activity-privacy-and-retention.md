# ADR 0035: Admin Activity privacy and retention

Date: 2026-11-09. Status: accepted.
Topic: `effect-folio-admin-observability`.

## Context

The existing `audit_log` records changes with an actor, action, target,
metadata and time. Administrators need to inspect and export those rows
without direct database access. Ordinary reading must not become a record
of what each person reads. The operator approved these rules on 2026-11-09
for both the Foldkit and React builds.

## Options

- Give space admins a scoped log, or give instance admins the instance log.
- Record each person's page reads, or count reads by page and UTC day.
- Keep activity forever, make retention configurable, or use a fixed period.

## Choice

- Only active instance admins with a cookie session can list or export
  Activity. Space roles and API credentials grant no access.
- Existing audit rows retain their person attribution. The Activity page
  displays stored actions and targets without changing their meaning.
- Each successful list or CSV request records `activity.viewed` for the
  requesting admin. Metadata distinguishes a list from an export. It holds
  no query text, IP address, session ID or credential.
- Ordinary page reads have no person-level collection. Planned page-view
  counts use only the page, UTC day and count. They hold no user ID,
  session ID or IP address. Layer 1 adds no page-view collector.
- Existing privileged-read auditing remains required by ADR 0022.
- Audit rows expire after 365 periods of 24 hours. A startup cleanup and a
  daily job delete rows strictly older than the UTC cutoff. Rows exactly
  at the cutoff remain. Planned page-view counts have the same retention.
- The API preserves audit IDs as decimal strings. Cursor paging uses the
  stored timestamp and ID. Each CSV export reads its matching rows in one
  database statement before recording the export event.
- CSV cells protect spreadsheet formula prefixes and quote delimiters.
  Export contains every matching row, independent of the displayed page.
- Shared wire types live in `shared/adminActivity.ts`. The coordinator
  chose direct imports because `shared/contracts.ts` exceeds the file-size
  gate. Existing contracts and imports remain unchanged.

## Consequences

The Activity log answers who changed a target and when. It does not provide
a person's reading history. A deleted actor appears as unknown. A deleted
page remains searchable by its stored page ULID. Space filtering uses direct
space events and the current page index; it cannot reconstruct missing
historical space membership.

Retention runs without a visit to Activity. One process owns one timer and
does not overlap its cleanup attempts. A failed cleanup leaves the next
attempt scheduled. Shutdown cancels the timer and waits for its active
delete within the server's shutdown budget.

This feature is generic on both builds. Usage summaries, page-view counts,
content health and a generic metrics export remain planned layers. Each
deployment chooses its own metrics dashboard.
