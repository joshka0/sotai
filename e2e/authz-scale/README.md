# Authorization scale gate

This gate measures how page create and page read latency grow with the size
of one space. It owns the items in [FAILURE-LIST.md](FAILURE-LIST.md).

Run from the worktree root:

```sh
npm run gate:authz-scale
```

The command writes [report.md](report.md) and `artifacts/results.json`
(all numbers, the create curve, machine load) and `artifacts/server.txt`.
It exits nonzero when a threshold fails or the budget runs out.

## Thresholds

The coordinator fixed these on 2026-10-20. Do not change them to make a run
pass.

| Measure | Threshold |
|---|---|
| Page create p95 at 5,000 pages (the last 100 creates before 5,000) | under 200 ms |
| Page read p95 at 5,000 pages (300 `GET /api/pages/:id` by a viewer) | under 50 ms |
| Run budget, from server ready to the last read | 15 minutes |

## What the run does

1. Starts the stack of `e2e/authz-sockets/stack.ts` on its own ports:
   server 4991, PostgreSQL 5591, Redis 6491 (`AUTHZ_SCALE_SERVER_PORT`,
   `AUTHZ_SCALE_PG_PORT`, `AUTHZ_SCALE_REDIS_PORT`).
2. Signs up the bootstrap admin, creates one space, invites a viewer (space
   grant `viewer`) and an outsider (no grant), and creates 50 folders.
3. Creates pages one at a time through the real route
   `POST /api/pages {parent: <folder id>, title}` as the space manager. No
   fixture path writes pages around the route.
4. Every 500 pages, takes 30 reads of `GET /api/pages/:id` and of
   `GET /api/nodes/:id` by the viewer.
5. At 5,000 pages, checks that the outsider gets 404 (control: the measured
   route checks access), then takes 20 warm-up reads and 300 measured reads
   of each route.
6. When the budget runs out, stops at once, records the size reached and the
   numbers so far, and fails.

Latency is measured in the gate process around each `sotai_fetch`, one request at
a time. Other agents share the machine; the report records the load average
at start and end. Numbers from a loaded machine are upper bounds.

`AUTHZ_SCALE_PAGES` and `AUTHZ_SCALE_BUDGET_MS` shorten a smoke run. A run
with another page count is never a pass.
