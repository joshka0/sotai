# ADR 0036: Share a node by email or username

Status: accepted design, 2026-11-09. Topic: [[effect-folio-sharing]].

The D5/D6 verified-email amendment received GO on 2026-11-10 with independent
cases A53 to A81. Its implementation awaits full acceptance on lfs orb and
the separate A71 formal obligations. Base-feature receipts do not establish
that fix.

The operator approved the feature and the bounded token policy below.
The parent accepted the kernel amendment at `64023845` and issued GO after
independent failing tests existed. Runtime implementation and
cross-family proofs are complete. The native differential gate passes on
both builds with the independent Bend 2.0.39 harness port.

## Context

The grants route accepts an authenticated request, but it takes an internal
user id. A token cannot list users. MCP has no tool that grants a role to a
person identified by email or username.

Source inspection at React base `1671bcc0` found a conflict in the brief:

- `server/authorization/routes.ts` sends grants through `store.apply`.
- `server/authz/delegation.ts:grantDecision` requires a resource manager.
  An instance administrator can also recover access on a space.
- `server/authz/commands.ts:tokenDecision` rejects every `Grant` and `Revoke`.
  The earlier rule 33 in `authz/INTENT.md` forbids token grants and revokes.
  The 2026-11-09 amendment supersedes that part of the rule.
- The `Share` action permits editors to create share links on folders and
  pages. That action does not permit a named-person grant.

Thus, a wrapper around the existing route cannot deliver the requested MCP
feature. Treating a token as its owner would bypass the token policy and
lose the token actor in the authorization log.

## Options

1. Amend the kernel to permit bounded token grants and revokes. Keep the
   owner's existing grant authority and the token's current Share authority.
2. Keep the kernel unchanged. The REST route works for managers with cookie
   sessions, but every MCP grant and revoke fails.
3. Change the meaning of Share so editors can grant roles. This expands the
   authority of human editors as well as tokens.

## Choice

Operator chose option 1 on 2026-11-09. A token may grant or revoke only when
it has Share on the target and its owner could make the identical grant or
revoke through the existing manager `grantDecision`. Direct human grants
stay manager-only. The accepted event records the Token actor.

The operator's second review adds two limits. A token can Grant only to
User or Group subjects, including Group 0 (`everyone`). It cannot Grant
to Agent or Anonymous. Token Revoke may remove an Agent grant, including
an existing foreign-agent grant under rule 81. This cleanup grants no new
access and keeps the owner's identical-revoke check. An absent foreign
Agent grant remains refused. Every accepted token Grant and Revoke appears
in its space audit as `<owner> via token <name>`.

### Input and output contract

`POST /api/nodes/share` and MCP `share_node` take the same JSON object:

```json
{
  "node": { "id": "page-id" },
  "people": [{ "email": "alex@example.com" }, { "username": "sam" }],
  "role": "viewer"
}
```

`node` is exactly one of `{ "id": string }` and
`{ "space": string, "path": string }`. An id names a folder or page.
A path names the exact stored path of a folder or page within the named
space. A path never names a title, URL, prefix or search expression. A
folder's index page is a separate node. Empty paths, absolute paths,
backslashes, empty path segments, `.` and `..` segments are invalid.

`people` has 1 to 100 entries. Each entry has exactly one `email` or
`username`. Email matching is case-insensitive and exact. Username matching
is case-sensitive and exact against the stored username. Neither selector
accepts a display name, pattern, user id or list request. Whitespace is not
silently removed. The whole input is validated before any write.
Email syntax uses Zod `z.email()`. A leading-dot address or any other
malformed email rejects the whole REST request with 400 before any write,
as A07 and A08 require. It does not produce a per-person result. MCP also
rejects that input through its schema validation.

`role` is `viewer`, `commenter`, `editor`, `manager` or `none`. One role
applies to every entry. `none` removes the person's direct grant on that
node. Inherited roles and group grants remain effective.

The response names the resolved node and contains one result per input
entry, in input order:

```json
{
  "nodeId": "page-id",
  "role": "viewer",
  "results": [
    { "person": { "email": "alex@example.com" }, "status": "granted" },
    { "person": { "username": "sam" }, "status": "error", "error": "no such user" }
  ]
}
```

Successful revocation has status `revoked`. A result echoes only the
submitted selector. It returns no internal user id, email, display name,
alternative username, match count or suggestion. Missing, removed and system
accounts return exactly `no such user`. Disabled human accounts keep their
identity, as in the existing grants route; a grant does not enable them.
A database user without the kernel's KnownUser fact is also `no such user`.
After resolving a person, any kernel Invalid or NotFound result maps to
exactly `no such user`, including removed and not-yet-admitted identities.
The result never exposes those internal states.

### Authority and writes

The server authenticates the request and checks target authority before it
looks up any person. An unreadable or missing target gives the same not-found
answer. `.agent/**` requires the existing additional space-admin check.
Readable targets without grant authority give forbidden. Neither failure
returns person results or resolves people.

Required implementation: add a token-aware write guard to the id-based
Grant and Revoke write routes and `share_node` only. It refuses every token
on `.agent/**`, even when the owner is a space admin. A cookie page manager
who is not a space admin also fails the write guard. Keep the store's
command guard too. Do not change `hiddenAgentNode` or its read-route calls
at `routes.ts:81,94,98`. Token `.agent` read behavior stays unchanged.

A cookie caller must pass the existing named-grant decision. A token must
have write scope, pass its current Share check on the target, and have an
active owner who passes the same named-grant decision for that command.
The token remains capped at editor for content. Granting manager does not
make the token a manager. A token cannot use admin read or instance-admin
recovery to extend its Share authority. All target and owner checks use
current state inside the authorization transaction.

The existing Share check includes a token's own grants. Such a grant can
provide Share outside its ceiling when its owner still manages the target.
No separate ceiling-root test narrows that existing rule. An out-of-scope
token without an effective own grant cannot share.

The kernel amendment applies to the existing grants route too.
No route impersonates the owner. Accepted writes use the existing `Grant`
and `Revoke` commands and retain the actual Person or Token actor. The
authorization log and audit projections keep the existing command shape.
The space audit projection additionally selects every accepted Token Grant
and Revoke in that space, even when its owner is not an instance admin.
Keep the actor as Token. Resolve the owner from the token binding and
render `<owner> via token <name>`, where owner is the display name. Retain the non-secret credential name
in authorization binding metadata at the common accepted-kernel-command
writer (`store.apply`), in the same transaction as the event. Every
accepted Token Grant and Revoke keeps its label, whether the entry point
is the id grants route or `share_node`. Do not capture the label only at
`share_node` admission. Ordinary token revocation does not remove it. Never retain
the bearer secret. User-removal erasure still applies to names; a removed
owner uses the existing Former member identity. The model selects and
routes events; the native audit adapter supplies names. Existing audit
reader restrictions stay unchanged. Rejected commands create no accepted
event. The formal review must check the expanded space audit projection.

One authorization transaction covers target resolution, authority checks,
exact person lookup and all commands. Each entry is decided against the
state after the previous entry. Before each lookup, recheck target sharing
authority against that state. If an earlier entry removes the caller's
authority, later entries return `forbidden` without person lookup or a
command. Keep earlier accepted changes. An unknown person is an entry
error and changes no state; later authorized entries still proceed.
For a resolved person, kernel Invalid or NotFound maps to `no such user`;
other domain refusals map to `forbidden`. Repeated entries follow the same
sequential commands. Repeated calls have the existing route's state and audit behavior.
A database or commit failure rolls back the transaction and returns a
request failure, never a successful result for an uncommitted grant.

MCP uses a structured output schema and write annotations. The write-tool
registry includes `share_node`. Public and in-process assistant tool sets
do not gain access-management tools. REST retains its current credential
types and expected-principal admission. `/api/users` remains cookie-only
and instance-admin-only.

### Implementation and verification boundaries

The schemas and types live in `shared/sharing.ts`, imported directly by
the route, service and MCP. The parent approved this module boundary on
2026-11-09 because the existing central `shared/contracts.ts` exceeds the
repository file-size limit. That file stays unchanged, with no re-export.
Both builds use the same server, shared schemas and MCP changes. Feature A
changes the existing audit label but adds no sharing UI, SQL migration,
dependency, invitation or pending grant.

New decision logic belongs in a gated `*.pure.ts` unit. The I/O shell owns
SQL, identity resolution and transaction admission. The existing frozen
authorization kernel remains unchanged until its amendment is approved,
reviewed across model families, proven, and independently bound to the
native evaluator. The parent arranges this work. The implementer does not
write the acceptance tests or change the differential oracle.

The existing Bend model governs the pure policy change. No new concurrent
protocol is proposed for Feature A: it uses the existing authorization
queue and credential-admission transaction. Existing temporal bindings must
be checked for source changes before acceptance.

The independent failure contract is
[`e2e/sharing/share-node/FAILURE-LIST.md`](../../e2e/sharing/share-node/FAILURE-LIST.md).
The gate runs with one worker against both builds and preserves a report
and a repeatable command. Typecheck uses `npm run typecheck` with `tsrs`.

## Consequences

- Callers can grant access without permission to browse the user directory.
- An authorized sharer learns whether an exact submitted identity exists.
  The interface provides no broader account discovery.
- A successful page or folder grant follows the current inheritance and
  restriction rules. Revocation removes a direct grant, not all access.
- Feature B will define pending email grants and will replace Feature A's
  unknown-email result when that separate change is accepted. The operator
  confirmed that pending grants must also apply when the existing Entra
  sync provisions an account. This feature requires no SCIM enablement;
  other configured account-creation and sign-in paths remain in scope.
- Feature C will define general audiences. This ADR grants no public role
  and changes no space membership.

## Review boundary

The approved intent is in `authz/INTENT.md`, rules 132 to 136. The
[kernel amendment proposal](../design/share-node-kernel-amendment.md)
defines the transition change and required law changes for cross-family
review. The parent accepted the packet at `64023845` and issued GO after
independent failing tests existed. Bend definitions, law statements and
the native evaluator landed at `e59ff56b`. The cross-family proof lane
proved all 101 laws at `f748e6a9`. The operator approved `spec-frozen-9`
and `kernel-proven-7`; `360e5f16` pins the differential oracle to that
proven tag. The independent Bend 2.0.39 harness port at `8eb5337d` is
integrated on both builds. Each differential run passes 10,843 cases.
The operator maps A44 and A52 to those separate passing receipts at the
same tested revision; the independent sharing tests stay unchanged.
Receipts and commands are in `e2e/sharing/share-node/artifacts/VERIFICATION.md`.
The operator
reserved rules 124 to 131 for redemption and renumbered this amendment
to rules 132 to 136 without changing its policy.

## 2026-11-09 amendment: Verified email resolution (D5/D6)

Status: accepted operator intent; implementation awaits independent failing
tests and the parent's GO. The earlier acceptance receipts cover the base
feature, not this amendment. D6 makes this fix a prerequisite for the next
live release. Prepare and implement it on both the legacy React build and `main`
before Feature B.

The second review supersedes the in-request Graph design at `23759865`.
Share requests resolve from local evidence only. The operator limits Graph
proof age to 24 hours and permits the specific password backfill below.

### Reason and operator decision

An allowed Microsoft tenant and a signed ID token do not establish email
ownership. The native account's stored email can originate from an
unverified claim. Matching that row directly can grant access to the wrong
account. Microsoft describes this email-claim authorization risk in its
[security guidance](https://www.microsoft.com/en-us/msrc/blog/2023/06/potential-risk-of-privilege-escalation-in-azure-ad-applications/).

D5 permits email resolution only for:

- A Microsoft/Entra account whose canonical email domain is verified by
  Graph in that recipient's own currently allowed tenant (D3).
- A password account whose admission used an invitation pinned by its
  inviter to exactly that canonical email.

Every other email match behaves exactly like an unknown email. For this
standalone A fix, that means per-entry `error` with exactly `no such user`.
No pending row or pending result exists in A. The parent confirmed this
sequencing rule: Feature B later changes both cases uniformly to `pending`.
Username resolution and existing id-based grant/revoke routes are unchanged.
The verified-email gate applies to both Grant and `none` email operations.

### Email resolution boundary

Keep exact case-insensitive email matching, exact username matching, strict
whole-request validation and the ordered per-entry transaction. Check the
target and the actor's current sharing authority before the local person
and proof lookup, including after a prior entry removes that authority.
REST and MCP sharing perform no Graph call, refresh, tenant search or
network fallback. Unknown and unverified emails use the same local lookup
and masked response path, including when Graph is down. They have the same
database-only timing class; the contract does not promise identical
microsecond timings. A refused
email lookup returns only the submitted selector and `no such user`.
It returns no internal user id, provider, tenant, domain verdict, suggestion
or list. An unverified email appends no Grant/Revoke or audit event.

A verified email is eligibility to resolve a recipient, not authority to
grant. All current owner, Share, manager, credential, `.agent` write, demo
and kernel validation checks remain. System, removed and not-yet-admitted
recipients keep A's masked result. A disabled admitted person keeps the
kernel's existing recipient validation; email verification never enables it.

### Microsoft/Entra verification

Store the cryptographically validated sign-in `tid`, or the Graph sync
client's tenant, with each Microsoft account binding. Bind it to that
account row's user id and stable Entra object id. Client-supplied fields,
email suffixes and the first configured tenant cannot set this provenance.
A known binding's different tenant cannot overwrite it silently. A missing
tenant remains unproved until a trusted sign-in or sync establishes it.
Do not scan allowed tenants to guess the account's tenant.

After a successful Microsoft sign-in and during Entra provisioning, obtain
Graph evidence for that binding's stored tenant only. Microsoft sign-in
commits `authTransaction`, including the authenticated binding, before it
starts the proof refresh. Graph reads run outside the authorization queue.
The proof result is published in a new short transaction after
`authTransaction` commits, never inside that authentication transaction.
The sign-in path then returns its ordinary authentication result.

Use a fixed three-second total budget for the sign-in Graph refresh.
All Graph reads and retries share that budget. Do not wait for `Retry-After`.
On timeout, abort the Graph work and publish no positive proof under the
same generation rules as a failed refresh. Sign-in still succeeds; a later
scheduled sync can refresh the proof. A late timed-out result cannot publish
success. A refresh failure changes no successful authentication result.
Entra sync obtains Graph evidence before its account-write transactions.
The tenant must still be allowed. Require the
Graph object id to match the binding and the stored canonical email to
match `mail` or `userPrincipalName`. A UPN-only account is eligible.
Read `/domains?$select=id,isVerified` from that same tenant. Keep only exact
complete domain ids with `isVerified:true`; do not infer suffix, substring,
parent-domain or wildcard membership. Another allowed tenant's domains
never qualify this account.

Record a per-account Graph proof with:

- Account row id, user id, object id and tenant id.
- The exact canonical email and matched `mail` or UPN attribute/value.
- The exact Graph-verified domain.
- A trusted timestamp for this Graph observation and the binding revision.

The timestamp uses the database clock when this refresh starts its Graph
reads. Local proof age uses that same clock, passed into the pure decision.
Queue wait or persistence time must not make an older observation newer.
Only a successful Graph user/domain read creates a positive proof. A token
email claim, native `email_verified` Boolean or tenant allowlist alone does
not create one.

The share resolver reads that proof locally. It requires the current
account/user/object/tenant/email binding to match, the tenant to remain
allowed, and the proof domain to equal the canonical email's full domain.
It also requires `0 <= now - checkedAt <= 24 hours`. Exactly 24 hours is
permitted; one millisecond older is not. Future-dated evidence is invalid.
An absent, invalid, stale or mismatched proof behaves as an unknown email.
No Graph call or proof renewal occurs during a grant or revoke request.

Refresh proofs at startup, at Microsoft sign-in and Entra provisioning,
and on the existing Entra sync schedule. Include unchanged bound accounts
and sync-provisioned accounts that never signed in; do not refresh only
users with profile-change items. Successful Graph reads, not sign-in alone,
advance the observation timestamp. When the sync interval is zero, the
existing no-schedule behavior remains; sign-in and startup can still collect
proof, and the 24-hour limit still applies.

A tenant without usable Graph consent or required permission supplies no
proof for its users. Startup logs that tenant's configuration failure with
no token, secret or user email. Other tenants and ordinary account admission
continue under their current policies. Graph refresh failure or a negative
verification records no current positive proof; it must not stamp a new
success timestamp. The share path still returns its ordinary masked entry,
never a Graph-specific 503, timeout, retry or configuration response. A
Graph outage cannot select a slower sharing path for an existing account.

The Graph application needs the existing user-read permission and permission
to read domains. `Domain.Read.All` is the least application permission for
[listing domains](https://learn.microsoft.com/en-us/graph/api/domain-list?view=graph-rest-1.0);
`Directory.Read.All` also suffices. The
[domain resource](https://learn.microsoft.com/en-us/graph/api/resources/domain?view=graph-rest-1.0)
defines `isVerified`. This task changes no live app consent or credentials.

### Native proof storage and refresh ordering

Use a forward-only migration with identical contents on both builds. Select
its next free number at implementation time. Store the tenant with the
Microsoft account binding and keep per-account evidence in
`account_email_proofs`, keyed to the account row. A typed source distinguishes
`entra_graph` from `pinned_invite`; provider-specific fields cannot substitute
for one another. Password proofs do not acquire a 24-hour expiry.

Capture new admission evidence from the validated native sign-in/invitation
context, never public request properties. Publish evidence after the account
row exists, in a short authorization transaction. New password provenance
commits with its admission; Graph publication uses prefetched evidence and
never holds the queue while reading Graph. Deleting that account
or removing its user clears its retained email evidence. Email, object,
tenant or provider-source changes invalidate incompatible proof in that
same transaction. Conversion to Microsoft cannot use an old password proof.

Scheduled Graph reads run outside the authorization queue. Their short
publication transaction checks the exact captured binding revision and a
monotonic per-account refresh generation. A newer refresh or identity
change supersedes an older in-flight completion. A failed newer refresh
cannot be undone by a late positive result from an older attempt. Keep
that ordering marker when positive evidence is cleared. An in-progress
refresh does not itself renew or erase a still-valid proof. A share request
never starts, waits for or joins a refresh.

Reuse the existing sync run-generation fence. A stale run cannot publish
proof after another run supersedes it. Native sign-in publication uses the
same per-account ordering rules in a new short transaction after
`authTransaction` commits. It never publishes Graph proof inside
`authTransaction`. This adds no
asynchronous grant task: refresh records identity evidence only, and a later
share still needs all current Share/manager/kernel checks.

### Password admission evidence

Retain non-secret native provenance when a successful password admission
claims an invitation with a nonempty pinned email equal to the person's
canonical email. Bind the record to that account, user id, invitation id
and exact canonical email in the same authorization transaction. Roll it
back if account creation or commit fails. Never stamp trust from a typed
email, password possession or a caller-supplied Boolean.

Only a pinned invitation qualifies. An unpinned invitation, bootstrap
admission and a raw account do not. Current account-admission policy stays
unchanged; this fix does not permit an otherwise refused sign-up.
The resolver requires the current canonical email and password account to
match the recorded evidence. A Microsoft binding selects the Entra rule,
so stale local provenance cannot bypass D3 after conversion.

The operator permits backfill for password accounts admitted since the
authorization migration, using both of these retained records:

1. A genuine SignIn-actor `FirstSignIn` invitation event for this user's
   authorization id, naming the inviter. A Genesis seed user is not such
   an event.
2. An accepted invitation row with a nonempty pinned email, the same
   inviter id, and the same exact case-insensitive canonical email.

Both records are required. Map authorization ids to the existing native
user and inviter ids; names or a similar email do not join them. Confirm
the current account is a password account and is not now Microsoft-bound,
system, removed or unadmitted. Record the event sequence and matching
accepted pinned-invite id as backfill evidence. Do not claim that a match
reveals any additional invitation details. If several rows meet the rule,
select deterministically by accepted time then id. A later expiry/revocation
of an already accepted invitation does not erase the historical pin.

Run this backfill idempotently under the authorization queue after migration.
An eligible account receives the same local pinned-email eligibility as a
new pinned admission. Missing event, `None` invitation, mismatched inviter,
unpinned/unaccepted/missing row or mismatched email gives no provenance.
If a pinned-invite account's inviter was later removed and its invitation
row was cascade-deleted, backfill cannot establish the pin. That account
stays username/id-only. Older Genesis password accounts also stay
username/id-only. Do not infer their admission
from `email_verified`, administrator status, current password or an unrelated
invitation. Backfill emits no Grant/Revoke, changes no kernel log, and grants
no content access by itself. Username and id operations remain unchanged.

### Implementation and independent verification boundary

Keep I/O in an email-trust service and the classification in
`server/authorization/emailTrustDecision.pure.ts`. Bind only the pure unit
in a separate small Bend model. The parent arranges cross-family review
and proofs before that model binds. Positive cases must reject a deny-all
implementation. The native decision must agree with the proven model.

The pure model covers exact email/source binding, allowed-tenant/domain
checks, the 24-hour boundary, pinned admission/backfill predicates and the
masked negative outcome. E2E tests prove that native evidence comes from
validated admission and tenant-scoped Graph reads, and that sharing reads
local data only. Model concurrent refresh publication/invalidation with
Quint, check it through TLC, and replay traces through the native functions.
An independent planted stale-completion bug must fail replay. The parent
arranges that model's cross-family review before it binds. Existing
kernel definitions, laws, proofs and `kernel-proven-7` remain unchanged.

The independent author adds cases A53 to A81 from the failure list. The
implementer writes no gate assertions. Keep the base sharing suite and
`gate:authz` as regressions on both builds, with one worker. New trust
fixtures must use real pinned admission or fake Graph authority; they must
not assert an arbitrary trust flag. Record exact tested revisions, both
runtime receipts and the new pure-model binding. This packet changes only
the ADR and failure list. It creates no code, schema, model or proof.

2026-11-14 Sotai rename: Current MCP tool names: `sotai_share_node`. Historical text above is unchanged.
