# Live-session and share-link gate

This gate checks INTENT rule 43 (live sessions are re-checked at once) and
the share-link rules against the real server, over HTTP and real
WebSockets. It owns the items in [FAILURE-LIST.md](FAILURE-LIST.md):
S1-S7 (collaboration socket), L1-L9 (share socket), A1-A6 (share links and
agents) and T1-T3 (trash restore keeps the page's policy).

Run from the worktree root:

```sh
npm run gate:authz-sockets
```

The command writes [report.md](report.md) and, under `artifacts/`,
`results.json` (Vitest), `run.json` (source revision, file hashes, ports,
server PIDs) and `server.txt` (the redacted server log). It exits nonzero
when a case fails.

## Isolation

- One run starts PostgreSQL 17 and Redis 7 in a new Compose project
  (`sotai-live-gate-*`, data in tmpfs), and one server process.
- Default ports: server 4990, PostgreSQL 5590, Redis 6490. Set
  `AUTHZ_LIVE_GATE_SERVER_PORT`, `AUTHZ_LIVE_GATE_PG_PORT` and
  `AUTHZ_LIVE_GATE_REDIS_PORT` to move them. The gate refuses an occupied
  port and never stops its owner.
- The gate refuses an existing `data/` or `.env`. On exit it stops its
  server, removes its Compose project with volumes, and removes `data/`.
- Cases share the server but not access state: each case creates its own
  space and invites its own users. There is no per-case database reset.
- The gate files end in `.gate.ts`, so `npm test` does not run them.

## How a check proves a write was refused

The server writes a live document to disk `WRITE_DEBOUNCE_MS` after the last
change (`server/collab.ts`; the gate reads the value from the source). For a
refused write, the gate:

1. Sends the refused write.
2. Has an editor socket in the same room send a control write.
3. Waits until the control text is in the page's `page_content` row and
   in the manager's `GET /api/pages/:id`. This fails the case when the setup
   cannot persist an allowed write.
4. Waits until at least two debounce periods passed after the refused write.
5. Requires that the refused text is in neither the file nor the read.

"Closes" means the server closes the open socket within 3.5 seconds. After
each close the gate also requires that a new upgrade with the same
credential is refused.

## Self-check (plants)

Each plant was applied alone in an uncommitted copy of `server/collab.ts`,
the gate was run, and the plant was reverted (`git status` showed no change
under `server/`, `web/` or `shared/` afterwards). Run on 2026-10-20 on
`f4ecbfe` plus the gate commits. T1-T3 were added after the plant runs.

| Plant | Change | Cases that turned red |
|---|---|---|
| a | The collab socket skips `conn.close` when `watchAccess` reports rank 0 | S3, S5, S6, L6, L7, L8 (S4 stays green: disable also closes through the session binding) |
| b | The share socket checks the link's own page instead of the requested page | L2, L3, L4, L5 |
| c | Every rank, not only editor and up, may send Yjs updates | S2, S7, L1 |

A5 was red in every run, plants or not. A6 was added after the plant runs.

## Limits

- Timing: the close deadline is 3.5 s; L7 uses an expiry 8 s after link
  creation. A heavily loaded machine can make L7 fail its setup check
  ("open the socket before the expiry"); the message says so.
- A5 and A6 follow the operator decisions 12 and 13 of
  `e2e/authz-http/CONTRACT.md` (2026-10-20): a strict share-link create
  body, and an agent revoking its owner's link within its ceiling.
- T3 restores as a second instance admin who is a space and page editor but
  not a manager. Today only space managers and instance admins see trash
  items, so this is the one restorer who passes the trash check and still
  lacks the manager role. T3 assumes the restore re-applies the restriction
  as the restoring user; a restore that re-applies it as the original
  restrictor would succeed instead. The coordinator holds this question.
- Not covered: the notification socket `/events` (the sign-in gate item 32
  covers sign-out and disable), and rule 75 for a signed-in user who
  presents a link.
