# Authorization spec revision 6

This revision applies REVIEW-5 and INTENT rule 84 from `ebce6db`.
The operator chose audit entries for later role gains through an admin's
prior self-join. INTENT.md remains byte-identical to that commit.
The draft has **93 unique open laws**, **64 closed case predicates**, and
**no remaining Questions**. No proofs were written.

## Required changes and findings

| Required change | Finding | Handling |
|---|---|---|
| Deny admin commands to non-admin persons | MC1 | Extend local_group_authority to all twelve admin-only account/group/creator forms. Quantify any Command, so all eight missing forms and arbitrary creator recipients are covered. Keep the same law name. Name it in map rows 30, 53, and 55 and update its reading. The kernel already rejects these commands. |
| Audit later group access gains | MC2 / rule 84 | Derive historical self-join provenance from accepted events. For every later event, detect an active admin whose higher private role comes through that group or a containing group on a live node of the affected space. Include later non-admin grants, nesting, membership changes, and role upgrades. Preserve rule-80 entries and deduplicate overlaps. Extend the independent intent audit history, with a separate grant-path witness instead of the kernel's filtered-role computation. Correct contradictions.md and add a topic reading. |
| Limit first-sign-in effects | MC3 | Add an arbitrary Fact parameter and a frame conjunct to first_sign_in_applies_only_authorized_invitation_grants. Except for KnownUser, Active, and SyncedUser keys of the new user and GrantUser tuples naming that user, result membership equals prefix membership. The claim excludes additions and removals of admin, creator, manager, member, or other-user grant facts. Existing exact status and invitation-role clauses remain. The kernel already has these limited effects. |
| Complete sync scope and adapter contract | mn1, mn2 | Extend system_actors_have_limited_scope with independent target checks: user commands need SyncedUser; existing-group commands need SyncedGroup; newly created groups must be synced. Document that native sync filters unknown/deleted identities from SetMembers and resends affected groups after FirstSignIn. Sign-in applies no Entra group batch. The kernel already rejects unknown subjects and local sync targets. |

All five findings are fixed. No finding is deferred. The four required
changes in REVIEW-5 are covered above.

## Rule 84 and audit semantics

The accepted history identifies an acting user from Person or Token. A
self-join adds that user, or a group that contains that user. The actor must
then be an instance admin, or have previously appointed themselves manager
of the target group as an admin. The historical pair remains available after
manager removal. A normal join supplied by another manager creates no
self-join provenance. Current membership and active instance-admin status
remain necessary for later audit inclusion.

The kernel evaluates only the resulting group grants that can act through
the marked group. It compares their private role on each node to the admin's
full private role before the event. This respects restrictions and the
space-manager exception. A grant that supplies no higher role creates no
rule-84 entry. The test includes upgrades after read access already exists.
The independent intent projection instead finds a specific higher grant
and checks its inheritance path or space-manager authority. It imports no
kernel provenance, gain detector, filter, or audit collector.

The existing exact-content law now requires these original Actor/Command
entries. Each affected space gets one ordinary entry per event, even when
several nodes/admins gain or rule 80 also applies. Invitation payloads retain
their existing attribution and ordering. Existing reader rules expose live
space audits to managers and deleted-space histories to active admins.
No implicit admin audit-reader permission is added.

The [group gain reading](reading/group-exposure-audit.md) states each
predicate and the native provenance-index obligation. The
[admission reading](reading/admission.md) states the frame and sync contract.
Rule 84 completes rule 80. No unresolved contradiction remains.

## Count and file split

The count stays at **93**. No law is added, removed, or renamed.
The existing local_group_authority, system_actors_have_limited_scope,
first_sign_in_applies_only_authorized_invitation_grants, and
space_audit_contents_are_exact claims carry the changes. The existing
revision_progress claim includes seven new predicates. Eighty state claims
have reachable-state premises; thirteen claims have closed inputs.

Kernel.bend and LAWS.bend remain small entry modules. New topic files hold
the provenance/gain view and its independent intent reading. The largest
topic/index file is LAWS-READING.md at 13541 bytes, below the 14000-byte
split estimate of 3500 tokens. The index maps all 84 rules and retains the
Questions section. All 93 law names have topic readings.

## Verification

The seven new closed predicates were written before the fixes. On reviewed
HEAD ebce6db they returned
`[False{}, False{}, False{}, True{}, True{}, True{}, True{}]`, exit 0.
The three failures cover later group grants, nesting, and role upgrades.
After the fixes all seven return True. All 57 earlier cases also pass.

The reviewer supplied eight surviving mutants in review-5/mutants.md.
Their exact edits were applied to isolated copies, one copy and one Bend
process at a time. Each mutant's round6-cases run exits 0 with False:

| Mutant | Case that rejects it |
|---|---|
| personaddadmin, persondelete, personcreator, personenable, personremovemanager | non_admin_commands_rejected_case |
| signinadmin | sign_in_has_no_extra_authority_case |
| syncdisablelocal, syncsetlocal | sync_local_targets_rejected_case |

These are concrete mutant checks. They do not prove universal law bodies.

| Check | Result |
|---|---|
| `BEND_NO_TELEMETRY=1 bend authz/Kernel.bend --check-only` | Exit 0; ALL PROOFS CHECK. |
| `BEND_NO_TELEMETRY=1 bend authz/LAWS.bend --check-only` | Exit 1; exactly 93 TODOs found, with no parse/type error. These are intended open claims. |
| `BEND_NO_TELEMETRY=1 bend authz/check-closed.bend` | Exit 0; True for 64 case predicates. |
| Inventory | Same 93 unique names as HEAD; 80 reachable-state claims and 13 closed-input claims. |
| Readings | Rule rows 1-84 occur once in order. All law names have readings; local links resolve. |
| File split | Topic/index files remain at most 14000 bytes. |
| INTENT.md | Matches HEAD byte for byte. No author change. |
| `git diff --check` | Exit 0. |

Bend 2.0.36 ran serially, at most one process at a time. The interpreter
accepts neither --jobs nor --threads. The local-procs preflight allowed
three one-core jobs; the brief's stricter one-process limit applied.
No native build, proof, TypeScript, push, hook bypass, or subagent ran.
The selected model was GPT-6 through Codex; effort was not exposed.
These checks establish local parsing, concrete progress, and mutant rejection.
They do not prove universal claims, native behavior, or real socket timing.

Author scripts, probes, and copied mutant trees are removed before handoff.
The supplied untracked BRIEF-spec.md stays outside the commit. The worktree
and branch stay for coordinator merge because the commit is unpushed.

## Questions

None. Rule 84 answers Q41. Native sync filtering and resend behavior is
recorded as the requested adapter obligation, not an atomic sign-in feature.
