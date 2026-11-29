# Authorization spec revision 5

This revision applies REVIEW-4 and INTENT rules 80-83 from `4bea65a`.
The operator chose current inviter authority at redemption in Q40, with
an audit record for each dropped grant. INTENT.md remains byte-identical
to that commit. The draft has **93 unique open laws**, **57 closed case
predicates**, and **no remaining Questions**. No proofs were written.

## Required changes and findings

| Required change | Finding | Handling |
|---|---|---|
| Audit admin group changes | MB1 | Route admin manager/member changes to every space with a grant to the affected group. Include granted containing groups because nested membership can change content access. Use prefix grants and paths, including group deletion. An admin's permitted token membership edits also produce entries. The independent intent history enumerates the same required command forms without calling kernel routing. Exact content and reader laws cover these entries. |
| Limit token and sync command families | MB2 | Extend `agent_cannot_administer` to quantify every Command and reject all outside the nine token forms. Preserve ceiling/owner requirements and positive control progress. Add `system_actors_have_limited_scope` for the eight sync forms and the single sign-in form. Only SignIn may submit FirstSignIn. Correct the rule-33 map. |
| Resolve agent revoke policy | mn1 / rule 81 | A resource manager can revoke every existing grant, including another user's agent grant. Grant recipient visibility and direct agent edit/revoke privacy remain. A foreign agent with no grant remains NotFound. Extend manager progress, narrow the foreign-agent denial claim, and correct commands-admin.md. |
| Remove stale revoked-agent grants | mn2 | RevokeAgent removes every GrantAgent tuple naming the revoked agent. Keep owner, ceiling, and revocation records for audit access and id reservation. Extend `grant_keys_are_unique` with the reachable invariant that revoked agents have no grant tuples, regardless of revoker. |
| Model new users and invitation redemption | mn3 / rules 82-83 | Add authenticated SignIn and FirstSignIn. One accepted event adds a known active user, sync provenance when applicable, and dynamic Everyone membership. Apply invitation roles only under the inviter's current active manager/admin recovery authority. Keep ordered replacement semantics. Derive inviter-attributed applied-grant audit entries and exact drop payloads from the same event. Add independent admission effect/progress and audit predicates. |
| Pin move denial reasons | mn4 | Extend `moves_do_not_widen_without_manager` with exact Forbidden for rejected moves by active editors with valid source/destination shapes and visible authorized endpoints. This implication does not depend on move acceptance or a gained reader. Malformed/cyclic and hidden-endpoint errors retain their existing contracts. |
| Cover two omitted progress paths | mn5 | Generalize `everyone_space_creator` to independent admin/direct-user/creator-group authority, including non-Everyone groups. Extend `authorized_link_revocation_succeeds` with live creator-token revocation under current Share authority. Person and token implications have separate authority conditions. |

All seven findings are fixed. No finding is deferred. The four required
changes in REVIEW-4 are covered by the rows above.

## Admission boundary and precedence

The native adapter authenticates SignIn, resolves the stable user id and
Entra identity source, verifies the invitation, and binds it to that user.
The invitation records the admin who issued it. Issuance, delivery, and
signature verification remain native. A verified invitation contains ordered
content-resource/role pairs. Invalid roles and never-issued resource ids
are malformed input. Retained structural records let deleted-target entries
drop into their original space audit.

FirstSignIn rejects known/deleted identities; existing accounts use normal
native sign-in and explicit enable/disable commands. DeleteUser retains a
UserDeleted marker so admission cannot revive a deleted identity or its
old links. User ids and the synced flag come from authenticated native data.
The [admission reading](reading/admission.md) records these interface boundaries.

Rule 80 extends space audit inclusion without widening audit readers.
Rule 81 overrides recipient privacy for revocation of an existing grant;
it gives no foreign-agent edit or grant power. Rule 83 refines rule 82:
invitation issuance authority is insufficient at redemption. A demoted
inviter can still give grants where they remain manager. A disabled inviter
cannot. Each failure produces InvitationGrantDropped with inviter, new user,
resource, and attempted role. No unresolved contradiction remains.

## Law count and split

The count rises from 91 to **93**, below the 95-law ceiling. Both added
claims address the new system boundary required in this round:

- `system_actors_have_limited_scope` covers sync and sign-in command limits.
- `first_sign_in_applies_only_authorized_invitation_grants` covers admission
  progress, exact invitation roles, user status, sync provenance, repeat
  rejection, and malformed/existing-identity rejection.

Other findings extend existing claims. There are no new accessor, frame,
or closed-law declarations. `revision_progress` includes twelve more closed
predicates. All 93 names are unique. Eighty state claims have reachable-state
premises; thirteen claims have closed inputs. Kernel.bend and LAWS.bend stay
small entry files. All topic/index files stay below 3500 tokens at bytes/4.
LAWS-READING.md holds the map for all 83 rules and the Questions section.

## Verification

The six reviewed-interface cases were written before kernel fixes. Their
first combined result was False. One fixture then needed its missing page
added. The corrected cases were rerun against an untouched exported copy
of reviewed HEAD `4bea65a`; output was
`[False{}, False{}, False{}, True{}, True{}, True{}]`, exit 0. These identify
missing group audit, foreign-agent revocation, and stale-agent cleanup. The
last three cover behavior already implemented but missing universal claims.

The six admission cases were written after adding only their type/interface
contract, with admission still forbidden and its projection unchanged.
Their conjunction returned False, exit 0, before admission implementation.
The final closed check runs all twelve new predicates and all 45 prior
predicates. It returns True.

| Check | Result |
|---|---|
| `BEND_NO_TELEMETRY=1 bend authz/Kernel.bend --check-only` | Exit 0; ALL PROOFS CHECK. |
| `BEND_NO_TELEMETRY=1 bend authz/LAWS.bend --check-only` | Exit 1; exactly 93 TODOs found, without parse/type errors. These are intended open claims. |
| `BEND_NO_TELEMETRY=1 bend authz/check-closed.bend` | Exit 0; True for 57 predicates. |
| Inventory | 93 unique laws; 80 reachable-state premises; 13 closed-input claims. All names have topic readings. |
| Reading map and links | Rules 1-83 occur once in order; local topic links resolve. |
| File split | Topic/index files are at most 14000 bytes, using bytes/4 as the split estimate. |
| INTENT.md | Matches HEAD byte for byte. No author change. |
| `git diff --check` | Exit 0. |

Bend 2.0.36 ran serially, at most one process at a time. The interpreter
accepts neither --jobs nor --threads. The local-procs preflight allowed
three one-core jobs; the brief's stricter single-process limit applied.
No native build, TypeScript, proof, push, hook bypass, or subagent ran.
The selected model was GPT-6 through Codex; effort was not exposed.
These checks establish local parsing and concrete progress. They do not
prove universal claims, native authentication, PostgreSQL, or socket timing.

The supplied untracked BRIEF-spec.md stays outside the commit. Author scratch
files and the exported baseline copy are removed before handoff. The
worktree and branch stay for coordinator merge because the commit is unpushed.

## Questions

None. Rules 80-83 answer Q37-Q40.
