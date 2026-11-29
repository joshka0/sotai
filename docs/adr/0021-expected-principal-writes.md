# ADR 0021: Expected principal at write admission

Status: chosen. Integration into both builds is authorized. Merge waits for the parent coordinator and independent acceptance.

Date: 2026-10-30

Topic: `effect-folio-expected-principal-writes`

## Context

A browser can prepare a write as user A, then send it after another tab changes
the session cookie to user B. Local retirement stops work after the client
detects the change. It cannot close the interval before detection. This is the
remaining race in Foldkit S3A2-133 and BRD-284.

Authorization answers whether the request's user may write. It does not answer
whether that user is the one who prepared the write. Both checks are required.
ADR 0020 also requires a known refusal to stay distinct from a lost response.

## Options

- Keep client-only retirement. This leaves the undetected cookie race open.
- Compare an expected user with the resolved request user before admission.
  This closes the cross-user race without changing session lifetime.
- Require an exact session generation. This also rejects a new session for the
  same user. It needs a new server session protocol and is outside this change.

## Choice

This branch uses the expected-user comparison. The client sends
`X-Sotai-Expected-Principal: user:<user-id>` on cookie-authenticated writes.
`anonymous` means that the browser has not admitted a user. The value is a
precondition, never a credential or a source of permissions.

HTTP methods other than GET, HEAD and OPTIONS check this precondition after
credential resolution and before the handler or any write. This includes page
and board creation, uploads, account changes and sign-out. The Better Auth
adapter checks cookie-bearing writes before it invokes Better Auth. Anonymous
sign-in, bootstrap and invitation credentials keep their existing authority.

The policy belongs to one helper. Missing or malformed declarations cannot
downgrade a request to a public visitor. A session-authenticated write requires
the declaration. An explicit personal token, MCP token or SCIM credential
already selects its principal without ambient cookies. Those credentials keep
their protocol; when a user declaration accompanies a resolved user credential,
it must match. An invalid bearer token never falls back to a cookie. Public
capability and published-site requests do not acquire a user from this header.

Both `/collab` and `/events` use the same policy before room loading, seeding,
message handlers, subscriptions or application frames. A browser WebSocket
cannot set a request header, so it sends the same value as the
`expectedPrincipal` query parameter. Each provider captures that value once.
Every reconnect uses it, even if the browser's cookie changes. A refusal opens
only enough of the WebSocket protocol to send close code `4409` with reason
`EXPECTED_PRINCIPAL_MISMATCH`; it admits no application connection.

Principal-bound Yjs providers disable direct BroadcastChannel delivery. Both
tabs send and receive edits through the server, which checks their authority.
An offline tab does not deliver edits directly to another tab.

A refused HTTP request returns status 409 and this typed body:

```json
{
  "error": "Your sign-in changed. This request was not applied. Reload to continue.",
  "code": "EXPECTED_PRINCIPAL_MISMATCH",
  "reason": "mismatch"
}
```

The reason is `missing`, `invalid` or `mismatch`. No response discloses either
user ID. A known refusal is not `WriteOutcomeUnknownError` and is never retried.
A lost write response remains unknown under ADR 0020, even if the server might
have refused it. No client can infer an outcome from a missing response.

The React document binds to its first admitted user. A detected user change or
precondition refusal closes its write admission synchronously. The private UI
unmounts and shows **Reload**. The document does not admit a replacement user.
This prevents old callbacks, room reconnects and manual retries from borrowing
the replacement user's identity. Reload starts a new document and reads auth
again. The request helper does not reload the page itself.

User identity is distinct from session identity. A request prepared as A can
pass after A signs out and signs in again as A, if the new session is valid.
Existing session revocation, enabled-user fences, scope checks and resource
authorization still apply. An administrator declares the administrator's own
user ID, not the ID of a user they manage. The current product has no user
impersonation mode.

## Ownership and Origin amendment (2026-10-30)

The operator chose on 2026-10-30 to include durable offline ownership in this
branch. This supersedes the earlier instruction to leave the stores unchanged
and resolves the scope of fleet item `80314+1`.

The planned storage change stamps each newly created LocalPage and DirtyDoc
with an immutable `ownerId`. The metadata database gains owned stores keyed by
both owner and page. The existing `pages` and `dirty` stores remain read-only;
the upgrade does not delete, rewrite or assign their rows to a user.

Yjs persistence uses a new namespace keyed by owner and page. Memory persistence
uses the same key. A live editor captures its owner before loading, and carries
it through ID assignment, copying, reconnect and cleanup. A queued create or
flush sends the stored owner's declaration. It cannot substitute the current
user after an await or reload.

Only the active owner's records may be loaded, sent, retried or discarded.
Other owners' records remain on the device. The offline panel flags their
presence without exposing titles, content, user IDs or actions. A returning
owner can resume their own stamped work.

Legacy records have no trusted owner. Keep them as unowned; never infer
ownership from a login, page permission or parent. Normal sync and editing
never open or delete the old `folio-y-<pageId>` databases. Where the browser
can list database names, list the presence of legacy editor data without
reading its contents. If storage cannot be checked, say so. Unowned data stays
available for a future explicit recovery decision; no automatic adoption or
legacy-data fallback is allowed.

Both socket endpoints first compare Origin with the configured public origin,
before resolving a session or checking the expected user. Missing, opaque,
malformed, repeated or different origins receive the same HTTP 403 without a
WebSocket upgrade. Host, Referer and forwarded headers cannot replace Origin.
Requests from the configured origin still need the existing identity,
principal and resource checks. This prevents a sibling origin from probing
user IDs through the difference between close 4409 and successful admission.

## Verification plan

`docs/expected-principal-failures.md` is the independent check contract. Sol
authors the gating tests. The implementer does not write them.

### Proof scope

Decided by coordinator 2026-10-30, pending operator review: no Bend for
`principalRefusal`. Its decision is plain equality of declared and session
principal per credential kind. Sol's property test over generated principals
and credential kinds checks that decision. TLA+ checks capture, cookie changes,
admission, retirement and reconnect order. This replaces the Bend classification
in failure case EP-42. No Bend proof is claimed.

The user-removal fence and page-write-order models retain all their properties,
bounds and mutants. Changes at their bound entry points require source review,
rebind and full verification with one TLC worker. Refusal happens before the
existing write begins; it cannot move a queue or user-row lock, skip a fence,
change a publication order, or turn a started write into a completed write.

## Consequences

Old browser code and hand-written cookie API clients cannot write without the
new declaration. This is an intentional protocol change. The client and server
must ship together, and old open tabs must reload. Bearer-only integrations and
anonymous capability users keep their existing credential protocols.

The browser stops at an identity change instead of replacing the principal in
the same document. Reload may require the user to review unsaved work. Stamped
offline work remains with its owner. Legacy unowned work remains retained and
cannot sync automatically. This does not promise storage availability or
recovery after a storage failure.

The expected principal protects intent across cookie changes. It does not
replace CSRF protection, permissions, session revocation, the removal fence or
idempotency. It does not promise exactly-once writes, cancel accepted writes,
or reject every stale operation from a prior session of the same user.

## Credential transaction admission amendment (2026-10-30)

The operator adds EP-43 to this branch on 2026-10-30. The observed failure
revokes a session after principal comparison but before page-create admission.
The existing actor reconstruction still permits allocation. The change needs
a common transaction boundary, not another route check.

Options:

- Recheck in each route. Reject this option because new routes can omit it.
- Recheck only at HTTP authentication. Reject this option because queue waits leave the same race.
- Carry the initiating credential in request context and check inside each write transaction. Choose this option.

Call `credentialHolds` through one common admission helper. Run its reads on
the write transaction's client before domain allocation. Use the original
credential and headers. A new session for the same user cannot replace them.
Nested work shares admission; successive transactions check again. Preserve
existing queue, user-row fence and publication order.

Admission defines the order against revocation. A transaction admitted first
may finish after revocation. A revocation observed before admission refuses
the transaction. The check does not cancel previously admitted work. This also
allows an admitted transaction to revoke its own credential without a bypass.

Use TLA+ for this ordering. The user-removal model's disabled-user state cannot
represent several session and token lifetimes. Add credential identity,
revocation, transaction admission and allocation to the independently authored
expected-principal model. Rebind both existing models after source review;
keep every existing property and mutant. No Bend claim is added.

Consequences:

- Every authenticated write surface must carry request context to the common transaction helper.
- Credential validation cannot allocate domain data or use another transaction's client.
- Accepted room updates retain their existing durability contract after a socket ends.
- The final gate must cover EP-66 through EP-78 and the original EP-43 counterexample.

Chosen by the operator on 2026-10-30. Implementation is committed on this branch.
Independent full acceptance remains in progress. This amendment supersedes the
earlier recommendation to defer EP-43 to a separate branch.

The source review adds EP-79 through EP-81. Read-only transactions use
PostgreSQL READ ONLY, including SELECT functions that can otherwise write.
Nested SQL writes defer publication until the outermost commit. Request-owned
live room edits stage their changes until common credential admission passes.

Socket preparation also uses common transaction admission (EP-82 and EP-83).
A pending-session watcher covers the gap between resolution and live
registration. Register it before credential recheck. Cancel activation if the
session ends while preparation waits. Keep that watcher until live registration
finishes. Activate the connection outside request credential context so that
previously accepted updates remain durable after sign-out.

EP-84 and EP-85 cover transaction completion. Publish only after PostgreSQL
confirms COMMIT. Expire both SQL and authorization contexts before client
release. Deferred request work starts a new transaction with a fresh credential
check; it cannot reuse a completed transaction's admission.

Decided by the operator 2026-10-30: recheck the OAuth grant in registration
(EP-86). The existing `mcpOAuthIdentity` transaction locks and rechecks the
original grant before CreateAgent, bind or request credential binding. A grant
revoked before that check creates nothing. This adds no bootstrap authority.

## Local sign-out amendment (2026-10-30)

The coordinator chose this behavior on 2026-10-30 after onboarding case I3
exposed a regression: the user clicked **Sign out** in this tab and saw
**Reload** instead of **Log in**. EP-87 records the failure and its checks.

A confirmed local sign-out is a known transition. Retire the old principal's
work and keep its write gate closed. Show **Log in** at once, with the retained
work warning still visible, including unsynced memory-only work. Do not
navigate automatically. Start a fresh document only when the user submits
the next sign-in. Old callbacks cannot capture the next user because that
user always gets a fresh document.

Keep **Reload** for identity changes this tab did not start, including another
tab, a cookie change and a server refusal. Do not turn a failed or lost
sign-out response into a confirmed transition. The sign-in credential
exchange does not reopen the old application's admission. Credentials stay
out of URLs and browser storage.

Rejected options: resetting the old document's principal would admit stale
callbacks; automatic navigation could discard retained memory-only work.
Do not port the S3A2 teardown barrier to this branch; Foldkit owns it. Sol
owns the independent transition tests and model update. This changes the
client lifetime order, so TLA+ covers it; no new Bend claim is made.


## React sign-out reload amendment (2026-11-09)

The operator chose on 2026-11-09 to keep the full reload after React sign-out.
This replaces the 2026-10-30 rule "Do not navigate automatically" for React.
It keeps the operator's 2026-11-07 choice and the behavior live before this ADR.

React first closes the old principal's write gate, then loads the start page
(`reloadSignedOut`), whether the sign-out response succeeds or fails. The
reload drops every in-memory session, editor and offline worker of that user.
Unsynced edits that exist only in memory are lost. Edits stored offline stay on
the device with their owner. The signed-out warning shows only until the reload.
**Reload** stays the response to identity changes this tab did not start.
Foldkit keeps its generation release barrier.

## Build lifetimes amendment (2026-11-08)

The operator chose to preserve Foldkit's session generation lifecycle on `main`.
React on the legacy React build keeps permanent document retirement and explicit Reload.
The HTTP declaration, socket declaration and server admission rules stay identical.

Foldkit's existing `ActiveSession` owns the user ID and generation stamp.
The principal protocol helpers read that authority; they own no separate session state.
Each request, provider and reconnect keeps the generation captured at its start.
A late refusal from generation A cannot retire replacement generation B.
Retirement withdraws the private UI, cancels work and waits for the existing release barrier.
Only after release can the authoritative session read admit a new generation in the same document.
The old generation never reopens. Sign-out retains the original owner on its explicit credential exchange.
Controlled retention recovery sends its stored owner's declaration, never the replacement cookie's user.

This supersedes the React document requirement only for the Foldkit build.
It does not port the React `PrincipalBoundary`, `App.tsx` or local sign-out state into Foldkit.
The new `FoldkitGenerations` instance checks release before re-entry, stale sends and late refusals.
The original seven instances and 34 mutants retain their original properties and bounds.
The generation model remains design evidence until an independent author reviews and binds it.

ADR 0025 R6 remains the SQL interface: nested helpers receive the explicit `Db` client.
`withTransaction` still refuses implicit nesting. The two EP-71 nested-call cases need an independent port.
Those cases remain unchanged in the repository. Their approved exclusion is recorded in the integration report.

The Foldkit merge omits React-only acceptance suites whose subjects were removed by the Foldkit port.
React retains those suites unchanged. An independent author owns the replacement Foldkit acceptance checks.
The integration report lists each omitted suite and the required behavior.

### Admission cache and Foldkit credential exchange (2026-11-08)

Ordinary SQL admission reads the authorization revision on its write client.
When that revision equals the committed cache, admission reuses that snapshot.
When it differs, admission loads the checked delta or the full state.
Admission does not publish an ordinary transaction snapshot.
Credential validity still uses the initiating request and the same write client.

Foldkit keeps the retired application principal closed after release.
Its current Guest projection supplies an anonymous credential-exchange transport
for sign-in and first-account creation. The existing root generation check
refuses a delayed exchange after that Guest projection becomes stale.
The exchange does not reopen application writes or create another session authority.
React keeps permanent document retirement and Reload.
