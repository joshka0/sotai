# MCP transfer advisory-domain review

Reviewed product: `c956f66d10ce38ad6575700bcb0e9199849cf178` (`gitlab/main`).
Previous sync: `6b410ecfbd85e1f9cacecb729775f2c77f6330a6`.
Topic: [[effect-folio-tla-bindings]].

## Result and scope

The three additional advisory users cannot collide with an MCP permit key.
Their callers add no cycle through MCP's blocking lock order.
The source binding now covers all seven PostgreSQL acquisition sites and eight
key users. The existing permit helper supplies two of those users.
All 28 frozen expected values stay unchanged.

The complete source rebind is blocked. The 1091-file covered audit remains
incomplete. A reachable Entra delegated MCP identity has a credential kind
that upload staging rejects. The parent requested a separate migration fix
and an unchanged sync marker. This MR does not claim complete refinement,
source acceptance, runtime acceptance, or a product fix.

## Key inventory

Each `hashtext` result is a signed int4. Each `hashtextextended` result is a
signed int8. The bounds on input strings do not affect the disjointness argument.

| User | Key and form | Lifetime and connection | Acquisition and release |
| --- | --- | --- | --- |
| Authorization | `(590161, 0)`, `(int4,int4)` | Transaction; authorization client | `server/authorization/store.ts:33,134`; COMMIT or ROLLBACK at 148,156. |
| MCP upload | `(590162, hashtext(uploadId))`, `(int4,int4)` | Session; dedicated permit client | `server/assetTransfer/limits.ts:58`; `permits.ts:56,59`; unlock all at 113 or destroy client. |
| MCP slot | `(590163, n)`, `n` in 1..2, `(int4,int4)` | Same permit client and session | `server/assetTransfer/limits.ts:60`; `permits.ts:62`; same release. |
| Reminder scanner | `(590164, hashtext(current_schema()))`, `(int4,int4)` | Transaction; scanner's own client | `server/taskReminders/scanner.ts:16,25,26`; COMMIT at 60 or ROLLBACK at 29,66. |
| Entra run | `(590165, hashtext(current_schema()))`, `(int4,int4)` | Session; dedicated run-lock client | `server/entraSync/runStore.ts:11,87,91`; explicit unlock at 97, release at 100. |
| Saved searches | `hashtextextended('saved_searches:' + userId, 44)`, int8 | Transaction; enabled-user write client, or its outer client | `server/savedSearches.ts:35,36`; `server/auth/personalData.ts:19,23`. |
| Assistant analytics | `hashtextextended('ai_unanswered:' + runId, 0)`, int8 | Transaction; same personal-write ownership | `server/assistant/analytics.ts:147,148`; same transaction helper. |
| Stored-marker migration | `7407712345`, int8 | Startup transaction; `withTransaction` client | `server/sotaiDataMigration.ts:19,140,141`; transaction ends through `server/db/pool.ts:219`. |

`server/db/redis.ts:127` supplies `withSpaceLock` through Redis `SET NX PX`.
It has no PostgreSQL key. The PostgreSQL inventory therefore excludes it.
`permits.ts:92` reads `pg_locks`; that query takes no advisory lock.
The unlock calls are releases, not additional key users.
The repository search covered `server`, `shared`, and `db`, including SQL and
advisory helper names. No additional PostgreSQL acquisition site was found.

## Disjointness

PostgreSQL treats a bigint and a two-int key as separate lock spaces.
The [advisory-lock reference](https://www.postgresql.org/docs/18/functions-admin.html#FUNCTIONS-ADVISORY-LOCKS)
states that they do not overlap.
The [pg_locks reference](https://www.postgresql.org/docs/18/view-pg-locks.html)
assigns bigint keys `objsubid = 1` and two-int keys `objsubid = 2`.

For every pair of signed int4 second keys, equality of two-int keys requires
equal first keys. The new first keys, 590164 and 590165, differ from 590162
and 590163. Thus no schema name, schema-hash collision, upload ID, upload-hash
collision, or slot number can make a new two-int key equal an MCP key.
All first keys fit signed int4. The migration's one-argument call remains
int8 and therefore cannot collide with an MCP key under any input.

Different bigint users can collide with one another. Hash prefixes and seeds
do not prove otherwise. This review claims separation from MCP keys only.
An upload-hash collision can refuse another upload before assembly. It cannot
add an assembly or publication; that existing availability limit remains.

## Lock order

The relevant question is a wait cycle, including waits through separate clients.
A shared table alone is not a new acquisition edge.

- **MCP permits.** Both acquisitions use `pg_try_advisory_lock` and refuse
  without waiting (`permits.ts:56-64`). Work holds the permits while it enters
  authorization (`complete.ts:111,118`). The permit fence reads the catalog
  under admission (`permits.ts:92`); it acquires no lock on the permit client.
- **Entra.** `run.ts:127` takes the run lock before `execute`. `execute` starts
  the generation through authorization (`run.ts:62`, `runStore.ts:61-65`).
  Each applied item also enters authorization (`apply.ts:77`). This adds
  `Entra run lock -> authorization -> existing user/reservation/session order`
  when an item removes a user. The run-lock client differs from each item
  client. Removal returns its cleanup and commits before the caller awaits
  it (`removeUser.ts:25-31`, `run.ts:105`). No transfer path takes the run lock.
  The only `withSyncLock` caller is `runSync`; its callers are the manual
  route (`routes.ts:34`) and scheduler (`schedule.ts:13`). Neither holds an
  authorization transaction. Even a future reverse caller would try once,
  not block on this lock; current code has no reverse edge.
- **Reminders.** The scanner tries its lock once, then reads index, settings,
  users and authorization state before inserting outbox rows (`scanner.ts:25-60`).
  `authorization.refresh` reads revision/state through the pool (`store.ts:69-90`).
  It takes neither the authorization queue nor its advisory lock.
  `eligibility.ts:41` calls `activeReaders`; `tasks/assignments.ts:75-84` and
  `auth/session.ts:42-52` read rights without entering that queue.
  The scanner never calls transfer, sync, or migration. Its timer starts
  after listen (`index.ts:347,351`). No reverse MCP edge exists.
- **Migration.** The migration takes its bigint lock before content, version
  and appearance writes (`sotaiDataMigration.ts:141-164`). It never enters
  authorization or transfer and never locks transfer staging/reservations.
  Startup awaits it at `index.ts:208`, before listen at 347 and timers at 349-351.
  Other replicas may already serve requests, so startup order alone is not
  the argument. Those requests never acquire this migration lock. MCP asset
  publication inserts assets and space files; it does not update the content,
  version or appearance rows this migration locks (`assetPublish.ts:120-139`).
- **Existing bigint users.** Both take an enabled-user share lock before their
  bigint lock, then write only their own feature rows. Neither enters the
  authorization queue afterward. Authorization rejects entry from personal
  or SQL transactions (`store.ts:125`). A bigint collision may add contention,
  but these paths do not add a return edge through an MCP permit or staging row.

No new MCP action or blocking acquisition is needed in `Locks.tla`.
The new users are independent actions or existing authorization/removal actions.
Their other work projects to stuttering in the MCP model. `Permits.Collide`
remains the fault-only namespace-alias action. Its invariant remains unchanged.
This is a source argument plus the existing bounded check, not a model of every
application row lock or every external service's progress.

## Governing decisions and source history

| Record | Constraint retained |
| --- | --- |
| ADR 0014 | Queue before enabled-user fence; no re-entry while an outside writer holds the user lock. |
| ADR 0019 | Frozen transfer limits; dedicated nonblocking permits; current authority and one database queue. |
| ADR 0028 | Connection-owned Entra run lock; generation before Graph application; removal cleanup after COMMIT. |
| ADR 0029 | Entra delegated tokens are a third accepted MCP credential kind. |
| `docs/adr/0031-task-due-reminders-in-chat.md` | One cross-replica reminder scanner and an outbox. |
| Verify skill, Source binding | Broad coverage; exact source derivation; preserved expected values; sync means reviewed refinement. |

Source history checked: `13ccc8d6e` introduced the existing binding review;
`7d7b695e8` last moved this sync; `4c463eb6f7` gives the current Entra lock;
`116264b2d2` adds the scanner; `7e8646dc98` adds the marker startup step.
`2f2ecbafa` adds Entra delegated MCP identities.
The review also read the transfer, identity, queue, pool, removal and publisher
diffs and their scoped commit messages since `6b410ecf`.
No issue-tracker or error-service claim is used. This is a source/formal review,
not a production incident investigation. No agents were launched.

## Binding and mutant changes

- `otherAdvisoryNamespaces` derives `[590161, 590164, 590165]` from three
  tracked declarations. Each capture must match once and remain covered.
- The frozen `expected: null` for this derived list remains null.
  Every other frozen expected value also remains byte-for-byte equivalent.
- The acquisition inventory adds Entra, reminders and startup migration.
  Key-encoding checks pin their two-int or one-bigint SQL forms.
  The Entra unlock expression must match its acquisition key.
- `binding-mutants.py` copies source files into a private temporary Git tree.
  The original copy must pass the real `read_bindings` function.
  Each of four faults changes one new namespace to upload or slot namespace.
  Only `ValueError("advisory namespace collision")` counts as caught.
  The restored source must pass again. Product files in the task tree never change.
- Both normal and `mutants` modes run the source mutants after the 62 TLC faults.
  No TLA module, configuration, bound, invariant, temporal property or old mutant changes.

## Incomplete covered-diff audit

There are 1091 changed covered files between the old sync and this product head.
The retained prior AST inventory at `4ba459df` classifies 478 equal ASTs,
371 changed ASTs, 205 added/removed files and 37 non-TypeScript files.
Only `server/auth/emailProofs.ts` and `server/auth/graphEmailProofs.ts` change
within coverage from that head to `c956f66d`.
These counts reuse the prior inventory; this slice does not rerun its parser.
Equal ASTs need no transition change, but these counts do not establish the
remaining files' semantic refinement.

| Reviewed subset | Classification | Remaining limit |
| --- | --- | --- |
| Transfer operations, completion, permits, session and limits | Whitespace and current tool-name messages; cleanup adds telemetry. | No transfer transition or bound changes found. |
| Shared asset publisher and asset mode writer | Whitespace; store/metadata order and queued mode write remain. | Complete checks still pin actual source order. |
| Authorization and SQL transaction helpers | Credential admission, expired-context checks, explicit COMMIT and extracted loaders. | Full dependency refinement remains incomplete. |
| Advisory users and direct callers | New domains as listed above. | The lock-domain argument is complete for these users. |
| MCP identity/transport and migration 061 | New credential kind reaches unchanged restricted staging schema. | Confirmed schema failure below. |
| Remaining covered changes | Not fully classified in this slice. | No complete source-sync claim. |

The full filename inventory and covered commit list remain in the local evidence.
They explicitly mark semantic classification incomplete. This review does not
claim all covered diffs were read. There is no exact new sync edit to prepare:
the audit and product fix must finish before a later reviewed commit can be named.

## Schema failure on unchanged main

`auth/identity.ts:160-177` returns `kind: 'entraDelegated'` with write scope.
`mcpRoutes.ts:51-53,72` passes that kind to `transferCaller` and the full MCP server.
`mcp.ts:68` registers transfer tools. `mcp/assetTransfer.ts:52-60` checks for a
credential and write scope, without restricting its kind.
`assetTransfer/operations.ts:93-98` inserts `identity.kind`.
`db/migrations/061_content_ingest.sql:17` accepts only `personalToken` and `mcpOAuth`.
A search of every migration finds no later change to that constraint.

A disposable, network-isolated Postgres 17 container applied the exact migration
from unchanged `c956f66d`. Minimal `users` and `import_jobs` prerequisites let the
whole migration run. Identical zero-byte inserts differed only in credential kind:

| Kind | psql exit | Result |
| --- | ---: | --- |
| `personalToken` | 0 | Insert accepted. |
| `mcpOAuth` | 0 | Insert accepted. |
| `entraDelegated` | 3 | SQLSTATE 23514, `asset_upload_sessions_credential_kind_check`. |

The reproduction establishes the real database refusal. It does not exercise
an HTTP request, a real Entra token, or the complete application build.
The source trace establishes reachability. The container was stopped and removed.
The parent confirmed ADR 0029 has no transfer restriction and assigned the schema
fix to a separate slice. This MR changes neither product code nor the constraint.

Failure list for that slice: a valid Entra write caller can begin, resume and
complete its own transfer; read scope fails before staging; a foreign kind/id
cannot access the session; PAT/OAuth behavior remains; migration is forward-only.
An independent author must derive the product tests from that contract.

## Checks and evidence

The first full run uses all unchanged model/configuration inputs and catches
all 62 TLC mutants. It also executes the four new source mutants because the
checker suffix changed before that stage ran. Its exit is 2 for covered drift;
it is not a pristine pre-edit checker receipt. The original binding was separately
loaded from Git with its original JSON and rejects the seven-site inventory.

Final command: `bash tla/mcp-transfer/check.sh`. Exit 2: 11/11 instances pass,
62/62 TLC mutants are caught, and 4/4 source mutants are caught. The binding
controls pass. The final source guard reports covered drift, as required by
the retained marker. There is no `in sync with` claim. Shell syntax, Python
syntax and `git diff --check` pass. Model/configuration hashes match the first
run. No npm install, type check, browser test, HTTP gate, or deployment ran.
Local evidence root: `<evidence-dir>/c956f66d/`.
`baseline/` retains the first logs and model inputs; `original-binding/` retains
both original binding files. `schema-repro.py` and `schema-repro.json` retain
the database command and result. `audit-inventory.json` and `covered-commits.txt`
retain incomplete-audit provenance. Nothing here is a deployment receipt.

## Questions for the independent reviewer

- Do the key table and connection ownership match all current advisory users?
- Does the Entra-to-authorization edge have any reachable blocking reverse path?
- Is scanner refresh correctly excluded from the authorization queue edge?
- Do the source mutants prove the new declarations feed the collision guard?
- Does the separate schema slice restore Entra transfer before a later full rebind?
- Complete the remaining covered refinement audit before moving the sync marker.
