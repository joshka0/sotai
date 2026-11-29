# MCP transfer source rebind

Reviewed product: `9c964432528c6d4c8f29e6c135337d405d5c7f1b` (`gitlab/main`, 2026-11-16).
Previous sync: `6b410ecfbd85e1f9cacecb729775f2c77f6330a6`.
Topic: [[effect-folio-tla-bindings]].

## Result

The covered source changes refine the existing transfer actions. No model
change or product fix is needed. The audit classifies all 1,097 changed files:
1,040 have no modeled effect; 57 use existing actions. There are zero
`needs model change` and zero `product bug` classifications.

The audit started at `e3a206ae79ae6c13eecbff72c8245d2706a816aa`.
Main then advanced through a web-only undo change. A covered-path diff from
that revision to the reviewed product is empty. Files outside coverage remain
unread, including those two web files. This report does not review their behavior.

## Method and file table

The exact coverage remains `server`, `shared`, `db`, `package.json`,
`package-lock.json`, `docs/design/content-ingest-mcp-transfer.md`, and
`e2e/content-ingest-mcp/CONTRACT.md`. No directory or test exclusion was added
to the gate. `git diff --name-only <old-sync> <reviewed-product> -- <coverage>`
produces 1,097 paths.

Oxc 0.157.0 parses each existing JavaScript/TypeScript pair. Comparison removes
only `start`, `end`, `loc`, `range`, `raw`, and comments. Imports, literal
values, identifiers, types, operators and control flow remain in the AST.
An equal AST is a mechanical classification, not a claim based on `diff -w`.
The other source changes were read against the action map. Exact matching
statements reduce moved-code noise; named contract declarations and route
callbacks were compared separately across their new modules.

| Diff category | Files |
| --- | ---: |
| Equal full program AST | 477 |
| Changed AST | 372 |
| Added | 239 |
| Removed | 3 |
| Existing non-JavaScript/TypeScript | 6 |
| Total | 1,097 |

The per-file table is split by subsystem. Every path appears exactly once.
`none` means no modeled effect; `covers` means an existing action covers the
changed boundary. Each table records the change, classification and reason.

| Table | Files |
| --- | ---: |
| [mechanical-01.md](review-rebind-9c96443252/mechanical-01.md) | 55 |
| [mechanical-02.md](review-rebind-9c96443252/mechanical-02.md) | 55 |
| [mechanical-03.md](review-rebind-9c96443252/mechanical-03.md) | 55 |
| [mechanical-04.md](review-rebind-9c96443252/mechanical-04.md) | 55 |
| [mechanical-05.md](review-rebind-9c96443252/mechanical-05.md) | 55 |
| [mechanical-06.md](review-rebind-9c96443252/mechanical-06.md) | 55 |
| [mechanical-07.md](review-rebind-9c96443252/mechanical-07.md) | 55 |
| [mechanical-08.md](review-rebind-9c96443252/mechanical-08.md) | 55 |
| [mechanical-09.md](review-rebind-9c96443252/mechanical-09.md) | 37 |
| [tests-01.md](review-rebind-9c96443252/tests-01.md) | 55 |
| [tests-02.md](review-rebind-9c96443252/tests-02.md) | 55 |
| [tests-03.md](review-rebind-9c96443252/tests-03.md) | 55 |
| [tests-04.md](review-rebind-9c96443252/tests-04.md) | 55 |
| [tests-05.md](review-rebind-9c96443252/tests-05.md) | 55 |
| [tests-06.md](review-rebind-9c96443252/tests-06.md) | 14 |
| [schema-01.md](review-rebind-9c96443252/schema-01.md) | 19 |
| [authority-01.md](review-rebind-9c96443252/authority-01.md) | 55 |
| [authority-02.md](review-rebind-9c96443252/authority-02.md) | 10 |
| [mcp-01.md](review-rebind-9c96443252/mcp-01.md) | 28 |
| [assistant-01.md](review-rebind-9c96443252/assistant-01.md) | 27 |
| [other-01.md](review-rebind-9c96443252/other-01.md) | 55 |
| [other-02.md](review-rebind-9c96443252/other-02.md) | 55 |
| [other-03.md](review-rebind-9c96443252/other-03.md) | 32 |
| [shared-01.md](review-rebind-9c96443252/shared-01.md) | 50 |

### Test-only classification

The parent approved classification by the checked production import graph,
each diff's imports, and its test declarations. This approval does not remove
tests from source coverage. The graph includes static imports, re-exports,
type imports conservatively, literal dynamic imports, and literal `require`.
Relative resolution uses the exact file, `.js` to `.ts`/`.tsx`, `.mjs` to
`.mts`, extensionless TypeScript and `index.ts`. JSON imports are leaves.
Package imports remain external dependencies, not local test files.
The reachable `createRequire` calls were checked separately: they load only
Yjs, y-websocket, ioredis or the optional Sentry profiler packages.

| Revision | Parsed local source files | Local edges | Reachable files | Reachable test candidates | Unresolved reachable imports | Computed reachable imports |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Old sync | 918 | 5,015 | 446 | 0 / 289 | 0 | 0 |
| Reviewed product | 1,125 | 5,639 | 565 | 0 / 289 | 0 | 0 |

Roots are `server/index.ts`, `server/instrument.ts`, and `db/migrate.ts`.
The reviewed product has the same covered trees as the initial audit head.
The nested dynamic edge from `server/export/routes.ts` to `docx.ts` is
checked explicitly. A walker bug in an early exploratory graph omitted nested
children; that output was discarded. These counts use the corrected walker.

The per-diff import and test-declaration inspection covers the initial 275 candidates.
Fourteen more support files found during the full source sweep also have no
production reachability. These include the demo fixtures, migration world,
table-room support, diagram fixtures and MCP test builders. Their diffs were
read during that sweep. The reproducible graph rerun includes all 289 non-equal test/support paths.
All are unreachable at both revisions and use `none`.
No test or support file is named by this check, `bindings.json`, a model/source
mutant, or a witness. The reachable `server/trash/restoreSupport.ts` was read
in full; it maps restored sidecar paths and does not touch transfer state.

`shared/contracts.ts` has 241 unchanged named declarations in current modules
and 12 changed declarations. The changes concern artifact/guest types,
formula columns, interface language, public-assistant body strictness and the
product rename. None changes the transfer manifest or its frozen limits.
Thirty-four former route registrations were matched across the new modules.
Their changes concern readable-space projections, counts, access display,
artifact upload/history and response-header construction. They do not register
an alternate transfer writer. The Azure icon file is one exported literal
string table: its structure has no imports or executable calls.

Reproduce these inventories with the two scripts in `receipts/rebind-9c96443252/`.
Pass the installed parser entry, output JSON, old sync, and reviewed product
to `inventory.mjs`. Pass the parser entry, output directory, inventory JSON,
and table directory to `imports.mjs`. They neither install packages nor modify the product.
The local source/declaration deltas and raw run logs are retained at
`<evidence-dir>/e3a206ae7/`.

## Action and boundary analysis

### Identity, admission and current authority

ADR 0014 requires the queue before the enabled-user fence. ADR 0019 requires
current authority at every transfer operation and again before publication.
`authorization/store.ts:transaction` still takes the process tail, begins the
SQL transaction, takes `(590161, 0)`, and reloads the committed kernel revision
before domain work. It now also checks the captured write credential before
the callback. `db/pool.ts:activeTransactionClient` routes nested SQL through
that same active authorization client. A standalone SQL credential write
admits before its domain statements. These guards remove accepted traces;
they add no transfer state transition.

`auth/writeCredential.ts`, `writeAdmission.ts`, and `db/transactionContext.ts`
make context lifetimes explicit. A finished transaction cannot lend a stale
client to deferred work. Authorization and SQL scope flags expire before
commit. PostgreSQL must answer `COMMIT`; an answer of `ROLLBACK` rejects.
Cached kernel state, callbacks and notices publish after confirmed commit.
Transfer still returns its receipt only after the authorization transaction
returns. This refines `Locks.Take`, `CurrentAuthority`, `Commit` and `Respond`.

Expected-principal HTTP/socket checks are preconditions. A declaration cannot
grant authority. A mismatch refuses before the transfer handler; absence on a
bearer request preserves its credential identity. Cookie requests do not gain
transfer authority. Socket admission has no staging writer.

OAuth first-use registration now locks client, consent and access-token rows
and revalidates the original raw token in its own authorization transaction.
That transaction finishes before `currentIdentity` returns to begin, chunk or
completion. No assembly permit is held then. It cannot introduce
`session -> authorization` or `enabled user -> authorization` in MCP.
Inside transfer admission, `transferCaller` still uses read-only raw credential
validation, not registration. PAT revoke uses the same queued enabled-user
write boundary as transfer admission.

ADR 0029 adds Entra delegated credentials. `identity.ts` returns the stable
application/user identity, and raw revalidation checks the current JWT/JWKS
and identity match. Migration `081_entra_delegated_upload.sql` now admits
`entraDelegated` beside PAT and OAuth. The earlier staging constraint failure
is no longer present in the reviewed SQL. This audit did not rerun the
PostgreSQL reproduction or claim runtime verification of that product fix.
The model abstracts valid credential identity, not the three enum strings.
The unique retry identity and all capacity checks remain unchanged.

ADR 0036 adds `share_node`, token grant/revoke decisions and guest projections.
The writer uses `authorization.transaction`; kernel changes therefore serialize
with transfer final admission. `mcp/authorization.ts:spaceMemberships` excludes
`guest` from space roles. Page/space/ceiling checks read current kernel facts.
ADR 0047 lets a creator restrict their page through that same queue. These
paths use existing target/ceiling loss and `Revoke` abstractions. Audit views,
email proofs and grant displays do not write transfer state.

The existing model boundary remains: authority-loss scenarios are modeled as
narrowing; arbitrary loss/regain histories and kernel grant correctness are
not newly proved here. Before and after this diff, grants can change current
facts. Rechecking under the common queue remains the source refinement
premise. This report does not expand the model into an authorization proof.

### Sync, removal and advisory locks

ADR 0028 and ADR 0043 govern directory sync and first-sign-in membership.
Graph requests run outside transfer admission. Each applied item enters the
existing authorization transaction. Generation checks precede writes. Disable
and revocation use current-authority loss; user deletion uses `Remove`.
`removeUser.ts` returns the cleanup task after its transaction commits, and
the sync runner awaits cleanup after that return. It does not wait for MCP
finalizers while holding the authorization queue.

The full advisory inventory remains seven acquisition sites and eight users.
Two-int namespaces are authorization 590161, upload 590162, slot 590163,
reminder scanner 590164 and Entra run 590165. The marker migration's bigint
7407712345 and both hashtextextended users remain in PostgreSQL's separate
bigint key space. No new acquisition site appeared since the advisory review.
The new callers introduce no reverse edge into the MCP order. Read the retained
[advisory-domain analysis](review-advisory-domains.md) for the key-space proof.

The scanner uses its own client, tries its transaction lock, reads facts and
writes only `task_reminders`. The worker claims outbox rows on a separate
autocommit client and releases row locks before remote delivery. Neither
acquires transfer reservations, sessions or permits. Telemetry wraps cleanup
with `withUnitSpan`, which awaits and returns the same work result or error.
Thus `Expire`, `Forget`, `Remove`, and the permit lock model remain applicable.

### Assembly, publication and other writers

`assetTransfer/complete.ts` and `operations.ts` change tool labels only.
The assembly client and both nonblocking permit acquisitions are unchanged.
Completion still assembles/hashes before queue admission. Inside final
admission it checks identity, enabled user, session, expiry, state and mode.
It then stores the object, releases `held.snapshot`, checks abort, publishes
metadata, updates the receipt, deletes chunks, and calls the final permit
fence. The queue/session locks remain until confirmed SQL commit. No new
metadata publication or receipt path bypasses that sequence.

The Confluence importer passes its existing importer object through the
exported `asImporter`; object stores remain before admission, and current
page permission is checked by its queued writer. Non-transfer page, room,
formula, export, search, activity and notification changes do not allocate
transfer sessions or assembly permits. Page move/delete/restrict effects
remain visible through current target and stable-space checks.

ADR 0045 stores HTML artifact bytes in `html_artifact_blobs`, separate from
attachment objects and upload staging. Artifact copy/restore and deferred GC
use content/version locks, not upload or slot keys. Migration 079 validates
version ownership at startup; a failed startup is not an admitted transfer.
Transfer target validation still requires a document, so the new artifact kind
cannot become an unchecked transfer target. Completed attachment semantics
and rollback's shared-object preservation are unchanged.

The external agent adapter uses `assistant/grantedRuns.ts` at `/mcp`, but its
handle is filtered by `MCP_ONLY_TOOL_NAMES`. That set includes every member of
`ASSET_TRANSFER_TOOL_NAMES`; `tools.call` rejects names absent from the handle.
A run grant therefore adds no transfer credential kind or alternate transfer
writer. New diagram and task tools are reads. Prompt/skill moves and interface
language changes do not change the protocol.

## Actions taken and verification

- Updated the action map for the current admission, credential and commit boundaries.
- Corrected stale action-map migration references from 060 to 061.
- Advanced the sync marker to the reviewed product after the complete source audit.
- Kept broad coverage and all 28 frozen expected values unchanged.
- Kept `bindings.json` and `bindings.py` byte-identical: every existing capture still resolves the actual site.
- Kept six modules, eleven instance configurations and 62 mutant configurations unchanged.
- Kept four mandatory source mutants and their controls unchanged.
- Added no product code, formal action, property, bound or test.

| Check | Before | After |
| --- | --- | --- |
| Full `bash tla/mcp-transfer/check.sh` | Exit 2, source drift only | Exit 0; `in sync with 9c96443252` |
| Model instances | 11 / 11 pass | 11 / 11 pass |
| TLC mutants | 62 / 62 caught | 62 / 62 caught |
| Source mutants | 4 / 4 caught; original/restored controls pass | 4 / 4 caught; controls pass |
| Source values/order/advisory binding | Pass | Pass; all 28 entries unchanged |
| Product integration/E2E, database reproduction, deployment | Not run | Not run |

The full checker uses checked TLC 1.7.4, one worker and one job at a time.
Baseline and final receipts are in `receipts/9c96443252-rebind/`. Raw logs
include witness counterexamples for each unchanged mutant. A passing bounded
model and source binding do not establish deployed runtime acceptance.

## Questions for the independent reviewer

- Does the queued current-authority refinement preserve the existing model's narrowing-only boundary?
- Does first-use OAuth registration finish before every transfer permit and enabled-user lock, as traced here?
- Do the guest/token and Entra writers introduce any missed transfer admission or publication path?
- Does the test-only graph cover every reachable support path without narrowing the source guard?

No model freeze or operator decision is parked. No product bug was found.
