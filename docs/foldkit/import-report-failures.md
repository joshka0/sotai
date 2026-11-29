# Import report failure list

This list defines the stage 1 acceptance cases. An independent author derives
Story, Scene, service and browser checks from it. The server contract is in
`shared/contracts.ts`, `shared/confluenceJobs.ts` and `shared/onboarding.ts`.
The existing browser contract is in `e2e/onboarding/CONTRACT.md`.

## Access and identity

- An unsigned visitor opens a report and sees private report data before sign-in.
  Sign-in must keep the requested route.
- The report request returns 401 but private report data remains visible, the
  auth owner is not notified, or polling continues with the expired session.
- The request returns 403 but the report shows private data, treats the refusal
  as a signed-out session, or fails to show a localized error.
- Another user can see a job without being its owner or an instance admin.
  An owner and an instance admin must be able to see the same stored report.
- A report from one signed-in user remains visible after logout or a change of
  user, including when an old request completes after the change.
- A missing job, network failure or other server error leaves an endless loading
  state, hides the error, exposes stale private data, or skips existing request
  connectivity and retry behavior.

## Job lifecycle

- The first request uses the wrong job id or does not encode the route id.
- A queued or running job does not poll, polls overlapping requests, or fails to
  show a later report update.
- A completed or failed job keeps polling. A 401 or 403 keeps polling.
- An old response for job A replaces job B after navigation from A to B. A
  response whose job id does not match the requested id is accepted.
- The route unmounts, but a timer, request, listener or private report remains
  active. A response that arrives after unmount changes the page or a later
  user's report.
- A request fails or returns malformed data, but a previous report is presented
  as the answer to the new request.

## Report and navigation

- Imported, skipped or failed counts do not equal their report arrays. Empty
  arrays must show zero counts without invented rows.
- An imported page is missing, duplicated, has the wrong title or has a link to
  a different URL. Clicking a link must navigate to that URL in the real app.
- A skipped or failed page is missing, duplicated, or loses its title or reason.
  A failed import must retain any report rows that the server returned.
- The destination link uses the wrong target space. If no target space exists,
  the link must go to `/`.
- Loading, error, counts, page rows or destination links lose the current
  translations, accessible roles, keyboard access or layout at phone width.
- A terminal job with no report is presented as a job that is still running.
- A job in the `error` state hides its server-provided error or loses the
  localized error label. The error remains visible whether or not a report is
  present, and returned report rows remain visible beside it.
- Nonempty failed or skipped rows have no localized section heading. Empty
  sections must not show a heading. The skipped list keeps its stable
  `import-skipped` test identifier.
- A report with warnings hides, changes, duplicates, or reorders the warnings.
  A nonempty list has its localized heading and `import-warnings` identifier;
  an empty or absent list has no warning heading or rows.
- A refresh failure or a late response removes the active report's job error or
  warnings, or exposes those values for a different job or session.

## Response boundary

- A successful response is empty, invalid JSON, null, or has a wrong field type,
  unknown status, missing required field, malformed report or wrong job id,
  but reaches the view as a valid job.
- Extra fields in an otherwise valid response cause rejection. The shared Zod
  contract remains authoritative; the Effect decoder must accept its valid
  report shapes and reject invalid ones.
- A skipped or failed row with a valid shared `reasonCode` is rejected because
  the decoder drops that field before the shared report check. An absent or
  invalid reason code must still be rejected.
