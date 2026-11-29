# Authorization scale failure list

This list states what must fail for the scale gate
(`npm run gate:authz-scale`). It was written before the gate code.

The thresholds are fixed by the coordinator on 2026-10-20. Do not change
them to make a run pass.

| Threshold | Value |
|---|---|
| Page create p95 at 5,000 pages | under 200 ms |
| Page read p95 at 5,000 pages | under 50 ms |
| Run budget | 15 minutes |

Setup: one server, one space, 50 folders, 5,000 pages spread evenly over
the folders. Every page goes through the real create route
`POST /api/pages` with `{parent: <folder id>, title}` as the space manager.
No fixture path writes pages around the route.

| Id | Failure the gate must catch |
|---|---|
| P1 | The p95 latency of the last 100 creates before the space holds 5,000 pages is 200 ms or more. The gate also records p50 and p95 of the last 100 creates before 1,000 and 2,500 pages. Those two windows have no threshold. |
| P2 | At 5,000 pages, the p95 latency of 300 `GET /api/pages/:id` reads of random pages by a viewer is 50 ms or more. The viewer reads through a space grant. The gate also records `GET /api/nodes/:id` for the same pages, without a threshold. |
| P3 | A create or a read answers other than 2xx. The gate fails at once and records the size reached. |
| P4 | The run does not reach 5,000 pages and the reads within 15 minutes. The gate stops, records the size reached and the numbers so far, and fails. |
| P5 | The read check is not an authorization check: a user without a grant reads a page (must be 404). This is the control that the measured route checks access. |
