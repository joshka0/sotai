# Bounded token grants and revokes: kernel amendment

Status: implemented, proved and bound on both builds, 2026-11-09.
Topic: [[effect-folio-sharing]].

Authority: [ADR 0036](../adr/0036-share-node-by-person.md) and
[`authz/INTENT.md`](../../authz/INTENT.md), rules 132 to 136.
The operator approved the policy. Review accepted the packet at `64023845`.
The parent issued implementation GO after independent failing tests existed.
Definitions and the native port landed at `e59ff56b`. Cross-family proofs
cover all 101 laws at `f748e6a9`. The operator approved `spec-frozen-9` and
`kernel-proven-7`; `360e5f16` updates the differential pin. The operator
reserved rules 124 to 131 for redemption and renumbered this amendment
to rules 132 to 136 without changing policy.

## Previous boundary

At React baseline `1671bcc0`, `token_decision` had no Grant or Revoke case.
Its fallback returned Forbidden. The old `agent_cannot_grant` law required
both commands to fail for every reachable state. The accepted amendment
replaces that prohibition with bounded token sharing. The current evaluator
contract names `kernel-proven-7`.

This proposal changes the pure decision inside the existing authorization
transaction. Bend remains the proof tool. Credential admission, queue
ordering and commit remain under the existing temporal models. No new
database protocol or event constructor is proposed.

## Transition specification

Keep every exported function and encoded type unchanged. For a reachable
state `s`, let `xs` be its fact snapshot. For Token `a`, let `u` be its
current active owner. A missing owner, revoked token or inactive owner
has the existing Forbidden result before visibility masking.

For command `Grant(resource, grantee, role)`:

1. Evaluate the existing `Auth.can(xs, Token(a), Share, resource)`.
2. If it is false, return Forbidden before visibility masking.
3. Otherwise evaluate `D.grant_decision(xs, u, resource, grantee, role, false)`.
4. If the owner decision rejects, retain that decision. If it permits and
   the grantee is User or Group, permit. If it permits and the grantee is
   Agent or Anonymous, return Invalid. No Agent or Anonymous Grant succeeds.

For command `Revoke(resource, grantee)`, check Share as above and return
`D.grant_decision(xs, u, resource, grantee, 0, true)`. Do not apply Grant's
User-or-Group restriction to Revoke. Removing an existing Agent grant is
allowed when the identical owner command permits it, including an existing
foreign-agent grant under rule 81. This is access removal, not delegation.
An absent foreign-agent grant remains NotFound after existing masking.

The existing outer `decision` retains the active-owner check. The existing
outer `masked` applies to the resulting decision with the original Token
actor and original command. A hidden or absent target therefore stays
NotFound. A visible target without authority stays Forbidden. When Share
passes, preserve owner refusals, including Invalid and NotFound for grantee
validation. Only a permitted owner Grant receives the additional grantee
type check. No owner lookup replaces the Token actor. For an authorized
manager with Share, Anonymous Grant is Invalid under the existing owner
decision; known, unknown and foreign Agent Grants are all refused.

Use the current Share definition. Do not substitute a raw editor rank or
a new scope-root test. A token's own grant can supply Share outside its
ceiling under the existing allowance rule. The owner must still manage
the target. Publication and admin read cannot supply Share.

The wrapper accepts people only. The existing id-based grants route also
uses the amended kernel and its User-or-Group token Grant restriction.
Group 0 (`everyone`) is a valid Group Grant target on a page. Direct Person
Grant retains its existing grantee types and manager requirement. Anonymous
remains invalid under the existing owner decision. Role bounds and
foreign-agent privacy remain those of the identical owner command, subject
to the new unconditional token Grant prohibition for Agent and Anonymous.
Share is false on spaces and the instance, so this exception cannot
exercise admin space recovery.

An accepted result remains exactly an Event with predecessor `s`, actor
`Token(a)`, the original command and the supplied time. Replay performs
the existing grant mutation. A rejected result appends nothing. The
authorization log retains the Token event. Do not treat the token as an
admin actor. Expand `Audits.space_entry` for Grant and Revoke only: select
an accepted Token event when the requested audit target is a space and the
command target was beneath that space in the event's preceding snapshot.
Use the same event-prefix routing as existing admin Grant/Revoke events.
This includes non-admin owners and accepted Agent revocations. The existing
`space_events` fold emits exactly one original Token AuditEntry per event,
newest first, with no owner Person duplicate. Keep all reader gates and
other command selection rules unchanged. Agent audit selection stays as is.

The native wire adapter enriches the Token audit entry for display as
`<owner> via token <name>`, with structured owner and token identity plus
the display label. Keep the existing Token actor discriminator and id.
Resolve owner identity from the retained token binding and event history.
Retain the non-secret credential name in authorization binding metadata at
the common accepted-kernel-command writer (`store.apply`), in the same
transaction as the event. This stores the label for every accepted Token
Grant and Revoke through either the id grants route or `sotai_share_node`.
Capture is not confined to `sotai_share_node` admission. The pure kernel does
not perform this I/O. Ordinary token revocation preserves the label. The
adapter never returns a bearer secret. User-removal name erasure and the
existing Former member identity still apply. Names are native metadata,
not new kernel fields. The kernel proves event selection and Token actor;
independent native checks prove identity enrichment and the rendered label.

All other token command decisions stay unchanged. In particular, the
unbounded-editor gate for CreateSpace and group-membership commands does
not apply to the new Grant and Revoke cases. A bounded token can share
where its existing Share check and its owner's manager authority permit.

## Definition changes

| File | Exact intended change |
| --- | --- |
| `authz/kernel/commands.bend` | Add the Grant and Revoke cases above to `token_decision`, including the User-or-Group Grant filter. Revoke retains Agent cleanup under rule 81. Keep masking, active-owner checks and `commit_decision` unchanged. |
| `authz/kernel/audits.bend` | Extend `space_entry` for Grant and Revoke to select Token actors as well as existing admin Person actors. Preserve event-prefix space routing, the original Token AuditEntry, exactly-once projection and reader gates. |
| `authz/laws/actor-scope.bend` | Add Grant and Revoke to the independent token command-family allowlist. All other allowlist entries stay unchanged. |
| `authz/kernel/types.bend`, `replay.bend`, `views.bend`, `agents.bend`, `delegation.bend` | No definition change is required by this proposal. |

Native implementation adds a token-aware write guard to the id Grant and
Revoke write routes and `sotai_share_node` only. It refuses every token on
`.agent/**`, even when its owner is a space admin. Keep the store guard.
Do not change `hiddenAgentNode` or the read-route calls at
`routes.ts:81,94,98`; token `.agent` read behavior stays unchanged.
The native writer also captures audit label metadata at every accepted
Token Grant/Revoke, regardless of entry point, and the adapter supplies
display enrichment on both builds. Resolved-person Invalid/NotFound maps
to `no such user`. These native changes are implemented on both builds.

The native implementation mirrors the proved transition. Its new decision
helpers live in the gated `*.pure.ts` units. The differential gate pins
`kernel-proven-7`; the independent Bend 2.0.39 output-reader port passes on
both builds. Do not rename existing bound modules or change the oracle to
make the native port pass.

## Law changes that must accompany the definition

All new state laws quantify over reachable states. Their reference
predicates must derive the conditions independently of the new decision
helper. A helper that calls `token_decision` is not an independent oracle.

| Law or group | Required statement |
| --- | --- |
| Replace `agent_cannot_grant` | Keep an unconditional refusal law for Restrict, Unrestrict, Publish and Unpublish. Remove only the now-obsolete unconditional Grant/Revoke prohibition. |
| Bounded grant acceptance | Token Grant succeeds if and only if the token is live, its owner is active, its existing Share check passes, its grantee is User or Group, and the identical owner Grant succeeds. Include role and grantee validity and Group 0. |
| Forbidden Grant grantees | For every reachable state, token, target, role and Agent id, token Grant to Agent or Anonymous is refused. Include self, owned, unknown and foreign Agents; no grant can increase the token's own allowance. |
| Bounded revoke acceptance | State the same equivalence for Revoke, including revocation of an existing foreign-agent grant under rule 81. |
| Owner-bound refusal | A token cannot grant or revoke when its owner cannot perform that identical command, even if the token has Share. Include an editor owner. |
| Share-bound refusal | An owner manager cannot rescue a token without Share. Include a bounded token outside its ceiling with no own grant, and a viewer-ceiling token. |
| Positive progress | A valid in-scope token of a manager succeeds. A bounded token outside its ceiling with its own effective editor grant also succeeds when its owner manages the target. A deny-all implementation must fail these laws. |
| Exact accepted event | Success appends the original Grant/Revoke with Token actor and supplied time. It changes access through the existing replay and never appends an owner Person event. |
| Exact refusal and masking | Before Share, reject without grantee-dependent details. After Share, retain owner refusals. A permitted owner Grant to Agent/Anonymous is additionally refused as Invalid. Preserve original-token target masking. |
| Exact space audit selection | Every accepted Token Grant/Revoke appears once in its event-prefix target space audit, with the original Token actor and command, regardless of owner admin status. It never appears in unrelated spaces. Refused commands produce no entry; existing reader gates remain. |
| Current-state revocation | Removing manager from the owner, revoking the token, disabling the owner or removing the last source of Share removes this authority for the next step. |
| Unchanged control boundaries | Keep the editor cap and unconditional rejection of AdminBatch, restriction, publication and instance administration. Space recovery remains unavailable to tokens. |

Keep `agent_never_above_user`, `agent_never_above_allowance`,
`agent_never_above_editor` and the direct Person manager laws unchanged.
Update the token-family allowlist used by `agent_cannot_administer` and
`system_actors_have_limited_scope`; keep their other obligations. Check
every law and closed case that encodes the old unconditional prohibition.

Revise the exact space-audit selection law and its independent expected
event predicate to include the approved Token Grant/Revoke events. Do not
weaken exactness to an inclusion check or redefine tokens as admin actors.
Keep unrelated admin, membership and agent-audit laws unchanged.

The reading index must map rules 132 to 136 to these obligations.
`authz/reading/agents-public.md` must describe bounded grants, retain the
other policy prohibitions, and stop calling the allowlist nine forms.
The proof author must replace the proof of the obsolete prohibition and
prove the new statements without changing their reviewed definitions.

## Concrete review cases

Use reachable setup sequences. Each recipient is a known human except
where a row explicitly tests grantee validation.

| State and command | Expected result |
| --- | --- |
| Manager owner; live write token; effective Share on page; grant each valid role, including manager | Accepted Token event; token content role still at most editor. |
| Same state; revoke recipient's direct grant | Accepted Token event; inherited access may remain. |
| Same state; id route Grant to Group 0 on a page | Accepted Token event and everyone Group grant. |
| Same state; id route Grant to Anonymous | Invalid, no event or audit entry. |
| Same state; Grant to self, owned, unknown or foreign Agent | Refused in every case, no event or allowance increase. |
| Same state; Revoke an existing foreign-Agent grant | Accepted under rule 81; absent foreign-Agent grant is NotFound. |
| Manager owner; bounded token outside its ceiling; no own grant | Refused because Share is false. |
| Same state, but the token has its own effective editor grant on target | Accepted; no extra ceiling-root restriction. |
| Editor owner; token has Share on target | Refused because the owner cannot make the named grant or revoke. |
| Manager owner; viewer-ceiling token without its own editor grant | Refused because Share is false. |
| Admin owner with admin read only | No token admin read or Share; refused. |
| Manager owner and Share; invalid role or absent grantee | Same owner decision and existing masking, no event. |
| Cookie editor; id route Grant or Revoke | Refused despite Share, preserving direct manager-only policy. |
| Page manager but not space admin; id or named sharing on `.agent/**` | Token-aware write guard refuses. Every token is refused even with a space-admin owner. Existing token read behavior and read-route hiddenAgentNode calls are unchanged. |
| Resolved person with no KnownUser fact, before admission or after removal | Wrapper returns exactly `no such user` for kernel Invalid or NotFound; no accepted command. |
| Entry 1 demotes owner from manager or revokes the grant supplying token Share; entry 2 targets another known person | Entry 1 stays accepted. Entry 2 is `forbidden` before person lookup or command. |
| Accepted Token Grant/Revoke by a non-admin owner; read its space audit | Exactly one Token entry with `<owner> via token <name>`; unrelated spaces and unauthorized readers receive none. |
| Token Grant/Revoke through id route and through `sotai_share_node`; then revoke token credential | Each entry point retains the label from the common command writer. Ordinary revocation does not remove either route's labels. |
| Owner manager removed, owner disabled, token revoked, or final source of Share removed before the next step | Later command refused, no accepted event. |
| Any token; Grant or Revoke on a space or instance | Refused; Share is false on that resource kind. |
| Any token; Restrict, Unrestrict, Publish, Unpublish or AdminBatch | Existing refusal remains. |

## Sequential list behavior outside the kernel

The list operation is not an AdminBatch. Each entry is decided against the
state after the previous entry, inside one authorization transaction.
Recheck sharing authority before each entry's lookup. If prior entries
remove authority, emit `forbidden` for that entry without lookup or command.
Earlier accepted entries remain part of the transaction. Unknown users and
refused entries append no event, so they do not alter the next entry's
state. An infrastructure or commit failure still rolls back the whole
transaction. After successful target preflight and person resolution,
normalize every kernel Invalid/NotFound to exactly `no such user`.

## Review and execution status

The cross-family proof lane ran `bend authz/PROOF.bend` with Bend 2.0.39
on the dev box. All 101 laws proved, including the seven token-sharing
laws. The command exited zero with `ALL PROOFS CHECK`. The optional
`--verdict` check failed on the unchanged closed-case law
`progress.original_progress` with an out-of-fuel BendTT mismatch. The
proof lane records that tool defect in `authz/proof/PROGRESS.md`.

The approved frozen and proven tags are `spec-frozen-9` and
`kernel-proven-7`. The differential pin now uses the proven tag. The gate
harness includes the independent Bend 2.0.39 port at `8eb5337d`. Each build
passes 10,843 native/oracle comparisons. The operator maps A44 and A52 to
those separate passing receipts at the same tested revision. The independent
sharing tests keep their TODO declarations. Curlew did not rerun the full
proof on the Mac.

React and main pass typecheck and build. Each independent runtime gate
reports 53 passed and zero failed. Its two formal TODOs map to the separate
passing differential receipts under the operator decision. The gate and its
fixture correction are separate from formal proof. Built-container smoke
returns a successful exact-email grant, a missing-person result, and a
token audit label that survives credential revocation. Runtime receipts
live under `e2e/sharing/share-node/artifacts/`.
