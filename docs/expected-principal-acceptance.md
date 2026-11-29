# Expected-principal acceptance

Status: independent local acceptance complete. PENDING OPERATOR REVIEW.
All 208 runtime cases and three formal gates pass. Thirteen browser cases remain NOT RUN.
No push, merge or deployment is authorized.

The frozen contract is `12257d89`, extended through EP-46 at `9dff8710`
and EP-86 at `7be7e55b`.
The independent author changes tests, test fixtures, model files and this receipt only.
Astra owns product code and the existing removal-fence and write-order rebinds.

## Evidence scope

The admission comparison uses a generated property test over 400 principal pairs
and session, explicit-credential and anonymous kinds. The explicit brief requires
no Bend. This supersedes the older ADR wording about the pure decision.

Real Postgres tests use the shipped Fastify handlers, credential lookup and
WebSocket adapters. A new authenticated probe route checks inherited guarding
without a route-specific comparison. Its writes go to the disposable database.
The two race users both have write access. Matching creation and permission
refusal controls prevent unrelated authorization failures from hiding the race.

Client checks drive real request helpers, auth queries, React boundaries, Yjs
providers and offline entry points. Fetch responses and browser socket events
are controlled fixtures. They establish client ordering, not real browser layout.
The peer test keeps Yjs and BroadcastChannel active. Only the server return frame
is controlled, so direct peer delivery remains observable.

Thirteen real-server Playwright cases are registered in
`e2e/expected-principal/*.browser.ts`. All remain NOT RUN until
a Docker slot. Listing the cases executes no server, database fixture or browser.
The browser gate uses the existing disposable stack and an owned production build.

## Contract mapping

| Item | Primary executable owner | Result scope |
|---|---|---|
| EP-01 | Server matching probe and page-permission controls | Real Postgres admission and existing authorization |
| EP-02 | Server replacement-cookie refusal and allowed-B control | No probe, resource, asset, audit, job or page-history rows |
| EP-03 | Server missing-declaration case | Typed missing refusal; no anonymous fallback |
| EP-04 | Server malformed/duplicate/oversized table; generated policy cases | Exact invalid category |
| EP-05 | Server anonymous declaration with B cookie | Typed mismatch before the probe |
| EP-06 | Server absent, revoked, expired, disabled and removed sessions | Existing 401; declaration grants no authority |
| EP-07 | Server new same-user session | New token can pass with the same user declaration |
| EP-08 | Server administrator edit | Actor declares the administrator; target declaration fails |
| EP-09 | Server PAT and real MCP OAuth create tool | Explicit credential wins over cookie; supplied declaration must match |
| EP-10 | Server invalid bearer with valid cookie | No cookie fallback |
| EP-11 | Server SCIM authority and share-room controls | Header grants no user identity or capability |
| EP-12 | Server and client GET/HEAD/OPTIONS tables | Existing read behavior remains |
| EP-13 | New probe route under the shared authenticated scope | Common hook guards a new route |
| EP-14 | Server doc/board creation; client retired offline create | No duplicate fallback after a known refusal |
| EP-15 | Client method/body table and Request-object case | Declaration, body, multipart boundary, caller headers and abort signal |
| EP-16 | Actual upload, board save, form and import routes; client producer tests | Guarded non-API producers and intact payloads |
| EP-17 | Server Better Auth sign-out/password/revoke cases; client auth transport | Replacement session survives; anonymous sign-in retains its authority |
| EP-18 | Client known-refusal retry case; browser held create | One attempt; no stamping B onto the old action |
| EP-19 | Client proxy and transport-loss cases | One write attempt; unknown stays distinct from known refusal |
| EP-20 | Client malformed and lost 409 bodies | No invented typed mismatch |
| EP-21 | Client lost successful response body and later auth refresh | Unknown outcome is not relabelled |
| EP-22 | Exact server body and client boundary | No user IDs; Reload and request-not-applied message |
| EP-23 | Actual duplicate HTTP and socket query/header cases | Ambiguity cannot select a valid first value |
| EP-24 | AuthProvider child layout-effect write | First admitted user exists before the child starts |
| EP-25 | Background auth query change; browser focus refresh | Old private subtree unmounts |
| EP-26 | Racing old auth response and repeated retirement | Admission closes synchronously and stays closed |
| EP-27 | Delayed callback and offline-create cases | No fetch or new local page after retirement |
| EP-28 | Old auth response after refusal | Private UI and bound user cannot reopen |
| EP-29 | Held offline reads, known refusal, manual retry and record checks | Existing work remains; further attempts stop |
| EP-30 | React boundary and browser Reload case | Private subtree is absent; a new document can bind B |
| EP-31 | Anonymous-to-first-user local and browser cases | Legitimate first sign-in remains possible |
| EP-32 | Boundary outside AuthProvider with a shared editor child | Public/share UI uses the same retirement gate |
| EP-33 | Real doc/board/table WebSocket mismatches | Close 4409; no room seed, frames or content snapshot |
| EP-34 | Real events mismatch | No notification registration or frames |
| EP-35 | Real socket missing/invalid/anonymous cases | Read-only/share room cannot bypass admission |
| EP-36 | Real principal-bound provider reconnect | Captured A remains in the URL; typed close stops reconnect |
| EP-37 | Notifications reconnect fixture | A remains captured; no B refresh or late event |
| EP-38 | Accepted real events socket and revocation | Actor stays A; captured session revocation closes it |
| EP-39 | Real share guest and resolved-cookie socket cases | Existing capability works; cookie mismatch cannot become anonymous |
| EP-40 | Provider destruction and notification abort races | No reconnect or late callback effect |
| EP-41 | Shared generated decision table and source review | One admission policy; adapters extract declarations |
| EP-42 | New TLA+ model, runtime properties and committed-source mutation checks | Intent capture, one credential resolution and actor equality |
| EP-43 | Queue/removal route races; unchanged existing verify gates | Existing fence, credential and publication contracts remain separate |
| EP-44 | New model invariant and early-start mutant | A refusal never becomes a started write |
| EP-45 | This receipt and verify-skill limits | No unrevoked same-user cookie-generation fence, exactly-once or deployment claim |
| EP-46 | Real Yjs provider peer test, browser two-tab case and model mutant | No direct edit or awareness delivery through BroadcastChannel |
| EP-47 | Ownership runtime doc/board reload cases; durable browser case | B cannot list, retry, edit, discard or send A's queued page |
| EP-48 | Actual Yjs memory persistence; durable editor browser case | A's update never loads through B's namespace |
| EP-49 | Metadata acknowledge/remap and Yjs cleanup cases | B cannot overwrite or delete A's record for the same page |
| EP-50 | Explicit HTTP/provider declaration case; headless regression and browser capture | A record cannot be restamped for B |
| EP-51 | Actual persisted copy and dirty-ID remap; existing held-read cases | A's source remains while the assigned ID keeps the same owner |
| EP-52 | Invalid/unowned runtime table; additive upgrade browser case | Legacy work remains retained without adoption |
| EP-53 | Names-only discovery and open/delete spies; actual legacy browser database | Discovery exposes counts without opening legacy editor data |
| EP-54 | Malformed-owner table and attempted owner-replacement patch | Invalid input never defaults to the login; a patch keeps the stamp |
| EP-55 | Generated complete owner/page tuple and Yjs-name checks | Delimiters cannot select another owner |
| EP-56 | Blocked/error/aborted open fixtures; actual blocked/aborted browser upgrades | Storage-unavailable notice; no successful-migration claim |
| EP-57 | Actual memory-store and Yjs persistence cases | Owner/page isolation also applies without IndexedDB; anonymous fails |
| EP-58 | Held metadata load and original held-Yjs-read cases | Retirement stops new work while original retained data remains |
| EP-59 | Actual ConnectivityIndicator/RetainedOfflineNotice test | Foreign/unowned-only work keeps the indicator without content or actions |
| EP-60 | A/B/A registry reload; actual durable browser recovery | Returning A sees A's work and does not adopt legacy records |
| EP-61 | Real Origin route table and sibling-browser case | Both declarations receive the same pre-lookup refusal |
| EP-62 | Missing/null/malformed/comma/repeated Origin table | Host, Referer and forwarded headers cannot supply Origin |
| EP-63 | Exact scheme, port and subdomain table | Same-site is insufficient |
| EP-64 | Matching feed, anonymous share and unauthorized controls | Origin alone grants no authority |
| EP-65 | Trusted-Origin doc/events mismatch cases | Typed 4409 precedes seed and registration |
| EP-66 | Credential queue barrier, real page-create race | Ended initiating session refuses before rows or sequence allocation |
| EP-67 | Long admitted transaction and successive transaction | Accepted work completes; next transaction rechecks |
| EP-68 | PAT queued validity table | Revoked, disabled, expired, narrowed and kernel-removed credentials refuse |
| EP-69 | Real MCP OAuth queued validity table | Token, grant, client, scope and audience remain bound |
| EP-70 | Same-user session replacement and registered browser queue case | Replacement cannot rescue the old credential |
| EP-71 | Nested authorization/plain and successive transaction cases | One active admission/client; later transaction checks again |
| EP-72 | Two-request interleaving with same/different users | Each request retains its original credential |
| EP-73 | Authorization, plain SQL transaction, raw SQL and internal control | Common admission precedes allocation; internal work keeps authority |
| EP-74 | Better Auth sign-out and MCP real handlers | Context also covers handlers outside protected REST |
| EP-75 | Deferred request and accepted socket persistence cases | New work rechecks; accepted room updates retain durability |
| EP-76 | Throwing recheck, rollback, sequence and no-publication assertions | No domain allocation or publication on refusal |
| EP-77 | Real self-revocation inside admitted transaction | Current transaction completes; subsequent work refuses |
| EP-78 | Removal race and unchanged existing model gates | Common admission precedes actor reconstruction; no allocation |
| EP-79 | Five read-only PAT query/transaction probes plus SELECT-function regression | PostgreSQL READ ONLY permits reads and prevents side-effect writes |
| EP-80 | Board/table outer rollback, pending generation and commit notices | Live state and publication follow the outer COMMIT |
| EP-81 | Actual REST/MCP live board/table edits with revoked credentials | No Yjs or committed-body change; valid controls succeed |
| EP-82 | Collab/events paused after resolution, during check and after preparation | No refused seed or canceled activation |
| EP-83 | Watcher overlap and accepted-update persistence | No registration gap; accepted updates flush after revocation |
| EP-84 | Swallowed SQL error in route and structured rooms | ROLLBACK response cannot report success or publish |
| EP-85 | Deferred scope after commit/rollback, valid/revoked controls | Released client is absent; new transaction rechecks |
| EP-86 | First-use OAuth queue barrier with access/consent/client revocation and replacement grant | No agent ID, authorization log or domain write before fresh original-grant check |

No contract item is silently excluded. EP-47–65 supersede the earlier durable-ownership exclusion.
Actual browser durability and recovery remain NOT RUN. Client memory checks cannot establish those claims.

## Model and source binding

`tla/expected-principal-writes/check.sh` checks seven bounded instances and 34 mutants
with one worker. The model separates capture, cookie change, credential resolution,
admission, retirement, reconnect and Reload. It preserves accepted socket identity.
The HTTP bound has two users plus anonymous, one operation, two cookie changes and
one Reload. The socket bound has collab/events, one cookie change and one reconnect.
The ownership instance checks one pending record, two owners, original/assigned IDs and one cookie change.
The Origin instance checks both trust values and both principal comparison results.
The credential instances cover two requests or two transactions, four distinct credentials and one validity loss.
Socket preparation separates pending watcher, recheck, seed, activation and revocation.
Rejected COMMIT and expired-context mutants guard publication and fresh admission.
The model asserts safety; it makes no fairness or eventual storage-durability claim.

The source adapter reads header, query, typed close and BroadcastChannel values
from actual TypeScript syntax. The hash guard checks every covered file against
the reviewed sync commit. An isolated copied-source mutation must make it exit 2.
The final source-bound gate passes at `3d85ebc1`, with 64 covered files. Earlier model-only passes remain design evidence.

## Historical run history

The immutable old-product run at `12257d89` exposes four expected failures:
replacement cookie returns 200; missing declaration returns 200; doc and board
creation return 201. Each should return 409. This is a product baseline RED,
not a permission failure. The disposable Postgres container is removed afterward.

The first client lifetime run exposes EP-14/27. A retired offline callback resolves
with a new local page instead of refusing. Astra reports a product correction.
The final committed candidate passes this unchanged case; the EP-14/27 finding is closed.

Earlier fixture faults used stale table names, dropped typed error fields,
duplicated the asset-route registration, and used an incorrect attachment import.
These are harness faults. They do not count as product REDs.

The two EP-16 producer timeouts are harness faults. The attachment case awaits
`import('../editor/attachments')` before it calls `uploadAsset`. Its editor rendering
cycle does not settle in the fresh-module fixture. A narrow rendering/insertion
fixture boundary keeps the real uploader and transport. FormEmbed needs a separate
static-import test file; its real parser, renderer and transport remain in place.
Every payload, retirement and no-replay assertion is unchanged. Both isolated cases pass.

The latest contract adds EP-47–65 at `f036dca3`. These cases require a later product
checkpoint. Results pinned to `9d1fbf03` cover EP-01–46 only.

Read `expected-principal-acceptance-results.md` for later transaction/socket checkpoints, final counts and cleanup.
Artifacts stay in `artifacts/expected-principal-tests/`.

## Independent checkpoints before the EP-43 correction

| Source | Check | Result | Exit |
|---|---|---|---|
| `9d1fbf03` | HTTP routes, actual sockets, queue races | 58 pass; one EP-43 product RED | 1 |
| `9d1fbf03` | Generated policy, transport, UI, providers, offline and producers | 50 pass | 0 for each bounded run |
| `d27cb73e` | Actual Origin routes | 15 pass | 0 |
| `d27cb73e` | Ownership, retained notice and pending-retention cases | 22 pass | 0 for each bounded run |
| Working tree after those tests | Full `npm run typecheck` | Pass | 0 |
| Owned browser/formal scripts | Extra `tsrs` project | Pass | 0 |
| Owned browser registry | Playwright `--list` | 12 registered; all NOT RUN | 0 |
| Extended TLA design | Four instances; 18 named mutants | All pass/caught; source binding pending | 2 |

The old Origin checkpoint at `9d1fbf03` fails the sibling-origin case as required.
It returns typed close 4409 instead of HTTP 403 before identity lookup.
The namespace mutant initially used a constant false predicate that TLC rejected with exit 151.
The corrected model holds generated names in state. The same separation property now fails with exit 12.
No property or mutant was removed.

At the historical `9d1fbf03` checkpoint, queued revocation is a product RED. Both page tables gain a row.
The removal race passes with the established 404 and no page allocation.
The source review explains the exact scheduler and production boundary.
The authorized common queued-credential correction lands in `343ad711`, followed by socket `08351ee9`, completion `c48b9dd5` and OAuth registration `3d85ebc1`.
The final source binding and unchanged existing-gate checks use `3d85ebc1`. The detailed receipt records each independent result.
