# EF03: Import job admission, execution and restart recovery

Status: review draft. No product behavior changes. Native implementation is parked.

## Failure contract

- Confluence content commits, then report persistence fails or process exits.
- Confluence board creation commits before terminal report persistence.
- Markdown content commits without its report or source map; inspect the same transaction.
- Startup interruption marks a job owned by another active process.
- A late running/progress patch overwrites a terminal job.
- Same-key admission after a lost response creates duplicate jobs.
- A failed terminal write is treated as a durable report.

## Proposed state owner

- Pure unit: `server/importJobLifecycle.pure.ts`.
- Use queued, running, done, error, and interrupted states with an expected-current-state guard. Preserve Markdown atomic page/report/source-map commits. For Confluence, recommend atomic page/report commits; record crash uncertainty until that change is approved.

## States

- Queued.
- Running with partial commits.
- Done, possibly with per-page failures.
- Error.
- Interrupted on startup.

## Required controls

- An independent author derives checks from this failure contract.
- A different model family reviews the formalization before it freezes.
- For concurrency, run TLC, native trace replay, and code plants before acceptance.
- A model-only pass does not establish native or deployed behavior.

## Current source

- `server/confluenceImportJobs.ts`.
- `server/confluenceImportRunner.ts`.
- `server/importJobs.ts`.
- `server/index.ts`.
- `server/markdownImport/job.ts`.
- `server/markdownImport/routes.ts`.
- `server/markdownImport/commit.ts` already commits Markdown page, report, and source map together.


## Parked decision

- Recommend keeping Markdown atomic page/report/source-map commits. Confluence writes content before reporting. Decide whether interrupted Confluence reports must be exact before changing transaction boundaries; a state enum alone cannot fix that gap.
- No new model meets the model-quality bar for this group. No native behavior change is claimed.
