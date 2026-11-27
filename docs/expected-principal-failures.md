# Expected-principal failure contract

Status: contract for independent checks. Chosen by fleet-watch for operator
review; merge, push and deployment remain unauthorized.

Decision: [ADR 0021](adr/0021-expected-principal-writes.md).
Base: `f655d92d2674b869c25629911e6e6860e012e20b`.

Sol owns the gating tests. Establish each failure against the old behavior or
an explicit mutant before accepting the implementation. Use real admission
boundaries and observable writes. A mocked comparison alone is insufficient.
Do not weaken existing authorization, removal-fence or write-order checks.

## Admission and authority

| ID | Failure to expose | Required result |
| --- | --- | --- |
| EP-01 | Cookie user A sends `user:A`. | The precondition passes. Existing permission and validation checks still decide the write. |
| EP-02 | A prepares a write; the request carries B's cookie and `user:A`. | Status 409, typed mismatch, no handler write, allocation, audit event, job or publication. Test users who both have write access so an unrelated permission failure cannot hide this race. |
| EP-03 | A session-authenticated write omits the header. | Typed `missing` refusal before a write. No anonymous fallback. |
| EP-04 | Empty, duplicate, comma-joined, oversized or malformed declaration. | Typed `invalid` refusal. No first-value wins, trimming into a valid identity or silent coercion. |
| EP-05 | The declaration is `anonymous`, but the cookie belongs to B. | Typed mismatch before a session-authenticated write. |
| EP-06 | A declares A but the session is absent, expired, revoked, disabled or removed. | No write. Preserve authentication and removal refusal where no identity resolves; never recover authority from the declaration. |
| EP-07 | A signs out, then signs in again as A with a different session. | Matching user identity can pass. Do not require the old session token. Existing credential checks still apply to an already accepted connection or transaction. |
| EP-08 | An administrator updates B. | Declare the administrator. Declaring B fails. Do not confuse the actor with the resource owner. There is no current impersonation mode; any future mode needs an explicit actor contract. |
| EP-09 | PAT or MCP credential for A is sent with B's cookie. | The explicit credential remains authoritative. No cookie fallback. A supplied declaration for B fails; an absent declaration keeps the bearer protocol. |
| EP-10 | Invalid bearer credential plus a valid cookie. | Authentication fails. The precondition must not introduce cookie fallback. |
| EP-11 | SCIM or an anonymous capability request carries a browser cookie. | Its existing explicit authority remains unchanged. The marker cannot confer user authority. Public requests that deliberately ignore cookies keep doing so. |
| EP-12 | GET, HEAD or OPTIONS has no declaration. | Existing read/preflight behavior remains. The change must not turn reads into write retries or change authentication policy. |
| EP-13 | New protected route is added under the shared authenticated scope. | The common guard applies without a route-specific precondition call. Review routes registered outside that scope too. |

## HTTP paths and response handling

| ID | Failure to expose | Required result |
| --- | --- | --- |
| EP-14 | Page or board creation races a cookie replacement. | No new resource, path allocation, initial room state or offline fallback duplicate. A matching request still creates once. |
| EP-15 | POST, PUT, PATCH or DELETE uses JSON, FormData or raw bytes. | The same captured declaration reaches every authenticated write. Multipart boundaries, content type, abort signal and request body remain intact. |
| EP-16 | Attachment upload, board save, form submission or markdown import bypasses `api.request`. | The common browser transport still declares and checks the principal. Audit every production direct-fetch write. |
| EP-17 | Better Auth sign-out, password change or session revocation races B's cookie. | Refuse before Better Auth acts. Do not sign B out or mutate B. Anonymous sign-in, sign-up/bootstrap and OAuth flows still use their existing credentials. |
| EP-18 | User retries a known mismatch through a UI action, auth client or library retry. | No automatic replay. The closed document cannot stamp the new user onto the old action. |
| EP-19 | Proxy 502/503/504 or transport loss follows a write. | ADR 0020 remains: one write attempt. Transport loss is `WriteOutcomeUnknownError`; a known 409 is a typed known refusal. |
| EP-20 | A 409 body is lost or malformed. | Do not claim a recognized principal mismatch without its typed code. Do not infer that an unobserved write succeeded or failed. |
| EP-21 | A successful write response body is lost. | Preserve unknown-outcome handling. A later auth refresh cannot relabel that accepted write as a known refusal. |
| EP-22 | The server rejects the precondition. | Exact status/code/reason contract; no user IDs or credentials in the error. UI shows that the request was not applied and offers Reload. |
| EP-23 | A duplicate header or both socket query/header declarations disagree. | Refuse ambiguity. Do not choose whichever value matches the session. |

## Client lifetime and retained work

| ID | Failure to expose | Required result |
| --- | --- | --- |
| EP-24 | A child effect starts a write before the auth provider's passive effect runs. | The admitted principal is available before the child mounts. An unresolved auth state cannot authorize a write. |
| EP-25 | Background auth refresh or focus changes A to B without a write refusal. | Close the old document's admission and unmount its private UI. Do not render B with A's callbacks or caches. |
| EP-26 | A write refusal arrives while auth refresh, logout or another refusal is pending. | Retirement is idempotent and synchronous at the transport boundary. Later work cannot reopen the gate. |
| EP-27 | A delayed callback starts a write after retirement. | Refuse locally before fetch. It cannot capture B, replay itself or create a new offline record as though the request merely lost its response. |
| EP-28 | An old auth response arrives after identity change. | It cannot reopen the document, restore private UI or replace the bound principal. |
| EP-29 | Offline create, discard, manual retry or sync spans an await and then observes a new cookie. | It uses its original principal and the server refuses a different session user. Retirement stops further attempts. No record is relabelled for B. Existing durable work is not erased by the refusal. |
| EP-30 | The identity-change screen is shown. | The old private subtree is absent. Reload creates a fresh document and reads the current auth state. The transport itself does not reload or replay. |
| EP-31 | Auth starts anonymous and completes a legitimate first sign-in. | The document may bind its first user once. It must not confuse the first sign-in with replacement of a previously admitted user. |
| EP-32 | Identity mismatch occurs in a public/share editor outside the private app shell. | The same client gate closes and reports the failure. No silent infinite reconnect loop or write through a new cookie. |

## WebSocket admission and reconnect

| ID | Failure to expose | Required result |
| --- | --- | --- |
| EP-33 | `/collab` declares A while the upgrade cookie belongs to B. | Close 4409 with the typed reason. No document seed, application frame, update, awareness publication or live-session registration. |
| EP-34 | `/events` declares A while the upgrade cookie belongs to B. | Same typed close. No user registration, notification delivery, ping timer or access watcher. |
| EP-35 | A socket declaration is missing or invalid for a valid session. | Same refusal policy as HTTP. A read-only room does not bypass admission because its protocol can send awareness or later writes. |
| EP-36 | Text, board, table or headless offline provider reconnects after cookie changes to B. | Reuse captured A. Stop reconnect on the typed close and retire the client document. No rebinding provider parameters to B. |
| EP-37 | Notifications reconnect after cookie replacement. | Reuse A and stop after refusal. Do not receive B's notifications in A's UI. |
| EP-38 | Cookie changes after a socket has already been accepted for A. | The connection remains identified as A. Existing session and access revocation still close it. A cookie change cannot retarget an accepted connection to B. |
| EP-39 | A guest or share-link visitor opens a room. | Existing anonymous/share authorization still applies. The principal parameter grants no additional access. A real resolved session cannot be silently treated as anonymous to bypass mismatch. |
| EP-40 | A refusal races provider destruction or a scheduled reconnect. | No reconnect, orphan listener, timer or late application callback after retirement. Preserve normal network reconnects when the principal still matches. |

## Formal binding and scope limits

| ID | Failure to expose | Required result |
| --- | --- | --- |
| EP-41 | Per-request policy is copied into route or socket implementations. | One shared decision; adapters only extract declarations and present the same refusal. Independently cover its complete decision table. |
| EP-42 | Cookie changes between intent capture, resolution and acceptance. | The accepted actor equals the captured principal. Resolve request credentials once; never reread a mutable client identity to authorize an old operation. The ordering requires TLA+, and the pure decision belongs in Bend. |
| EP-43 | The precondition passes but the user is removed or a page write waits in its queue. | Existing user-row fence, credential recheck, queue order and publication guarantees remain. Rebind and run both existing model gates with one worker. |
| EP-44 | A rejected request is counted as a begun write in an existing liveness model. | Keep admission outside the started-write protocol. Preserve every existing property, bound and mutant. |
| EP-45 | A test or report claims same-user session fencing, exactly-once execution, durable recovery, or a live deployment from these checks. | Reject the claim. These remain separate contracts and evidence. No Docker gate runs in the implementer's busy-Mac slot. |
| EP-46 | Two tabs open the same room and one edits. Direct Yjs BroadcastChannel delivery could bypass principal and permission checks. | Principal-bound providers disable BroadcastChannel. The second tab receives the edit through the server. With the server disconnected, a local broadcast must not deliver the edit or awareness. Reconnect still uses each tab's captured principal. |

## Offline ownership and upgrade Origin review (2026-10-30)

The operator included durable offline ownership in this branch on 2026-10-30.
This supersedes the earlier exclusion of fleet item `80314+1`.
Legacy records remain unowned. No caller may infer an owner from the current
cookie, current browser user, page access or a parent record.

| ID | Failure to expose | Required result |
| --- | --- | --- |
| EP-47 | A creates a local document or board, then the document reloads as B. | The LocalPage keeps A's immutable `ownerId`. B cannot send, open, retry, edit or discard it. The offline panel flags retained work from another account without showing its title or content. |
| EP-48 | A edits a server page offline, then B opens the same page. | The DirtyDoc keeps A's `ownerId`. B opens only B's Yjs database. A's update never enters B's Y.Doc or socket. |
| EP-49 | A and B both have offline updates for one server page. | Metadata keys include owner and page. B's mark, acknowledgement, cleanup, copy or discard cannot overwrite or remove A's record or Yjs database. |
| EP-50 | A's queued create or headless flush resumes after a cookie change to B. | The HTTP header or socket parameter comes from the record's owner stamp. It never substitutes the current user. A different active document refuses locally; an undetected cookie change reaches the existing server refusal. |
| EP-51 | A's local page receives a server ID while edits or a retirement are pending. | Copy, remap, dirty bookkeeping, provider reconnect and cleanup retain A's owner. No other account's database is read or removed. The old recovery copy remains until acknowledgement. |
| EP-52 | Records exist in the original `pages` or `dirty` stores without ownership. | Keep them unchanged as unowned. Never send, load, retry, adopt or delete them automatically. Show an unowned-work notice. A current login cannot claim them. |
| EP-53 | A legacy `sotai-y-<pageId>` database exists, with or without a metadata record. | Keep it unopened and undeleted by normal editing/sync. Flag legacy editor data through database-name discovery when supported; no page text or update is read for discovery. |
| EP-54 | An ownership field is missing, empty or malformed, or a patch attempts to replace it. | The record cannot become eligible by defaulting to the current user. Invalid records remain unowned; record updates cannot change ownership. |
| EP-55 | Two owners or page IDs contain delimiter characters. | The metadata key and Yjs name encode both complete strings without collisions. No raw concatenation can select another owner's data. |
| EP-56 | The metadata schema upgrade is blocked, fails or is interrupted. | Preserve every original store and row. Never fall back to reading legacy Yjs updates into a current room. Report that retained storage could not be checked; do not claim successful migration. |
| EP-57 | IndexedDB is unavailable and persistence uses memory. | The memory keys include owner and page too. No anonymous owner is invented; retained work remains isolated while the document exists. |
| EP-58 | Retirement occurs while metadata or Yjs loading is pending. | New operations stop. Already-admitted retention uses its captured owner. Late cleanup cannot target another owner or clear unowned data. |
| EP-59 | Only foreign or unowned records remain on the device. | The offline indicator remains available and shows the appropriate notice. It exposes no Retry, Discard or navigation action for those records. Background sync sends nothing for them. |
| EP-60 | A returns after B used the browser. | A can load and sync A's stamped work. B's records stay retained. Returning as A does not automatically adopt legacy unowned work. |
| EP-61 | A sibling origin opens `/events` or `/collab` with a matching or mismatching expected user. | Reject both with the same HTTP 403 before session lookup, principal comparison or WebSocket upgrade. The caller cannot distinguish the user's identity from close 4409 versus an open socket. |
| EP-62 | Origin is absent, `null`, malformed, repeated or comma-joined. | Reject before identity resolution. Do not use Host, Referer or forwarded headers as a replacement Origin. |
| EP-63 | Origin has the right host but a different scheme, port or subdomain. | Require the exact configured public origin. Same-site cookies do not make another origin trusted. |
| EP-64 | A valid browser on the configured public origin opens a room or feed. | Keep the existing session, expected-principal and resource checks. Anonymous/share rooms on that origin retain their existing authority. Origin alone grants no access. |
| EP-65 | A principal mismatch is sent from the configured public origin. | Preserve typed close 4409 before room seeding or subscription. The Origin check closes the cross-origin oracle without weakening the intended same-origin refusal. |

The new owned metadata stores are additive; the old stores stay read-only.
The record stamp and Yjs namespace are data-format changes, not a compatibility
fallback. Unowned work awaits a separate explicit recovery decision.

## Credential admission review (2026-10-30)

The operator adds EP-43 to this branch on 2026-10-30. A successful principal
comparison does not reserve a credential. Each write transaction checks its
captured initiating credential before its first domain write or allocation.
That check is the admission point. A transaction admitted before revocation
may finish; every later transaction checks again. This does not promise to
cancel work already accepted.

| Case | Failure | Required result |
| --- | --- | --- |
| EP-66 | A session is revoked after principal comparison, before a queued transaction starts. | `credentialHolds` refuses inside that write transaction, before any domain row or ID allocation. Return the existing authentication refusal; no page, content, retry or audit row commits. |
| EP-67 | Revocation occurs during a long transaction, after credential admission and before commit. | The admitted transaction may commit or roll back normally. A second transaction under that request must recheck and refuse the revoked credential. No transaction reuses another transaction's admission. |
| EP-68 | A PAT is revoked, disabled, expired or loses write scope while its operation waits. | Admission checks the same PAT and owner, its raw credential validity and kernel authority. No cookie or replacement token supplies authority. |
| EP-69 | An MCP OAuth token expires, its grant or client is revoked, or its write scope is removed while queued. | Admission checks the same access token, owner, connection, audience and write scope. Refuse before allocation. Reconnecting does not adopt another credential. |
| EP-70 | A logs out and signs in again as A while an old request waits. | The principal can match, but the old session credential fails. A new request with the new session can pass. Same-user replacement never rescues the queued old request. |
| EP-71 | A request performs nested or successive write transactions. | Nested work shares its active transaction and admission. Each successive transaction checks again. Check SQL uses the write transaction's client, including an unqueued personal-data write. |
| EP-72 | Two requests interleave with different credentials, including two sessions for one user. | Request context keeps each captured identity and headers separate. Neither a mutable user lookup nor another request supplies a credential. |
| EP-73 | A write uses the authorization queue, `withTransaction`, or a standalone SQL write. | All enter the same credential-admission helper. No per-route list, opt-out or SQL write bypass replaces the common boundary. Internal work without an initiating request keeps its existing authority. |
| EP-74 | An authenticated public handler, Better Auth operation or MCP call writes outside the protected REST scope. | The same request context and transaction admission apply. Anonymous sign-in retains its existing rules. Authentication bookkeeping must not run as an unrelated caller. |
| EP-75 | A request ends but leaves deferred work, a socket persistence flush or an assistant run. | Do not retain a released transaction client or silently change the initiating credential. New request-owned transactions recheck; persistence of previously accepted room updates keeps its existing durability rules. |
| EP-76 | Credential recheck fails or throws before allocation, or the transaction rolls back later. | Roll back without domain allocation or publication. Do not retry a non-GET automatically or turn a refusal into outcome-unknown. |
| EP-77 | A valid request revokes its own initiating credential. | Its already-admitted transaction may commit the revocation. A later transaction cannot reuse that credential. Do not add a route-specific bypass. |
| EP-78 | Removal or queue contention races the added credential check. | Keep queue-before-user-lock ordering, target-user isolation, rollback, publication and existing user-removal properties. Keep all existing models, bounds and mutants. |
| EP-79 | A read-only PAT uses a read transaction or a read query beginning with WITH. | Keep read access. PostgreSQL READ ONLY prevents writes, including a SELECT function with side effects. No read classification can bypass write admission. |
| EP-80 | A page or structured-room write joins an outer SQL transaction that later rolls back. | Publish snapshots, notices and consumed room generations only after the outermost commit. A nested function returning does not confirm a commit. |
| EP-81 | A REST or MCP table/board edit reaches a live room after its credential is revoked. | Stage the request-owned edit behind common transaction admission. Refusal changes neither the room nor persisted data. Accepted socket updates keep their separate durability contract. |
| EP-82 | A socket session is revoked after resolution, while a room seed or feed admission waits. | Register a pending-session watcher before transaction recheck. Common credential admission precedes application activation. A revocation before registration fails the check; a later revocation cancels pending activation. No seeding starts after a refused admission. |
| EP-83 | Revocation falls between socket preparation and live registration, or a revoked socket has accepted updates awaiting persistence. | Pending and live registration overlap without an await. Do not miss the close event. Activate the connection outside request credential context: previously accepted updates must still reach durable storage after the session ends. |
| EP-84 | A transaction callback catches a SQL error; PostgreSQL answers ROLLBACK to COMMIT. | Treat that answer as failure. Publish no room snapshot, notice or consumed generation. Release the client; do not return a successful write. |
| EP-85 | Deferred request work inherits an authorization transaction context after its commit or rollback. | Expire that context before releasing the client. A later write starts a new transaction and checks the original credential again. Never use the released client or the completed transaction's admission. |
| EP-86 | First-use MCP OAuth resolution reads a valid grant, then waits for agent registration while that grant is revoked. | In the existing registration transaction, lock and recheck the original grant and access token before CreateAgent, bind or request credential binding. Revocation before that check creates no agent row or use record. Keep the existing bootstrap authority; do not substitute another grant, connection, user or token. |

The credential model must distinguish resolution, queueing, transaction
admission, allocation, commit, rollback and revocation. It must track credential
identity separately from principal identity. It must test both orders around
admission, same-user replacement, nested and successive transactions, and a
mutant that moves the check before the queue. The existing removal model
tracks one user-row fence; its disabled-user state cannot stand for several
credentials with separate lifetimes. Keep that model's properties and add
credential-order coverage to the independent expected-principal model.

## Local sign-out transition (2026-10-30)

The coordinator chose the narrow React change on 2026-10-30. Foldkit owns the
S3A2 teardown barrier; this branch does not port that barrier or reset a retired
document's write gate.

| Case | Failure | Required result |
| --- | --- | --- |
| EP-87 | This tab confirms Sign out, but the identity-change boundary asks the user to Reload. | Retire the old principal and its work and keep its write gate closed. On React, then load the start page (ADR 0021, 2026-11-09 amendment); unsynced memory-only work is lost. On Foldkit, show **Log in** at once with the retention warning visible. Old callbacks cannot capture the next user. |

Cover sign-out from the private shell and the invite screen. A focus refresh
or an old auth response cannot restore the private subtree while sign-out
settles. Only a confirmed local sign-out uses this transition. Another tab's
sign-out, a cookie change, or a server precondition refusal still shows
**Reload**. A failed or lost sign-out response cannot claim successful logout,
replay the request, reopen admission or hide the existing refusal.

The next sign-in is an explicit credential exchange. It cannot reopen the old
application's write gate, hide the retained-work warning before navigation,
or transfer credentials through a URL or browser storage. Preserve current
email, Microsoft and demo sign-in behavior. A successful sign-in always starts
a fresh document before mounting authenticated application code.

For each result, retain the exact source commit, command, exit code and artifact.
Typecheck and build are required for each implementation commit. Browser and
database evidence belong to the independent gate, not to source inspection.
