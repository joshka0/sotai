# Entra sync model and ADR 0028

## Result

The model now excludes Microsoft-linked local accounts from Entra sync.
ADR 0028 and the current product code agree. This change repairs model drift.
No product code changes. Independent formal review remains pending.

Source head and new sync commit: `942e15e5b2ea001a781f5ee4a7661f169f9886ab`.
Previous sync commit: `5a990a8c11b0257052d3c5e3e31626b9012c910c`.

## Governing decisions

| Record | Requirement preserved |
| --- | --- |
| `docs/adr/0028-entra-sync-pulls-from-graph.md:28` | A Microsoft-linked password account stays local: no join or synced-group membership. |
| ADR 0028, lines 24–27 and 29 | Keep the run lock, generation fence, full digest, hold, awaited cleanup and account reread. |
| `docs/adr/0043-entra-group-memberships-at-first-sign-in.md:25`–32 | Only a plain first Microsoft sign-in that creates a synced user starts the membership step. Links skip it. |
| ADR 0043, lines 33–44 | Read generation before Graph; fence each add; add only the person's account. |
| `d77368fe116de61322b77be774385d94fbda8518` | Product repair intentionally excludes links during planning and apply. |
| `218d4eff0c1c31296c09b0a9536094e65a45a0ba` | Preserve the independent stale-add ghost, per-add fence and existing group bounds. |

No `decided:` tag appears in the current Entra protocol functions.
Their comments name the ADRs above. No decision record changes.

## Model changes

- `st.synced` records live synced users separately from Microsoft bindings in `st.accts`.
- Initial synced users, successful conversions, provisions and plain first sign-ins enter `st.synced`.
- User removal clears that user's synced status. Creating or linking a local user does not set it.
- `InitSt` moves unchanged from `EntraSync.tla` into its existing parent module, `EntraPlan.tla`.
- `KUser` still finds any live Microsoft binding, including a link. Sign-in and `JoinA` retain that reread.
- `SyncUser` finds only synced bindings. `Linked` identifies a live bound local account.
- `PlanItems` omits linked accounts from joins and all other user commands.
- `Synced`, `KMembers`, `GroupItems` and `MissedLeavers` use synced-user status instead of treating every binding as synced.
- `GroupItems` omits linked oids from `willExist`, as the planner does.
- `Resolve` rereads current account status and omits a local link made after planning.
- `ApplyOne` keeps its existing `Resolve` call. Its membership result now excludes linked locals.
- `JoinB` still reuses a bound winner without writes. Successful provision and conversion set synced status.
- `SigninEnd` ends a successful link at `done`. Only a successful plain first sign-in starts `SigninGen`.
- `LinkedAccountsExcluded` independently requires each group's members to belong to `st.synced`.
- `MembersMatchGraph` and every other existing property definition remain unchanged.

All 26 existing configurations retain every original constant value and property check.
This includes all seven passing instances and all 19 original mutants.
The four group instances also check `LinkedAccountsExcluded`.
The new `ExcludeLinked = TRUE` constant controls apply-time resolution only.
`IncludeLinked` sets it false to restore the faulty resolution.
`Links` remains meaningful: it enables linking in `Groups`, `Groups2` and `GroupsOids`.
It does not start the membership step or grant group access. No dead switch remains.

## Source mapping

| Model operation | Current source |
| --- | --- |
| Separate `synced` status from bindings | `server/entraSync/known.ts:24`–26, 42–52: synced users and `Known.linked` are distinct. |
| `PlanItems` excludes a known link | `server/entraSync/plan.ts:96`–111: report `linked_local_account`, then continue without a join. |
| `GroupItems` excludes a known link | `server/entraSync/plan.ts:129`–142: `willExist` contains synced bindings and planned joins only. |
| `Resolve` excludes a new link | `server/entraSync/apply.ts:28`–53: resolve under the item transaction, omit local accounts. |
| Bound `JoinB` changes nothing | `server/entraSync/apply.ts:85`–91 and `server/authorization/syncUsers.ts:89`–101. |
| Conversion and provision set synced status | `server/authorization/syncUsers.ts:41`–70: apply `ProvisionUser` or `ConvertUser`. |
| A link skips membership work | `server/entraSync/signinGroups.ts:40`–53: require `createdUser.synced`. |
| Link eligibility | `server/auth/signupPolicy.ts:101`–119 and `server/authorization/microsoftLink.pure.ts:34`–51. |
| Per-item fence and user-before-group order | `server/entraSync/apply.ts:76`–80, `server/entraSync/run.ts:86`–108, `server/entraSync/plan.ts:159`. |
| Link refusal reported once | `server/entraSync/run.ts:84`, 104–105: deduplicate `done.linked`. Reporting counts remain outside modeled state. |
| Post-commit sign-in work | `server/auth/http.ts:111`–118: group and email-proof reads run alongside each other after COMMIT. |

The source guard adds the linked-account filters, bound-join no-op and first-sign-in synced guard.
It refreshes three stale statements: the `applyInside` call, generation assignment, and `applyItem` call.
Both calls now carry the email-proof batch. The generation assignment uses the existing outer variable.
Coverage adds the extracted Microsoft provider, link policy and decision, and authorization state loader.
Those implementations were read before rebinding.
Email-proof state remains outside this model. Its reads and publications do not change modeled user/group membership.

The complete 25-file source review since the previous sync is in `tla/rebind-4ba459df-review.md`, “Entra review”.
There are no further covered-source differences between that review's `4ba459df` and source head `942e15e5b`.
The current known, plan, apply, run and first-sign-in paths were read again for this change.
Source history includes `d77368fe1`, `ed3d4634b`, `7b7479d4f`, `f9cf6c44b` and the formatting/rename commits.

## Checks

| Run | Exit | Instances | Witnesses | Mutants | Source binding |
| --- | ---: | --- | --- | --- | --- |
| Base `check.sh` | 2 | 7/7 pass | None existed | 19/19 caught | Stops at stale `return applyInside(item);`. |
| Updated `check.sh witnesses` | 0 | Not run | 1/1 found | Not run | Not run in this mode. |
| Updated `check.sh mutants` | 0 | Not run | Not run | 20/20 caught | Not run in this mode. |
| Final `check.sh` | 0 | 7/7 pass | 1/1 found | 20/20 caught | Code values match; `in sync with 942e15e5b2ea001a781f5ee4a7661f169f9886ab`. |

| Instance | Base distinct states | Final distinct states |
| --- | ---: | ---: |
| `Fence.cfg` | 86,010 | 86,010 |
| `Groups.cfg` | 3,774,134 | 2,194,144 |
| `Groups2.cfg` | 520,294 | 326,810 |
| `GroupsFence.cfg` | 81,568 | 81,568 |
| `GroupsOids.cfg` | 829,034 | 585,804 |
| `Held.cfg` | 221,944 | 221,944 |
| `Main.cfg` | 5,880,696 | 5,880,696 |

`bash -n` and `git diff --check` also exit 0.
The source-only smoke check exits 0 after refreshing the three stale statements.
Raw inputs, logs and recorded exits remain under `$HOME/.local/state/gull-entra-model-adr0028/{baseline,final}`.
Committed trace excerpts omit machine paths; the complete logs remain in that evidence directory.
Live GitLab `main` advanced to `2480acabdc90134a1c3ae9830d88d183a0ee0192` during the run.
Its only added file difference is `scripts/rename-sotai.py`; no covered Entra source changed.


Exact commands, run one TLC job at a time with the existing two workers:

```sh
bash tla/entra-sync/check.sh
bash tla/entra-sync/check.sh witnesses
bash tla/entra-sync/check.sh mutants
bash -n tla/entra-sync/check.sh
git diff --check
```

TLC uses the existing pinned `tla2tools.jar` 1.7.4 and its unchanged SHA-256 check.
No package install was needed. Existing configuration bounds and property definitions were compared against the source head.

## Linked-account witness

`witnesses/LinkedSkipped.cfg` uses the unchanged bounds of `GroupsOids.cfg`.
The checker must find `LinkedSkippedWitness` by violating its negation, `NoLinkedSkippedWitness`.
A pass without this trace is an error. The pilot reached this state in 13 states.
The complete state sequence is in `witnesses/LinkedSkipped.trace.txt`.
The tool preamble and search statistics are omitted from the committed excerpt.

| State | Action | Result |
| --- | --- | --- |
| 1 | Initial | `a` and `b` are enabled Graph members of `g`. `b` has local user `ub`; neither oid is bound. |
| 2–5 | Start, lock, generation, Graph read | Run `r1` reads both group members. |
| 6–7 | `SigninStart`, `SigninEnd` | Link `b` to `ub`; `ub` stays local. The sign-in ends without membership work. |
| 8 | `PlanRun` | Plan only `provision(a)` and `setMembers(g, {a})`. There is no user item for `b`. |
| 9–10 | `JoinA`, `JoinB` | Provision `a` as `ua`, and mark `ua` synced. |
| 11 | `OtherItem` | Set `g` to `{ua}`. Linked local `ub` is excluded. |
| 12–13 | `EndApply`, `SaveRun` | Run ends `ok`; both Graph members remain assigned. Only the normal member is synced. |

## Planted fault

`mutants/IncludeLinked.cfg` changes only `ExcludeLinked` to false.
The counterexample is in `mutants/IncludeLinked.trace.txt`.
A run plans conversion and membership for unbound local account `a`.
The person links before apply. `JoinA` rereads the binding; `JoinB` leaves the account local.
Faulty `Resolve` then inserts `ua` into `g` although `st.synced = {}`.
`LinkedAccountsExcluded` fails at state 11.
This property reads `st.synced` directly, so a fault shared by `Resolve` and `MembersMatchGraph` cannot hide it.
All 19 original mutants remain in the checker.

## Commit-hook correction

The first commit attempt failed the existing 5,000-token growth gate.
`EntraSync.tla` already exceeded the limit and grew slightly; both captured traces also exceeded it.
The parent approved moving the pure `InitSt` helper unchanged into `EntraPlan.tla`, which `EntraSync` already extends.
The parent also approved marking only the two TLC-generated trace files as `linguist-generated` in `.gitattributes`.
No hand-authored model file is marked generated. No hook is bypassed.
The complete checker exits 0 after the move: all seven instance state counts match the earlier passing run.
The witness is found, all 20 mutants are caught, code values match, and the source is in sync.
Both committed trace excerpts come from this final rerun.

## Limits and reviewer questions

This is bounded TLA+ verification with source statements and a reviewed source diff.
The planted fault changes the model, not a built product artifact.
No native trace replay, product E2E gate, database test, browser check or deployment ran.
No product defect, unbounded proof or liveness guarantee is claimed.
The existing model has no fairness. Its group-healing property remains conditional safety.
Refusal counts, passwords, sessions, personal grants and email-proof state remain outside modeled state.
Initial groups still exist and start empty. Group creation, rename, deletion and legacy invalid memberships remain outside scope.
The existing user/group bounds, Graph/admin budgets, lock-loss schedules, and mutant expectations remain intact.

Questions for the independent reviewer, before approval:

- Does the separate synced-user set match the kernel status at initialization, conversion, provision, sign-in and removal?
- Do the plan-time filter and apply-time reread exclude exactly the linked local accounts that ADR 0028 names?
- Does ending a successful link before `SigninGen` match ADR 0043 and `firstSignIn`?
- Does the independent invariant catch the apply-time fault without depending on the same resolver?
- Do the mixed-member witness and stated limits support the bounded claim without implying native acceptance?
