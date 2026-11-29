# The creator of a folder may restrict it: kernel amendment

Status: spec packet, revision 3, in review. No definition, law or native code has changed.
Topic: [[effect-folio-team-areas]].

Authority: [ADR 0047](../adr/0047-team-areas-and-personal-notes.md), part "Kernel amendment", and
[`authz/INTENT.md`](../../authz/INTENT.md), rules 137 to 140. The operator gave the GO on the policy on
2026-11-12. The oracle stays `kernel-proven-7` (definitions and laws frozen at `spec-frozen-9`) until the new
tags exist.

Revision 2 answered the first pass of the cross-family review of 2026-11-12 (findings F1 to F4, decisions R1 to
R5). Revision 3 answers the second pass (finding F5) with the operator's decision to amend the audit policy
(rule 140). The changes are listed in "Review record". This packet is prose: its acceptance does not freeze anything.
The formal files are written after it and get their own cross-family review.

A finding counts only with a concrete state or input: one where the transition below decides against rules 137
to 140, or one where two kernels that satisfy every law below disagree.

## Why

A member with the editor role wants a private "My notes" folder in a team area. Today only a manager can restrict
(`authz/kernel/commands.bend:88`), so a manager has to make that folder for each member.

## Previous boundary

At `spec-frozen-9`:

- `person_decision`, case `Restrict{r}`: valid when `r` is alive and is a folder or page (`node_kind >= 3`);
  permitted when `D.manages(xs, u, r)`.
- `token_decision` has no `Restrict` case; its fallback returns Forbidden.
- `evolve`, case `Restrict{r}`: nothing when `r` is already restricted; otherwise the `Restricted` fact and
  `M.manager_grant(..., actor_user, r, True{})`, which also records the earlier grant value as `RestrictGrant`
  for rule 60.
- `evolve`, case `CreateFolder{p}`: `Fact{Folder, next_id, p, 0}` and the id reservation. Nothing names the actor.
- Law `policy_needs_manager` (`authz/laws/roles-grants.bend:109`, rule 25): for a person without Manage on `r`,
  each of Restrict, Unrestrict, Publish and Unpublish fails.
- `Audits.space_entry` (`authz/kernel/audits.bend:12-23`): the audit of a space holds a Grant or Revoke only
  when its actor is a token or an instance admin, and holds no Restrict or Unrestrict at all. The independent
  projection `required_entry` in `authz/laws/intent-audits.bend` says the same, and the law
  `space_audit_contents_are_exact` makes the two equal. So a restrict or a grant by a folder manager who is not
  an admin is in the log and in no audit.
- Law `restrictor_keeps_manager` (rule 22): after an accepted `Restrict{r}` by `Person{u}`, `u` can Manage `r`.

## Transition specification

Keep every exported function and every existing encoded constructor unchanged.

### Recorded creator

A new relation `FolderCreator`. `Fact{FolderCreator, f, u, 0}` reads: person `u` created folder `f`.

- `evolve`, case `CreateFolder{p}` by actor `Person{u}`: also adds `Fact{FolderCreator, next_id, u, 0}`.
- By a `Token`, `Sync` or `SignIn` actor: no creator fact. The owner of a token is not the creator (rule 138 b).
- The fact is never rewritten. `MoveResource`, grants, restricts, unrestricts, and disabling, enabling or
  converting the person all keep it.
- It is removed in exactly two cases: the folder is deleted (with the folder's other facts), or the person is
  deleted (`DeleteUser`).
- No role, visibility, audit or directory computation reads the fact. Only the `Restrict` decision does.

Earlier folders: replay is one function over the whole log, so every `CreateFolder` event by a person yields
the fact, also events from before the amendment (rule 138 a).

### Restrict

For `Person{u}` and command `Restrict{r}`, with snapshot `xs`:

1. Validity is unchanged: `r` is alive and `node_kind(xs, r) >= 3`. Otherwise Invalid, as today.
2. Permit when `D.manages(xs, u, r)`, as today. This includes the repeat on a restricted resource, which is
   accepted and changes nothing (rule 63).
3. Otherwise permit when all of these hold (the creator clause):
   - `node_kind(xs, r) == 3`: a folder;
   - `xs` holds `Fact{FolderCreator, r, u, 0}`;
   - `r` is not restricted: `F.flag(xs, Restricted, r)` is false;
   - `r` has no live child: no `Folder` or `Page` fact with parent `r` whose node is alive. This is a fact scan,
     not a listing: a child the person cannot see counts, a deleted child does not. On a reachable tree a live
     deeper descendant always has a live direct child on its path, so direct children are enough;
   - `Auth.can(xs, Person{u}, Create, Tree.parent(xs, r))`: Create in the parent the folder has now. A permission
     the person had earlier, or has in a parent the folder left, does not count.
4. Otherwise Forbidden, as today. The existing outer masking applies to the result unchanged. A restricted
   folder that the person cannot see answers NotFound; one they can see and do not manage answers Forbidden.

`evolve` for `Restrict` is unchanged. Under the creator clause the folder is not restricted, so replay adds the
`Restricted` fact and the manager grant for `u` with its `RestrictGrant` record: rules 22, 60 and 67 work as for
a manager.

Masking and the clause: an unrestricted folder inherits its access from its parent, and the clause needs Create
in that parent, so the clause never reveals or acts on a folder the person cannot read.

`Unrestrict`, every token decision, `Publish`, `Unpublish`, grants, moves and deletes are unchanged.

### Space audit (rule 140)

`space_entry(xs, actor, cmd, space)` decides, on the snapshot before the event, whether an accepted event enters
the audit of `space`. Two changes:

- `Grant{r, who, rank}` and `Revoke{r, who}`: as today, or when the actor is `Person{u}` (any person),
  `node_kind(xs, space) == 2`, `Tree.beneath(xs, space, r)` and `node_kind(xs, r) >= 3`.
- `Restrict{r}` and `Unrestrict{r}` (new cases): when the actor is `Person{u}`, `node_kind(xs, space) == 2` and
  `Tree.beneath(xs, space, r)`. Validity already makes `r` a folder or page.

Everything else in the audit is unchanged: the entry is `AuditEntry{actor, cmd}`, one per accepted event, newest
first; routing uses the state before the event, so an entry stays with the space the resource was in then; the
reader gate of `audit` is unchanged (Audit on the space, which needs manager of the space, or an instance admin
for a deleted space). A command that the old and the new condition both cover gets one entry, because the
condition is a single boolean.

Consequences that follow from the text of rule 140 and are stated here so the review can object:

- A person's Grant or Revoke on the **space itself** stays as today: recorded only for an admin (rule 108). Rule
  140 names folders and pages. (Review point R6.)
- Publish and Unpublish stay out of the audit. Rule 140 names four commands. (Review point R7.)
- An accepted repeat that changes nothing (rule 63) writes an entry, because it is an accepted event.
- A folder manager who is not a manager of the space reads no space audit: asking for the audit of a folder
  gives no entries, since every condition needs `node_kind(space) == 2`.
- The audit is a view of the log. No stored state changes for this part, and earlier events appear at once.

### What an accepted creator restrict looks like

Exactly an Event with the predecessor state, actor `Person{u}`, command `Restrict{r}` and the supplied time: the
same event shape as a manager's restrict. No new command constructor and no new reason.

## Definition changes

| File | Intended change |
| --- | --- |
| `authz/kernel/types.bend` | Add `FolderCreator{}` to `Relation`. |
| `authz/kernel/facts.bend` | A code for `FolderCreator` in `relation_code` (the next free number). |
| `authz/kernel/replay.bend` | `CreateFolder{p}`: add the creator fact when the actor is a person. |
| `authz/kernel/mutations.bend` | The folder's creator fact goes with the folder in `prune_subtree`. |
| `authz/kernel/users.bend` | Deleting a person removes the creator facts that name them. |
| `authz/kernel/commands.bend` | `person_decision`, case `Restrict`: add the creator clause. A helper for "no live child". |
| `authz/kernel/tree.bend` | The "no live child" helper, if it fits better here. |
| `authz/kernel/audits.bend` | `space_entry`: person Grant and Revoke on a folder or page; new Restrict and Unrestrict cases. Collectors and the reader gate unchanged. |
| Every other kernel file | No change. `Kernel.bend` exports stay as they are. |

Contract encoding for the native evaluator: one new relation name in the fact encoding. No new command, reason,
answer or actor.

## Law changes

All laws are over reachable states.

### One existing law changes its text

`policy_needs_manager` (rule 25) contradicts rule 137 as it stands: an editor who created an empty folder has no
Manage on it, and the law says their Restrict fails. The amended law has the same name and two parts:

- For a person without Manage on `r`: Unrestrict, Publish and Unpublish each fail. Unchanged for these three.
- For a person without Manage on `r` for whom the creator clause does not hold in full: Restrict fails. The
  clause is the five conditions of step 3, written out in the premise, not as a call to the kernel's own helper.

This is the necessity side of rule 137. It covers a folder someone else created, a page, a folder with a live
child, a restricted folder, a creator without Create in the current parent, and a deleted creator.

### One independent projection changes

`required_entry` in `authz/laws/intent-audits.bend` gets the same two changes as `space_entry`, written
independently: it never calls the kernel's audit routing. The law `space_audit_contents_are_exact` keeps its
text and is proved against the new pair. `space_audit_reader_policy` keeps its text.

Closed cases that state an expected audit list (the `*-cases.bend` files) are evaluated again. A case whose log
holds a person's Grant, Revoke, Restrict or Unrestrict on a folder or page gets a longer expected list; each
such change is listed by name in the revision note of the formal files.

### New laws

| Name | Statement | Rules |
| --- | --- | --- |
| `creator_restricts_empty_folder` | Progress: when the five conditions hold for an active person `u` and folder `r`, `Restrict{r}` by `Person{u}` is accepted. | 137 |
| `folder_creator_exact` | For an alive folder `f`, the snapshot records creator `u` exactly when the event that allocated `f` is an accepted `CreateFolder` by `Person{u}` and no later event deleted `u`. It records none when the allocating actor is not a person, and none after `u` is deleted. A deleted folder has no creator fact. | 138 |
| `person_access_change_is_audited` | Progress: after an accepted Restrict, Unrestrict, Grant or Revoke by `Person{u}` on a folder or page beneath space `sp`, the audit that a manager of `sp` reads is one entry longer than before, and its newest entry is that actor and command. | 140 |
| `creator_gives_no_access` | Let `erase(xs)` be `xs` without every `FolderCreator` fact. For every request, action, resource and time or link context, `check` and `read_answer` computed from the snapshot equal those computed from `erase` of the snapshot. | 138 |

Notes on these:

- `folder_creator_exact` is an exact characterization on the log, so it states persistence without frame laws:
  a kernel that drops the creator on a move, a grant, a restrict, an unrestrict, or on disable, enable or
  convert, breaks it. It also breaks a kernel that keeps a creator fact for a deleted person or folder.
- `creator_gives_no_access` is noninterference of one relation for current access, including the admin-read
  classification (`Found` against `FoundByAdminRead`). It says nothing about audits: two logs with equal
  snapshots can have different audit histories, and that is correct. It excludes `apply` on purpose, because
  the `Restrict` decision must differ when the creator fact differs. `lookup` follows from the existing
  read and list agreement law. The directory, grant and group projections are inspected for direct use of the
  relation when the formal files are written; none is intended.
- Tokens: the existing actor-scope allowlist law already refuses every token command outside its list, and
  `Restrict` stays outside. No new law.

### Count

101 laws today. One changes its text, one independent projection changes, four laws are new: 105. Every one of
the 105 is proved against the amended definitions; "unchanged in text" does not mean "not proved again".

## Review record

Cross-family review, 2026-11-12, of commit `be46de97`: verdict REVISE.

| Item | Outcome in this revision |
| --- | --- |
| F1 (High): `policy_needs_manager` contradicts the progress law | The law is amended as above; the claim that all existing laws keep their text is withdrawn. |
| F2 (Medium): creator persistence not pinned | `folder_creator_exact` replaces the two one-way statements. Positive move and deletion cases added. |
| F3 (Medium): the no-role law compared histories | Replaced by `creator_gives_no_access` over the creator-erased snapshot, for `check` and `read_answer` only. |
| F4 (Low): "hides none" too broad | Corrected below. |
| R1: earlier folders | (a) Creator by replay. Recorded in rule 138 a. |
| R2: token-created folders | No creator. Recorded in rule 138 b. |
| R3: "not yet restricted" | Kept. Recorded in rule 137. |
| R4: width of the no-access law | `check` and `read_answer`, with the erasure comparison. |
| R5: lost create right | Create in the current parent, decided from current state. Recorded in rule 137. |

Second pass, 2026-11-12, of commit `6c839473`: F1 to F4 closed, R1 to R5 accepted, one new finding.

| Item | Outcome in this revision |
| --- | --- |
| F5 (Medium): K09 needs a restrict and a non-admin person's grant in the space audit; the kernel audit excludes both | Measured on the legacy React build: the audit a space manager reads is the kernel projection plus admin reads, and no native audit row is written for these commands. The operator chose to amend the kernel audit (rule 140). K09 is now kernel coverage. |

None of R1 to R5 needed the operator. F5 did, because the GO of rule 139 rested on the audit. The alternative of one command that creates a folder already restricted
was not chosen: it is a different operation from the one the operator approved.

### What the retroactive right does to an existing folder

A person can restrict an old folder they created only while it is empty and unrestricted and they can create in
its parent. No page and no subfolder is hidden by that, because there is none. The folder itself is hidden: a
member who could see its name and that it exists no longer can (rule 40). Rule 139 accepts this effect.

### The upgrade

Every instance rebuilds its stored authorization snapshot and its digest from its own accepted log, once, at
the upgrade. No request is decided with the old evaluator on a new snapshot or the reverse. The upgrade case
set holds: old folders created by a person, old folders created by a token, moved folders, deleted creators and
deleted folders.

## Failure cases

K01 to K15 are from ADR 0047. The review asked for concrete subcases; the independent case author writes all of
them as failing tests before any definition changes.

| Id | Case | Subcases the review added | Covered by |
| --- | --- | --- | --- |
| K01 | An editor cannot restrict an empty folder they created, or is not its manager afterwards | The new manager grants an outside active person a role; that person reads the folder with no space role; unrelated space members lose access; space managers keep it | `creator_restricts_empty_folder`, `restrictor_keeps_manager` |
| K02 | An editor restricts a folder that another person created | | `policy_needs_manager` |
| K03 | A creator who is not manager restricts a folder with a live child | A child the creator cannot see blocks; a deleted child does not block; a manager still restricts a folder with children | `policy_needs_manager`, `creator_restricts_empty_folder` |
| K04 | A creator who is not manager and has no Create in the parent restricts the folder | The actor is not a manager in every variant | `policy_needs_manager` |
| K05 | A creator who is not manager restricts a page | | `policy_needs_manager` |
| K06 | A token or an assistant run of the creator restricts the folder | A session-backed assistant run that creates a folder leaves no person as creator | actor-scope allowlist law; `folder_creator_exact`; native run-grant test |
| K07 | A space manager is not manager inside, or an admin read is classified wrongly | An admin without Create in the parent cannot use the clause; an admin read of the folder is `FoundByAdminRead` and audited; an admin who holds a grant reads without an entry; an agent of an admin gets no admin read | `space_manager_crosses_restriction`, `creator_gives_no_access`; native audit test (rule 112) |
| K08 | Unrestrict leaves the rule 22 grant, or inherited access does not return | No earlier direct grant; an earlier direct editor grant is restored; a grant changed after the restrict stays (rules 60, 67) | existing rule 60 and 67 laws |
| K09 | The restrict, or a grant by the new manager, is missing from the space audit | The outside grant of K01 appears; an unrestrict and a revoke appear; a repeat that changes nothing appears; an admin's grant on a folder appears once, not twice; a person's grant on the space itself by a non-admin does not appear | `space_audit_contents_are_exact`, `person_access_change_is_audited`; native rendering test |
| K10 | A folder from before the amendment, or made by a token, behaves against rule 138 | Replay of a log from before the amendment gives old person-created folders a creator and old token-created folders none; the rebuilt snapshot equals a fresh replay | `folder_creator_exact`; native upgrade test |
| K11 | A history that the amendment does not touch changes any view result | The intended changes are named: the `apply` result of a creator restrict, and the states reachable through it | the differential gate on the earlier case set |
| K12 | Native evaluator and Bend model disagree on a generated case, on either build | The generator emits creator facts, moves, deletions and token-created folders | `gate:authz` |
| K13 | A deleted creator leaves a creator fact, or anyone but a manager restricts that folder | The fact is gone after `DeleteUser`; a disabled, then enabled, creator keeps the right | `folder_creator_exact`, `policy_needs_manager` |
| K14 | A moved folder's creator right does not follow the current parent | Refused without Create in the new parent; accepted with Create in the new parent, also after losing Create in the old one | `folder_creator_exact`, `policy_needs_manager`, `creator_restricts_empty_folder` |
| K15 | A law is admitted without proof, or the gate runs against another tag | | the proof gate; `ORACLE_TAG` in `e2e/authz/gate.ts` |
| K17 | The space audit is readable by the wrong person, or loses history | A folder manager who is not a manager of the space gets no entries, also when asking for the folder's audit; after a move to another space the entry stays with the first space; changes from before the amendment appear after the upgrade | `space_audit_reader_policy`, `space_audit_contents_are_exact`; native upgrade test |
| K16 | A creator who is not manager repeats a restrict on a restricted folder | Visible folder: Forbidden. Hidden folder: NotFound. A manager's repeat is accepted and changes nothing | `policy_needs_manager`; rule 63 |

K12 alone does not find a lifecycle error that the model and the native code share; `folder_creator_exact` and
the K10, K13 and K14 cases are what pin the lifecycle.

## Review points of revision 3

The first option is the author's reading of rule 140.

**R6. A person's grant on the space itself.** Stays as rule 108: recorded only for an admin. Alternative: record
every person's Grant and Revoke on the space too; that widens rule 140 and needs the operator.

**R7. Publish and Unpublish.** Not recorded. Alternative: record them; needs the operator.

**R8. Cost of the view.** `audit` folds the whole log on each request and now keeps more entries. The formal
author times `K.audit` on a realistic log with a built binary before the freeze, as the house rule for
reference definitions asks.

## Native work, after the freeze

- `server/authz/`: the evaluator follows the frozen Bend definitions; the differential harness gets the new
  relation.
- `server/authorization/`: the snapshot gains creator facts and is rebuilt from the log at the upgrade.
- A My notes flow: create the folder and restrict it in one authorization transaction, as the member. Interface
  work comes last, React first.
- The audit wire adapter and the audit view in the interface render the new entries: a person's grant and
  revoke, a restrict and an unrestrict, with names for the actor, the grantee and the resource.
- `authz/EVALUATOR-CONTRACT.md`: a section for this amendment and the new tag names.

## Steps and their state

The review corrected the order: the prose packet is not the formalization review, and the proof target is frozen
before the proof starts. ADR 0047 lists one approval for both tags; that line of the ADR is corrected with this
work.

| Step | State |
| --- | --- |
| 1. Operator GO on the policy | Done, 2026-11-12 |
| 2. INTENT rules 137 to 140 and this packet; cross-family review of the packet | Revision 3 written; third pass pending |
| 3. Independent failing cases K01 to K17 | Started by the case author |
| 4. Formal files: Bend definitions, laws and their reading | Not started; waits for step 2 |
| 5. Cross-family review of those exact files, with the closed laws run against the definitions | Not started |
| 6. Operator approval of definitions and laws together; tag `spec-frozen-10` | Not started |
| 7. Proof of all 105 laws by another model family than the spec author; the proof gate; operator approval; tag `kernel-proven-8` | Not started |
| 8. Native port against the frozen oracle; `ORACLE_TAG` repin and gate digests | Not started |
| 9. `gate:authz` green on both builds; the upgrade rebuild checked | Not started |
| 10. My notes self-service in the interface | Not started |

The packet is written on the React build first. `authz/` is identical on both builds, so the same change goes to
`main` in its own merge request.
