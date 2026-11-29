# sotai_list_my_tasks gate

This gate checks the MCP tool `sotai_list_my_tasks` against its failure list. It
drives the real server, PostgreSQL and Redis, and calls `/mcp` with three
read-only tokens: a personal access token with scope `read`, an OAuth token with
scope `read`, and an Entra token with scope `Folio.Read`. It imports no server
module. It reads the server's database only to wait for the page index and to
check its own fixtures.

```sh
node --import tsx e2e/my-tasks/run.ts
node --import tsx e2e/my-tasks/run.ts --only=R02,R16
node_modules/.bin/tsrs -p e2e/my-tasks/tsconfig.json --noEmit
```

You need Node 24 or later, installed dependencies and Docker Compose. The gate
reuses the stack of `e2e/entra` (ports 5330, 5331, 5830, 6730 and 8330). It
refuses an existing `data/` or `.env`. It needs no web build or browser.

The server runs three times on one database:

1. `TASK_REMINDER_TIME_ZONE=Pacific/Pago_Pago` (UTC-11): every row.
2. `TASK_REMINDER_TIME_ZONE=Pacific/Kiritimati` (UTC+14): rows 15, 16 and 17
   again. The local dates of the two zones differ at every instant, so a server
   that reads "today" or a date-time in another zone fails one of the phases.
3. `TASK_DONE_STATES=Shipped`: row 12 with another set of done states.

Row 28 then starts the server with an unknown zone and expects it to stop.

Each run writes `artifacts/<run>/results.json` (source commit, command, HTTP
observations, results), `report.md` and the server logs. Exit 0 means every
check passed. A product failure is `RED`; a fixture failure is `HARNESS_ERROR`.
Cleanup removes the server processes, containers, volumes and `data/`.

## Failure-list map

| Row | Check |
|---|---|
| 1 | `R01` |
| 2 | `R02` (and a restricted page with a grant, as the control) |
| 3 | `R03` |
| 4 | `R04` |
| 5 | `R05` |
| 6 | `R06` |
| 7 | `R07` |
| 8 | `R08`: a board, a table and a form. These keep their properties outside the front matter, so the gate writes `due` and the assignee into their index rows. |
| 9 | `R09` |
| 10 | `R10` |
| 11 | `R11` |
| 12 | `R12`, `R12.shipped` |
| 13 | `R13` |
| 14 | `R14` |
| 15 | `R15`, `R15.kiritimati` |
| 16 | `R16`, `R16.kiritimati` |
| 17 | `R17`, `R17.kiritimati` |
| 18 | `R18` |
| 19 | `R19` |
| 20 | `R20` |
| 21 | `R21`, and a read-only token in every check |
| 22 | `server/myTasksActors.test.ts` |
| 23 | `R23` (the token is refused), `server/myTasksActors.test.ts` (the tool's own answer) |
| 24 | `server/myTasksActors.test.ts`, `R24.parity` |
| 25 | `R25` |
| 26 | `R26` |
| 27 | Every successful call: `structuredContent` against the `outputSchema` of `tools/list`, and equal to the text content |
| 28 | `R28` |

Rows 22, 23 and 24 need a caller that `/mcp` accepts only through an assistant
run or not at all. `server/myTasksActors.test.ts` checks them on the in-process
MCP server with real PostgreSQL:

```sh
DATABASE_URL=postgres://… npx vitest run server/myTasksActors.test.ts
```

## Receipts on 09894765

`artifacts/1794427625363-7721/` is the run on the unchanged product: 30 checks
pass and 2 are RED.

- `R19`: `dueFrom: "2026-13-01"`, `"26-1-1"` and `"2027-5-1"` are refused
  with `Invalid time value`, not with an input-validation error. The pattern
  check does not stop the calendar check in `server/mcp/taskReads.ts`, and
  `toISOString()` throws on the invalid date.
- `R15.local.kiritimati` (beyond the failure list): Sotai writes
  `due: 2027-03-20T23:30:00` without quotes, YAML reads it as UTC, and
  Kiritimati shows `2027-03-21`. `rules.ts` treats a date-time without an
  offset as a local time.

Each other folder holds the report of one run against a planted fault. The
plant was removed after the run, and the file hash was compared with the
original.

| Folder | Plant | Result |
|---|---|---|
| `1794408777677-99561` | `taskReads.ts`: `${visible} OR true` | `R02` RED |
| `1794408843317-2361` | `taskReads.ts`: done states compared without trim | `R12` RED |
| `1794408888357-4136` | `myTasks.pure.ts`: `due <= today` | `R16`, `R16.kiritimati` RED |
| `1794408943276-5927` | `taskReads.ts`: today in UTC | `R16.kiritimati` RED |
| `1794427008295-52311` | `myTasks.pure.ts`: any assignee matches | `R10`, `R25` RED |
