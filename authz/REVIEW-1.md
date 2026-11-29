# Review 1 of the authorization spec

- Commit under review: `ecb3fdb`
- Reviewer: pane `authz-review` (Claude Opus 5.5), read-only, no subagents
- Date: 2026-10-19
- Ground truth: `authz/INTENT.md` (rules 1-43)
- Spec: `authz/Kernel.bend`, `authz/kernel/*.bend`, `authz/LAWS.bend`,
  `authz/laws/*.bend`, `authz/LAWS-READING.md`, `authz/reading/*.md`

## Verdict

**Revise.** 1 blocker, 4 major, 10 minor findings.

No degenerate kernel passes the 12 progress cases. No two laws contradict
each other. The decided kernel matches INTENT in most rules. The blocker is
a concrete existence oracle that breaks rule 40. The major findings are
laws that a degenerate kernel can satisfy, and two INTENT gaps on live
sessions and link expiry.

## What I ran

All commands ran from the worktree root, one `bend` process at a time.
Bend 2.0.36 accepts no `--jobs` or `--threads` option.

| Command | Result |
|---|---|
| `bend authz/Kernel.bend --check-only` | exit 0, `ALL PROOFS CHECK` |
| `bend authz/LAWS.bend --check-only` | exit 1, `58 TODOs found` |
| `bend authz/laws/progress-cases.bend` | exit 0, `True{}` |
| `grep -c '^law ' authz/laws/*.bend` | 58 laws, 0 duplicate names |
| Scratch proof: `def P.progress_<name>(): {==}` for all 12 progress laws | `ALL PROOFS CHECK`. A negative control (`progress_creation_case() == False{}`) fails, so `{==}` really evaluates the cases. `--verdict` did not run: Lean is not installed. |
| Scratch probe of the counterexamples below | output `[0, 2, 100, 0, 2, 100, 18, 1, 1, 0, 4, 1, 21, 1, 11]` (decoded in each finding) |

The scratch files live in a copy of the spec in the session scratchpad,
because Bend rejects an import path that contains `.herdr`. I compared the
copy with `diff -r`: it is identical. I changed no spec file.

Probe encoding: `100` = accepted, `1` = `Forbidden`, `2` = `Invalid`,
`3` = `NotFoundReason`, `10+q` = `NeedsAnswer{q}`. Fixtures come from
`laws/progress-cases.bend` (`world`, `restricted`, `shared`).

## Findings

### B1. Create commands are an existence oracle for unreadable resources (blocker)

- Where: `kernel/commands.bend:22-24`, `kernel/commands.bend:67-80`,
  `kernel/delegation.bend:82-88`
- Rule: 40
- The caller chooses the new id. `CreateSpace{id}` returns `Invalid` when
  `id` exists and is accepted when it does not. `command_resource` returns
  `None` for `CreateSpace`, so `masked` never hides the reason. For
  `CreateFolder` and `CreatePage`, `command_resource` names the parent, not
  the new id, so the same leak passes the mask when the parent is readable.
- Counterexample 1: `s = Event{world(), Person{1}, GrantCreator{User{4}}}`.
  User 4 cannot read page 30 (`check = False`, probe `0`).
  `apply(s, Person{4}, CreateSpace{30})` is `Rejected{Invalid}` (probe `2`);
  `apply(s, Person{4}, CreateSpace{31})` is accepted (probe `100`).
- Counterexample 2: in `restricted()`, user 3 is an editor on space 10 but
  cannot read page 30 below restricted folder 20 (probe `0`).
  `CreatePage{30, 10}` is `Invalid` (probe `2`); `CreatePage{31, 10}` is
  accepted (probe `100`).
- `hidden_matches_missing` covers only `read_answer`, so no law catches it.
- Required change: decide id allocation. Either the kernel allocates fresh
  ids (no caller id in create commands), or an occupied id answers the same
  as a missing parent. Then add a law: for an unreadable `hidden` and a
  missing `missing`, every command outcome on `hidden` equals the outcome on
  `missing`, including create commands that name `hidden` as the new id.

### M1. The live-session law accepts a kernel that closes every session (major)

- Where: `laws/views-sessions.bend:46-53`, `laws/support.bend:42-53`,
  `kernel/sessions.bend:10-22`
- Rule: 43
- `live_sessions_do_not_keep_lost_rights` checks only an upper bound.
  `safe_sessions(Nil{})` is `True{}`. A `refresh` that returns `Nil{}`, or
  sets every rank to `0`, satisfies the law and `progress_revocation`.
  Such a kernel closes every live-editing session on every unrelated change.
- Required change: add a lower bound. For example, after an accepted
  command, the refreshed list has the same length and requests, and each
  rank equals `recheck(new state, request at now, resource)`.

### M2. A session opened by a share link survives the link's expiry (major)

- Where: `kernel/sessions.bend:21-22`, `kernel/anonymous.bend:23-26`
- Rules: 37, 42, 43
- `apply_live` is the only path that refreshes sessions, and it runs only
  for a command. Nothing re-checks a session when time passes.
- Counterexample: in `shared()`, link 70 has deadline 10. An anonymous
  session on page 30 opened at time 9 has rank 1
  (`recheck` at 9 = `1`, probe). At time 11, `recheck` gives `0`
  (probe), but no kernel operation changes the session until some other
  accepted command arrives. The session keeps read access for an unbounded
  time after "the link gives nothing" (rule 37).
- Q7 asks about the deadline boundary and the clock, not about this.
- Required change: add a time-step operation (for example
  `tick(state, now, sessions)`) that refreshes sessions, or state that a
  session expires at its link deadline. Add a law that a session that
  presents an expired link has rank 0 after the time step. Ask the operator
  if INTENT 43 includes expiry as a change.

### M3. No law requires an authorized command to succeed (major)

- Where: `laws/roles-grants.bend:83-110`, `laws/subjects-groups.bend:66-82`,
  `laws/anonymous-links.bend`, `laws/admin.bend:37-46`
- Rules: 8, 17, 24, 25, 28, 36
- Almost every command law is "only if": without authority, the command
  fails. The only universal "if" law is `everyone_space_creator`. The 12
  progress cases show success for one fixed history each.
- Counterexample: a kernel that rejects every `Grant` whose target is a
  group, except on space 10 in `world()`, passes all 58 laws. So does a
  kernel that rejects `Restrict` on every page, or `AddMember` by a group
  manager for every user except user 4.
- Required change: add universal "if" laws for the decided paths:
  - A manager's valid, non-conflicting `Grant` or `Revoke` is accepted.
  - A manager's `Restrict`, `Unrestrict`, `Publish` and `Unpublish` on a
    valid target are accepted.
  - An editor's `CreateLink` with a fresh link id on a folder or page is
    accepted.
  - A group manager's valid, acyclic `AddMember` and `RemoveMember` on a
    local group are accepted.
  - Sync's valid, acyclic membership change on a synced group is accepted.
  - The admin recovery cases in `recover` are accepted.

### M4. The lookup and read-answer laws accept degenerate views (major)

- Where: `laws/views-sessions.bend:10-31`
- Rules: 40, 41
- `lookup_check_agreement` constrains only ids that are below `within` and
  of the asked type. A `lookup` that also lists readable resources outside
  `within`, or of another type, or that lists an id twice, passes the law.
  The reading in `reading/views-sessions.md:18` says that lookup returns no
  duplicate ids; no law states it.
- `hidden_matches_missing` only says that hidden and missing answer the
  same. A `read_answer` that always returns `NotFound` passes it.
- Required change: add `listed(lookup(...), r) -> beneath(within, r) &&
  node_kind(r) == type_code(kind)`, a no-duplicates law, and
  `check(Read, r) -> read_answer(r) == Found`.

### m1. Grant attempts tell a non-manager which explicit grants exist (minor)

- Where: `kernel/delegation.bend:49`
- Rules: 24, 40 (resources only); INTENT does not decide grant visibility
- `conflicting_grant` runs before `require(manages(...))`. Any reader of the
  resource can probe for explicit grants.
- Counterexample: in `world()`, editor 3 sends `Grant{10, User{2}, 3}`:
  `NeedsAnswer{8}` (probe `18`), because user 2 holds manager on 10.
  `Grant{10, User{4}, 3}` gives `Forbidden` (probe `1`).
- Required change: check authority before Q8, or add a Question on who may
  see grants.

### m2. Unrestrict keeps the restrictor's implicit manager grant (minor)

- Where: `kernel/replay.bend:43-44`
- Rule: 22; INTENT does not decide
- `Restrict` adds `GrantUser{r, actor, manager}`. `Unrestrict` keeps it.
  After unrestrict, that grant inherits downward like any other grant.
- Counterexample: in `world()`, space manager 2 restricts folder 20, then
  unrestricts it. Admin 1 then revokes user 2's manager grant on space 10.
  User 2 still has role 4 on page 30 (probe `4`).
- Required change: add a Question. Until the operator answers, the reading
  must say that this grant outlives the restriction.

### m3. Token decisions forbid two actions without a Question (minor)

- Where: `kernel/commands.bend:45-52`
- Rules: 9, 30, 33
- `token_decision` answers `Forbidden` for `CreateSpace` and for
  `AddMember` and `RemoveMember`. Rule 33 forbids grant, revoke, restrict,
  unrestrict, publish and instance-admin acts. Rule 30 gives space creation
  to users, not only admins. Group membership is not in rule 33.
- Counterexample: owner 2 manages local group 40. `apply(..., Token{90},
  AddMember{40, User{4}})` is `Forbidden` (probe `1`), not `NeedsAnswer`.
- Required change: answer `NeedsAnswer` with a new Question, or record the
  decision in INTENT.

### m4. The `actor_user` sentinel `0` is also a valid user id (minor)

- Where: `kernel/replay.bend:6-10`, `kernel/replay.bend:43`,
  `kernel/replay.bend:49`, `kernel/replay.bend:12-15`
- Rule: 22, 30
- `actor_user` maps `Token` and `Sync` to `0`. Genesis accepts `0` in the
  directory. `Restrict` and `CreateSpace` by a non-person would grant
  manager to user 0. Today `reachable` prevents this, because tokens and
  sync cannot restrict or create spaces. An answer to Q4 or Q11 can open it.
- Required change: reject `0` as a user id in genesis, or make
  `actor_user` return `Maybe`.

### m5. Two laws rest on premises that no reachable state satisfies (minor)

- Where: `laws/anonymous-links.bend:69-77`, `laws/admin.bend:31-34`,
  `kernel/commands.bend:21`, `kernel/commands.bend:30-34`,
  `kernel/commands.bend:51`
- Rules: 29, 38
- `RevokeLink` is `NeedsAnswer{1}` for every actor, and genesis cannot seed
  `LinkRevoked`. So `revoked_link_grants_nothing` is vacuous. The reading
  says this (`LAWS-READING.md:107-108`).
- `active_admin_always_exists` holds only because every admin and
  user-status change except last-admin removal is pending (Q3). The law
  adds no evidence for rule 29 yet. The reading does not say this.
- Required change: none before Q1 and Q3. After the answers, add a progress
  case that removes a non-last admin, and one that revokes a link.

### m6. Law comments name the wrong rule (minor)

- Where: the comment above each of these laws belongs to the law before it
  (or to the first law of the next file):
  - `laws/roles-grants.bend:82` (R20, above `revoke_needs_manager`)
  - `laws/tree-restrictions.bend:18` (R12 and R18, above `restriction_cuts_above`)
  - `laws/admin.bend:20` (R24, above `recovery_is_audited`)
  - `laws/agents.bend:22` (R4, above `one_agent_owner`)
  - `laws/agents.bend:30` (R10, above `agent_scope_limits`)
  - `laws/anonymous-links.bend:18` (R11, above `publication_reads_subtree`)
  - orphan comments at file ends: `laws/support.bend:55`,
    `laws/subjects-groups.bend:84`, `laws/roles-grants.bend:112`,
    `laws/tree-restrictions.bend:50`, `laws/admin.bend:48`,
    `laws/views-sessions.bend:55`, `kernel/reachability.bend:16`,
    `kernel/roles.bend:29`, `kernel/sessions.bend:24-25`,
    `kernel/commands.bend:101-102`
- Rule: none (readability). The split moved each comment one law down.
- Required change: move each comment to its law.

### m7. `recovery_is_audited` covers only admin self-grants (minor)

- Where: `laws/admin.bend:21-29`
- Rule: 28
- The law quantifies over `Grant{space, User{u}, rank}` by admin `u`.
  Rule 28 also audits "appoint space managers" (a grant to another user)
  and space creation. `audit_events` logs both (`kernel/views.bend:78-100`),
  but no law states it. The law also holds for any target, not only a
  space, because `audit_target` matches `space == r`.
- Required change: widen the law to every accepted admin `Grant` and
  `CreateSpace` whose target is in the space.

### m8. No law states that a disabled person's commands fail (minor)

- Where: `laws/subjects-groups.bend:9-18`, `reading/subjects-groups.md:27`
- Rule: 3
- `disabled_user` covers `check` only. The reading says the user "cannot
  perform any action". I traced every `person_decision` branch: each one
  needs `active` through `manages`, `private_role`, `admin` or
  `creates_space`, or is pending. So the kernel is correct; the law is
  narrower than the reading.
- Required change: add a law that `apply(s, Person{u}, cmd)` is rejected
  for every `cmd` when `u` is not active, or narrow the reading.

### m9. Check and apply use two paths for the same authority without a law (minor)

- Where: `kernel/views.bend:29-35`, `kernel/commands.bend:20-24`,
  `kernel/commands.bend:47-48`
- Rules: 16, 36
- `check(Create)` and `check(Share)` use `role`. `CreateFolder`,
  `CreatePage` and `CreateLink` use `private_role` or `agent_private`. I
  traced both: they agree for decided cases. No law ties them, so a later
  edit to one can drift. Where apply is pending, they disagree by design:
  agent 90 passes `check(Share, 20)` (probe `1`) while `CreateLink` by
  `Token{90}` is `NeedsAnswer{11}` (probe `21`).
- Required change: add a law that an accepted create or link command
  implies the matching `check`.

### m10. Reading wording says "older" where the rule is structural (minor)

- Where: `reading/agents-public.md:12`
- Rule: 35
- "A restriction stops older publications" reads as time. `public_path`
  stops at a restriction between the resource and a publication above it,
  whatever the order of events.
- Required change: say "publications above it".

## Checked areas with no finding

1. **Degenerate kernel.** The 12 progress cases close by `{==}`. They rule
   out a kernel that rejects every command, grants nothing, or grants
   everything (each case has positive and negative checks). M1, M3 and M4
   list the remaining partial degeneracies.
2. **Commands that change records they do not name.** I read every
   `evolve` branch (`kernel/replay.bend:39-70`). The only implicit effects
   are the restrictor grant (rule 22), the creator grant (rule 30), the link
   creator tuple, and `DeleteUser` removing `Admin` and `KnownUser`. Each is
   in the reading. `Facts.put` and `Facts.remove` touch only the exact tuple.
   `CreateAgent` appends without a duplicate check, but it is pending (Q4).
3. **Premises and comment-only helpers.** Every helper that a law uses is
   code. Premises are reachable except the two in m5. `disabled_user` and
   `disabled_owner` are reachable through seed `KnownUser` without `Active`
   (user 5 in `initial()`).
4. **Contradictions.** I paired the laws that share a command or a view:
   `grant_inherits` with `restriction_cuts_above` (link_path forbids a
   barrier strictly between), `restriction_cuts_above` with
   `space_manager_crosses_restriction` (premise excludes space managers),
   `everyone_space_creator` with `agent_cannot_administer` (person vs token),
   `ordered_roles` with `Audit` (roles never exceed 4, so `==` and `>=`
   agree), and the malformed inputs (rank 0 or above 4, member `Agent`,
   grant on resource 0, group 0). No pair conflicts.
5. **Fuel bounds.** `group_walk` visits each group at most once and the
   number of groups is at most one plus the number of `MemberGroup` tuples,
   so the fuel `1 + length` suffices. Tree walks cannot cycle in reachable
   states because `new_node` needs a fresh id and a live parent.
6. **Masking.** For every command that names a resource, a rejection on an
   unreadable resource becomes `NotFoundReason`, which equals the answer for
   a missing resource. B1 is the only gap.

## Intent the spec does not decide (beyond Q1-Q12)

These need new Questions:

- **Q13 (M2):** Does link expiry close a live session at the deadline?
- **Q14 (B1):** Who allocates resource and link ids?
- **Q15 (m1):** Who may learn which grants exist on a resource?
- **Q16 (m2):** Does `Unrestrict` remove the restrictor's implicit grant?
- **Q17 (m3):** May an agent create a space or change members of a group
  that its owner manages?
- **Q18:** May an agent present a share link? `agent_role` passes the link
  to the owner's role (`kernel/agents.bend:22`); INTENT is silent.

Q2 already covers moves. Q5 already covers group-manager removal and
revocation of the space-creator permission.

## Required changes

1. B1: remove the create-id existence oracle and add the command-masking law.
2. M1: add the lower-bound session law.
3. M2: add a time-step re-check, or record the operator's answer to Q13.
4. M3: add the "if" laws for every decided command path.
5. M4: add the lookup containment, no-duplicates and found-answer laws.
6. Add Q13-Q18 to the Questions table.
7. m1-m10: fix or record each, as listed.

## Coverage

| Rule | Checked | Where |
|---|---|---|
| 1 | yes | `Subject`, `role` (group requests give 0, Q6) |
| 2 | yes | outside the model; genesis directory only |
| 3 | yes | `active`, `user_role`, `agent_private`; m8 |
| 4 | yes | `group_walk`, fuel bound |
| 5 | yes | `member_cycle`, local and sync paths |
| 6 | yes | `group_hit`, `membership` |
| 7 | yes | `membership`, `sync_decision` |
| 8 | yes | `person_decision`; M3 |
| 9 | yes | `seed_valid`, `agent_role`; m3 |
| 10 | yes | `public_role`; Q18 |
| 11 | yes | `new_node`; moves under Q2 |
| 12 | yes | `direct`, `inherited` |
| 13 | yes | `needed`, `ordered_roles` |
| 14 | yes | `needed` |
| 15 | yes | `needed` |
| 16 | yes | `needed`, create commands; m9 |
| 17 | yes | `needed`, `person_decision` |
| 18 | yes | `inherited`, group grants |
| 19 | yes | `inherited` max, `progress_lower_grant` |
| 20 | yes | `inherited` stop, `restriction_cuts_above` |
| 21 | yes | `private_role` space override |
| 22 | yes | `evolve` Restrict; m2 |
| 23 | yes | `private_role` ignores `Admin` |
| 24 | yes | `grant_decision`, `recover`; m1, M3 |
| 25 | yes | `person_decision` |
| 26 | yes | no guard; `progress_recovery` |
| 27 | yes | `admin_is_not_content_access` |
| 28 | yes | `recover`, `audit_events`, `audit`; m7 |
| 29 | yes | `unresolved_admin`; m5 |
| 30 | yes | `creates_space`, `creator_groups`; m3 |
| 31 | yes | `scope_match` |
| 32 | yes | `agent_role` min |
| 33 | yes | editor cap, `token_decision` |
| 34 | yes | replay per request |
| 35 | yes | `public_path`; m10 |
| 36 | yes | `link_path`, `CreateLink` |
| 37 | yes | `unexpired`; M2 |
| 38 | yes | `link_creator_role`; m5 |
| 39 | yes | `public_role` viewer cap |
| 40 | yes | `read_answer`, `masked`; B1, M4 |
| 41 | yes | `lookup`; M4 |
| 42 | yes | replay per request |
| 43 | yes | `apply_live`, `refresh`; M1, M2 |
