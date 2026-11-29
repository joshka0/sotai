# Authorization spec revision 4

This revision applies REVIEW-3 and INTENT rules 75-78 from `6d59b90`.
Rule 79 records the operator's Q36 clarification during this revision.
It has **91 unique open laws**, **45 closed case predicates**, and **no
remaining Questions**. The spec remains a draft, with no proofs.

## Required changes and findings

| Required change | Findings | Handling |
|---|---|---|
| Exact audit contents | MA1 | Replace inclusion-only growth with `space_audit_contents_are_exact`; add `agent_audit_contents_are_exact`. Independent intent histories require empty genesis, exact original actor/command payloads, newest-first order, and exclusion of every unrelated event. They call no kernel audit routing or collector. Public reader laws remain. |
| Editor move/delete progress | MA2 | Add `editor_safe_move_succeeds` and `authorized_deletion_succeeds`. Move uses a sufficient neutral-parent-chain condition, not `Exposure.widens`. Delete scans structural subtree facts, not `authority.all_below`. Closed cases use non-manager editor 3. The deletion claim also covers manager/admin space deletion. |
| Record four operator answers | mn1-mn4 | Rule 75 retains independent session rights after link expiry/revoke. Rule 76 gives publication viewer outside live agents' ceilings. Rule 77 allocates agent ids and hides foreign/missing command targets and recipients. Rule 78 ignores agent-only move gains and uses ordinary Forbidden without reader details. Existing claims are extended; agent-target privacy has one new claim. |
| One server move clock | mn5 | `apply(state, actor, command, now)` takes trusted server time. `MoveResource` has only item/destination. Event records that decision time. Reachability checks it; apply_live passes its own now to both decision and refresh. Commands cannot carry a second time. Transition claims quantify the server time. |
| Correct the readings | mn6 | Audit reading now names exact inclusion/exclusion and payload contracts. State reading lists agent_audit, group_names, group_info, and reachable. Rule 68 alone grants signed-in manager metadata; rule 72 covers audit readers. Other readings reflect time, allocation, fallback, and move policy changes. |
| Complete progress and independent premises | mn7 | Existing group/creator progress now includes admin local-group creation, sync group creation, and sync rename. Account progress includes sync disable of a non-last-admin synced user. Space-delete progress joins the new delete claim. Independent intent predicates replace command-policy preconditions for ceilings, recipients, member validity/cycles, whole-instance editor eligibility, creator authority, and last-admin status. |

## Operator answers

| Rule / Question | Result |
|---|---|
| 75 / Q32 | Session recheck equals the subject's current effective role. A dead link contributes zero; independent access remains. Closure requires role zero. |
| 76 / Q33 | Live agents receive publication viewer outside their ceiling. Current owner enablement and agent revocation gates remain. Groups still do not request. |
| 77 / Q34 | CreateAgent has no id argument. The server chooses a fresh id in a separate namespace. Owner records and permanent revocation markers prevent reuse, including after user deletion. Foreign and missing edit/revoke return NotFound to non-admin non-owners. Grant/revoke recipients get the same privacy after resource authority checks. |
| 78 / Q35 | Move widening compares users/anonymous and their recorded link contexts. A gain by an agent alone does not require manager. Widening denial is ordinary Forbidden and returns no reader identity or grant details. |
| 79 / Q36 | Operator chose command and recipient privacy only. Authorized grant lists and space audits keep agent ids. No redaction is added. |

Rule 75 supersedes the unconditional closure reading of rule 58. Rule 76
extends the public viewer exception to the agent allowance bound. Rule 78
narrows the gained-requester premise of the move-safety law. Rule 79 resolves
the scope of rule 77 without changing grant-list or audit reader policies.
No unresolved contradiction remains.

## Law count and shape

The count rises from 87 to **91**, below the 95-law ceiling.
The former `required_actions_enter_space_audit` becomes the exact space
history law. Four declarations are added for required independent constraints:
exact agent history, safe editor move progress, authorized delete progress,
and hidden/missing agent commands. All other changes extend existing claims.
Publication progress is generalized instead of adding another law.
Group creation/rename, sync disable, agent allocation, and session fallback
reuse their existing progress or permission claims. No closed law is added.

`intent-audits.bend` defines expected histories from intent.
`intent-predicates.bend` defines policy premises without command helpers.
`move-progress.bend` supplies independent sufficient progress conditions.
Each law name stays unique. Topic files stay below about 3500 tokens at
bytes/4; `Kernel.bend` and `LAWS.bend` remain small import entry modules.

## Verification

Seven round-4 closed histories were written before the kernel changes.
Their combined result was `False{}`, exit 0, on the reviewed kernel.
REVIEW-3 reports that these editor commands already work; their missing
progress constraint is the defect. After the changes, the seven return `True{}`, exit 0.
All earlier histories now use timestamped events and server agent ids.

| Check | Result |
|---|---|
| `BEND_NO_TELEMETRY=1 bend authz/Kernel.bend --check-only` | Exit 0; `ALL PROOFS CHECK`. |
| `BEND_NO_TELEMETRY=1 bend authz/LAWS.bend --check-only` | Exit 1; exactly `91 TODOs found`, with no parse/type error. These are intended open claims. |
| `BEND_NO_TELEMETRY=1 bend authz/check-closed.bend` | Exit 0; `True{}` for 45 predicates. |
| `BEND_NO_TELEMETRY=1 bend authz/laws/round4-cases.bend` | Exit 0; `True{}` for the seven new predicates. |
| Inventory | 91 unique laws; 78 state claims have reachable-state premises; 13 claims have closed inputs. |
| Readings | All 79 rules map to definitions/claims. All 91 law names have topic readings. |
| `git diff --check` | Exit 0. |

Bend 2.0.36 runs serially on this Mac. The interpreter accepts neither
`--jobs` nor `--threads`. `local-procs load` permits one one-core job.
No native build, TypeScript, proof, push, hook bypass, or subagent runs.
The selected model is GPT-6 through Codex; effort is not exposed.
These are local model checks. They do not prove universal claims, native
behavior, or real socket scheduling. Native ids remain opaque and native
code must schedule refresh at every pending link deadline.

The supplied untracked BRIEF-spec.md remains outside the commit.
The worktree and branch remain for coordinator merge. Temporary author
scripts are removed before handoff.

## Questions

None. INTENT rules 75-79 answer Q32-Q36.
