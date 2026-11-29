# ADR 0015: First run and persistent import reports

Status: Accepted for onboarding layer 1, 2026-10-26.
Topic: [[effect-folio-onboarding]]

## Context

A user can read no space on an instance that already has spaces. The old
wizard treated that user as the first administrator. It offered writes that
the authorization kernel refused. Import jobs lived in process memory, so a
restart removed their progress and reports.

## Options

- Use the current user's visible spaces to select onboarding, or use the
  instance's complete space list and the administrator role.
- Keep import jobs in memory, or store jobs and reports in Postgres.

## Choice

First run means the instance has no spaces. Only an instance administrator
sees the start screen. A user with a readable space lands on its home. A user
with no readable space sees an access message and can sign out.

Postgres stores import jobs and their reports. No import credential is stored
in a job. The worker records each page result and continues after a page
failure. A root fetch failure ends the job with a report. A server restart
marks unfinished jobs as interrupted and preserves the results already saved.
Completed reports are unchanged after restart. The creator and instance
administrators can read a report.

The starter space is created in one authorization transaction. It contains
Home, How we work, Runbooks and the Meeting notes page template.

## Consequences

Job access is asynchronous, including in test callers. The report page and
space-home link use the persisted job id. An interrupted import must be
started again with credentials; credentials are not retained for recovery.

Hint dismissal is a user preference in Postgres. The existing personal-write
fence protects changes to it. The tour starts only on request.

Completed import reports are team history. The creator reference stays on the
anonymized Former member row after user removal. Reports contain no personal
profile data or credentials. The coordinator approved this classification on
2026-10-26; the removal gate classifies `import_jobs.user_id` as retained.

User anonymization clears `dismissed_hints` with the other personal preferences.
