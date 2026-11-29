# Admin Activity gate

This gate checks the cases in [FAILURE-LIST.md](FAILURE-LIST.md): the admin
Activity log over `audit_log`. An independent author wrote it before the
feature existed. Every test title starts with its case id, for example
`[L09]`. The same suite runs on both builds (`main` with Foldkit,
the legacy React build with React). No spec names a UI toolkit.

Run from the repository root:

```sh
npm run gate:admin-activity                       # everything
npm run gate:admin-activity -- --project=api      # server, database and source cases (no web build)
npm run gate:admin-activity -- --project=ui       # browser cases (builds web/dist when its inputs changed)
npm run gate:admin-activity -- -g '\[L09\]'       # one case
```

You need Node 24 or later, the installed dependencies (`npm ci`, then the
HeroUI post-install step), Playwright's Chromium headless shell, and a running
Docker daemon. Free ports: 4895 (server), 5483 (PostgreSQL), 6393 (Redis).
The runner stops with an error if one is occupied. It never stops the owner
of a port.

## What it starts

- The runner starts `postgres:17-alpine` and `redis:7-alpine` in Docker
  containers named `sotai-activity-gate-pg-<pid>-<id>` and
  `sotai-activity-gate-redis-<pid>-<id>`, with a random database password. It
  removes both at the end, also on Ctrl-C.
- Each spec file starts the real server (`server/index.ts`, production mode,
  `ASSET_BACKEND=local`, `TZ=America/Los_Angeles`) on a database that it
  empties first. People, spaces and pages come from the public API. Audit rows
  with a chosen time or actor come from SQL, because only the database can
  show them. One worker runs everything.
- The web client is built once by the runner (`npm run build`, reused when
  every input file is unchanged). The `ui` project needs it.

## Projects and files

| Project | File | Cases |
|---|---|---|
| `api` | `api-*.spec.ts` (shared setup in [api-fixture.ts](api-fixture.ts)) | A01-A05, A07-A10, L01-L13, L15, C01-C06, V01-V04 |
| `api` | [retention.spec.ts](retention.spec.ts) | R01-R04, R06-R08 |
| `api` | [source.spec.ts](source.spec.ts) | U06, U07, U09 |
| `ui` | `ui-*.spec.ts` (shared setup in [ui-fixture.ts](ui-fixture.ts)) | A06, A07, L09, L14, L15, U01-U06, V04 (browser parts) |

Shared code: [harness.ts](harness.ts) (server lifecycle, SQL seeds),
[world.ts](world.ts) (people, spaces, HTTP client, CSV reader), [env.ts](env.ts)
(ports, base commit), [run.ts](run.ts).

## Evidence

Each run writes, under `artifacts/`:

- `report.md` and `report.json`: one row per case id of the failure list (PASS,
  FAIL, NOT RUN, NOT COVERED), the first failure line, source SHA, the base
  commit, exit codes (Playwright, build), the repeat command.
- `results.json`: the Playwright JSON result.
- `test-results/<case>/trace.zip` and screenshots. Open a trace with
  `npx playwright show-trace <path>`.
- `server-<spec>.log`: the server output.
- `typecheck.log`, `build.log`.

Every wait is short: 60 s per test, 8 s per assertion, 20 s per HTTP request.
Server starts and the retention restarts get their own larger budget (900 s
in `beforeAll`, because a cold `tsx` start on a loaded machine takes minutes).
A hang fails fast; a setup failure is a harness failure and shows as the
failure of the first test of the file.

## Assumptions of the author

The failure list leaves these open. Each is a choice that a reader can
challenge. A test that depends on one says so in its failure message.

- **Page ids.** The list says `pageId` is a page UUID. Real page ids are
  26-character ULIDs (`01M7067Z...`). The tests filter by real page ids and
  never send an invalid `pageId` to expect 400. If the implementation
  validates a UUID, the page filter is wrong for every real page.
- **`space` filter and an unrelated action.** A row such as `token.revoked`
  whose target is text that equals a space slug is not an event of that space
  ([L06]).
- **Authorization before validation.** A non-admin gets 403 for a bad cursor
  or limit as well, never 400 ([A02]).
- **View event metadata.** The list and the export differ in `target` or
  `meta`, the export's text says `export` or `csv`, and the list's does not
  ([V02]). The event stores no IP address, session value or credential text
  ([A09]).
- **CSV formula protection.** A cell whose original text starts with `=`,
  `+`, `-`, `@`, tab or CR carries one extra leading character and then the
  original text ([C03]). No cell of any column starts with one of those
  characters.
- **Download.** `Content-Type` starts with `text/csv`; `Content-Disposition`
  is `attachment` with a fixed-looking `*.csv` name ([C04]).
- **Refusal status.** A disabled admin, a signed-out session, a PAT, an agent
  token and a run grant get 401 or 403 ([A03], [A04]); anonymous gets 401
  ([A01]); a signed-in non-admin gets 403 ([A02]).
- **Retention clock.** The real clock, with 15 minutes of margin around the
  365-day cutoff ([R01]).
- **UI selectors** (see `NAME` in [ui-fixture.ts](ui-fixture.ts) for the exact list):
  accessible names only. The page is `/admin/activity`. The nav entry is a
  menu item named `Activity` in the `User menu` (where Users, Spaces,
  Assistant analytics and General are today). Filters are labelled `Person`, `Action`,
  `Space`, `Page`, `From`, `To`. Paging is a button named `Next`. The export
  is a link or button whose name contains `CSV`. Loading is a `status` role or
  `aria-busy`; an error is an `alert` with a button named `Retry` or `Try
  again`. A filter applies on change, on Enter, or through a button named
  `Apply`, `Filter` or `Search`.
- **Translations.** New English keys are found by diffing every
  `i18n/**/en.json` against the base commit. Each of the eleven other
  languages must have each new key with text ([U06]).

## How the suite was checked

The gate was first run against the code without the feature
(`artifacts/report.md`, source `b2f7f219`): every feature case fails (404, a
missing page, no migration, no index). Two stated regression guards pass on
that code: A10 (`access.admin_read` is still written; the implementer must keep
it) and U09 (type check and build), plus the guard test inside A09 (a plain
page read writes no audit row).
To check that the failing cases are satisfiable and fail only for the intended
reason, the author also ran the `api` project against a throwaway proxy that
implements the contract in front of the real server. All 33 server cases
passed against it. That proxy is not part of the repository. The `retention`
and `ui` cases have no such oracle: their assertions behind the first failing
step are checked by reading only. Setting `ACTIVITY_GATE_SERVER_PORT` moves the
real server to another port so that a proxy can listen on 4895.

## Cases this gate cannot show

- R05 (a timer left alive after shutdown, two timers in one instance): no
  observer outside the process, and the contract forbids a test hook.
- R03 overlap and R02 24-hour repeat: need a controlled clock or hook. Only the
  startup cleanup and a failed startup cleanup are tested.
- R01 one-millisecond, leap-year and DST boundaries: need a controlled clock.
  The cutoff function is pure: the implementer must cover it with an isolated
  check from the failure list.
- A04 OAuth and Entra tokens: need an identity provider. PAT, agent token and
  run grant are tested.
- U08: shown by running this same suite on both builds.
- A06 late response after sign-out: the browser parts that need no knowledge
  of the sign-out control are tested (see `NAME` in [ui-fixture.ts](ui-fixture.ts)).
