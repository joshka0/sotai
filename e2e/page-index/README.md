# Page index gate

Run `npm run gate:page-index` for the 35 items of [the failure list](FAILURES.md), the contract of
[ADR 0025](../../docs/adr/0025-page-index-consistency.md) and its
[runtime contract](../../docs/adr/0026-page-index-runtime.md). Item N is case `P0N`/`PNN`. Use
`-- --only=P09,P10` to select items.

The gate starts PostgreSQL 17 and Redis 7 in a private Compose project and the repository server
(`server/index.ts`) as one or two replicas on that one database, and removes all of it at exit. It speaks
the public HTTP API, the MCP endpoint and the y-websocket protocol of `/collab/:id`. It reads the stack's own
Postgres for what the failure list names: the committed body, `updated_at`, the retry columns, and the locks.
It imports no server module.

`PAGE_INDEX_SERVER_ROOT=<checkout>` runs the server from another checkout of the repository (for example a
`git archive` of an earlier commit, to see which items go red on old code). `PAGE_INDEX_SERVER_SOURCE` only
labels that checkout in the report.

## What the harness does

- `locks.ts`: psql-like holders (`BEGIN; SELECT ... FOR UPDATE`, kept open until `ROLLBACK`) and the
  observations that prove an interleaving: `pg_blocking_pids` (who waits for whom), `pg_locks` tuple locks (which
  row a waiter queues on), `pgrowlocks` (which backend holds a row lock), `application_name` (which replica owns
  a backend; each replica sets `PGAPPNAME=pi-rN`).
- `stack.ts`: two replicas, `SIGKILL`/`SIGTERM` of one replica, `docker pause` of Postgres, Postgres log since a
  time (deadlock scan), a second database for the migration case.
- `oracle.ts`: "the index matches its content". It derives the title, headings, blocks, tags and front matter
  from the committed body (psql), then compares them with `GET /api/pages/:id/meta`, the page tree and search.
- Every case that needs an interleaving checks a **checkpoint** first. A checkpoint that is not reached is
  reported as `RED(checkpoint)`, not as a product assertion.

## Results

`PASS`; `RED` with a kind: `product` (an assertion failed), `not-implemented` (a column, table or field that
ADR 0025 adds is absent), `checkpoint` (the interleaving the item needs did not happen); `HARNESS_ERROR` (the
gate itself broke); `NOT_EXPRESSED` (see below); `BUDGET`.

Each run writes `out/<run>/results.json` (with the evidence each case noted), `out/<run>/report.md`,
`server-r0.txt` and `server-r1.txt`. `out/report.md` is the latest report. `out/` is ignored by Git.

Ports 5370, 5371 (replicas), 5870 (Postgres) and 6770 (Redis) must be free. The gate refuses an existing `.env`.
It keeps an existing `data/` in the server root and removes `data/` only when it created it.

## Not expressed or only partly expressed

- Item 33 (OCR) needs an S3 asset store, tesseract and rendered scan images. `P33` reports `NOT_EXPRESSED`.
- Item 18: the gate has no API to move or delete one attachment file, so only the import batch, the attachment
  upload and the appearance asset steps run. A space created and deleted is item 17.
- Item 4: the pairing check covers title, headings, blocks and tags of one body. Front matter pairing is item 3.
- Item 25 uses nested block quotes as the body the index cannot parse (the parser overflows its stack).
- Item 27 fills the database with the code before the migration existed, then starts the code under test on it.
- Item 30: only the room snapshot initialization is reachable from outside. `storeClientSnapshot` runs only on an
  error path of the collab save, so no request or socket message triggers a client snapshot upload.
- Item 32: a copy must keep icon and properties; its `order` is not asserted (a copy may take its own place in
  the tree). A trash restore must keep order, icon and properties.
- Item 28: the pool is smaller than 20 connections, so the checkpoint asks for at least 8 backends that wait on
  the lock while all 20 saves are unanswered.
- Item 17: a deleted space's slug does not come back (ADR 0025 R3, amended). The case covers the absent space, its
  creation, its deletion and its restore as `<slug>-restored`. Re-creation under the old slug is future work.
- Item 25 runs twice. The nested block quotes case commits through REST. The second case commits front matter that
  is not YAML in SQL, because REST answers 500 for it (also for a later valid save of such a page).
