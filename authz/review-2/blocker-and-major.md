# Review 2: blocker and major findings

[Review 2 index](../REVIEW-2.md)

## B1. Agent ceiling scopes are an existence oracle for hidden resources (blocker)

- Where: `kernel/lifecycle.bend:34-35`, `kernel/delegation.bend:81-89`,
  `kernel/commands.bend:63-77`, `laws/privacy-commands.bend:10-22`
- Rules: 40, 48, 65
- `CreateAgent` and `EditAgent` validate each scope root with
  `scopes_valid`: the root must be a live space or folder. The check does
  not ask whether the owner can see the root. `command_targets` returns
  `Nil` for both commands, so `masked` never hides the reason.
- Counterexample (probe `n1`, output `[0, 100, 2, 2, 0, 100, 2]`):
  1. In `restricted()`, user 3 cannot read folder 2 (`0`).
  2. `CreateAgent{95, viewer, Some{[2]}}` by user 3 is accepted (`100`).
  3. The same command with scope `[3]` (a page) or `[77]` (missing) is
     `Invalid` (`2`, `2`).
  4. In `world()`, user 4 cannot see space 1 (`0`), but a scope `[1]` is
     accepted (`100`) and a scope `[78]` is `Invalid` (`2`).
- So any active user can find which ids are live spaces or folders,
  including spaces that rule 65 hides from non-admins.
- `hidden_and_missing_command_outcomes_agree` cannot catch this, because
  its `Attempt` type has no agent command. `rejected_content_command_is_not_found`
  uses the kernel's own `command_targets`, so it inherits the gap.
- Required change: treat a scope root that the owner cannot see as
  missing (same outcome), or add the scope roots to `command_targets`.
  Add agent create and edit with a scope root to `Attempt` so that the
  hidden/missing law covers them.

## M1. Unrestrict deletes a manager grant that existed before the restrict (major)

- Where: `kernel/mutations.bend:16-29`, `kernel/replay.bend:67-68`,
  `laws/transition-effects.bend:34-42`, `reading/tree-roles.md:20-23`
- Rule: 60
- `Restrict` always records `RestrictGrant{r, u}`, also when `u` already
  held a direct manager grant on `r`. `Unrestrict` then removes `u`'s
  grant. Rule 60 removes only "the manager grant that the matching
  restrict added".
- Counterexample (probe `n2`, output `[1, 4, 0, 1, 0, 1, 3, 0]`):
  1. In `world()`, user 2 grants user 3 manager on folder 2 (value `4`).
  2. User 3 restricts folder 2, then unrestricts it. The history is
     reachable (`1`).
  3. User 3's grant on folder 2 is now `0`. User 3 had `Manage` on
     folder 2 before (`1`) and has lost it (`0`).
- Second case in the same probe: space manager 2 holds a direct editor
  grant (`3`) on folder 2, restricts, and unrestricts. The editor grant is
  gone (`0`). INTENT does not say whether unrestrict restores the lower
  role that the restrict raised.
- The law `unrestrict_removes_only_unchanged_implicit_grant` states the
  defective behavior, so the law must change too. A same-value regrant
  after the restrict also keeps the origin (`reading/tree-roles.md:22`),
  so unrestrict removes an explicit regrant. The reading calls the tracked
  grant "implicit", which hides both cases.
- Required change: record `RestrictGrant` only when the restrict creates
  the grant. Ask the operator (new Question) what unrestrict does when the
  restrict raised a lower direct grant, and whether a same-value regrant
  counts as a change. Then restate the law and the reading.

## M2. The space directory gives manager grant tuples to every reader (major)

- Where: `kernel/space-directory.bend:9-23`, `kernel/views.bend:42-45`,
  `laws/views-sessions.bend:54-63`, `reading/views-sessions.md:23-29`
- Rules: 59, 65; `AGENTS.md` invariant on anonymous callers
- Rule 59: "Only managers of a resource and instance admins can list its
  grants." Rule 65 gives the manager list to admins. `space_directory`
  returns the direct manager `GrantUser`/`GrantGroup` tuples to every
  caller who can read the space, including anonymous callers of a
  published space.
- Counterexample (probe `n3`, output `[1, 0, 1, 1, 1]`):
  1. In `world()`, user 2 grants user 4 viewer on space 1.
  2. `list_grants(s, user 4, 1)` is `GrantsNotFound` (`0`).
  3. `space_directory(s, user 4)` contains `Fact{GrantUser, 1, 2, 4}` (`1`).
  4. After `Publish{1}`, `space_directory(p, anonymous)` contains the
     same tuple (`1`).
- `lookup_has_only_matching_unique_resources` requires this behavior
  (completeness of manager assignments for every visible space).
- Required change: return manager assignments only to admins and to
  managers of that space, or get an operator decision that every reader
  may see space managers. Change the law to match.

## M3. No independent law pins the audit view (major)

- Where: `kernel/views.bend:100-131`, `laws/admin.bend:23-34`,
  `laws/lifecycle.bend:39-46`
- Rules: 28, 40, 48, 56
- Reader policy: no law constrains `K.audit`. Only the closed case
  `progress_recovery` calls it, with a positive check. Mutant
  `m-audit` replaces the body of `audit` with `audit_events(state, space)`
  (no `Audit` check). It passes all 27 closed cases, and no open law
  mentions `audit`. That mutant shows every admin `Grant` target id to
  any caller, which is an existence leak under rule 40.
- Routing: `recovery_is_audited` has the premise
  `audit_target(..., audited_resource(...)) == True`, which is the exact
  filter of `audit_events`. The law is a tautology. A kernel whose
  `audited_resource` returns `None` for every command satisfies it. So no
  law says which admin actions rule 28 audits. REVIEW-1 m7 asked for this
  coverage; the form changed, the coverage did not.
- `admin_agent_revocation_is_audited` checks `admin_events`, which no
  interface function returns. Rule 48 says the revocation is audited;
  in the model nobody can read that record.
- Required change: add a law that `audit(s, q, space)` is `Nil` unless
  `check(s, q, Audit, space)`, and equals the space's events otherwise.
  Restate `recovery_is_audited` without the kernel's routing helpers: for
  an accepted admin `Grant` on a resource in the space, `CreateSpace`, and
  `DeleteResource` in the space, the audit grows by one. Decide who reads
  agent-revocation audit (see Intent gaps).

## M4. No law requires the grant list to return the grants (major)

- Where: `kernel/grants-view.bend:17-23`, `laws/lifecycle.bend:63-71`
- Rule: 59
- `grants_are_private` says only that an unauthorized caller gets
  `GrantsNotFound`. Mutant `m-grants` makes `list_grants` always return
  `GrantsNotFound`. It passes all 27 closed cases, and the only open law
  that mentions `list_grants` still holds. Nothing requires the returned
  tuples to be the real grants either.
- Required change: add a law that a manager of `r`, or a visible-admin
  of `r`, gets `GrantResults` whose tuples are exactly the grant tuples
  on `r`.

## M5. Session ranks are pinned only to the kernel's own `recheck` (major)

- Where: `kernel/views.bend:93-98`, `laws/support.bend:86-98`,
  `laws/views-sessions.bend:75-91`, `laws/anonymous-links.bend:100-113`
- Rule: 43
- `live_sessions_refresh_exactly` and `clock_refresh_preserves_sessions`
  require each refreshed rank to equal `K.recheck(...)`. No universal law
  ties `recheck` to `check` or `role`. Only two closed cases fix values
  of `recheck`.
- Mutant `m-recheck` returns rank `0` for every session without a link
  when `now > 0`. It passes all 27 closed cases, and the exact-session
  laws still hold because they compare against the same mutant. That
  kernel closes every live-editing session on every change. This is the
  degenerate kernel that REVIEW-1 M1 described; the fix moved it into
  `recheck`.
- Required change: add a law that for a request without a link,
  `recheck(s, q, r) == role(snapshot(s), q, r)`, and that for a request
  with link `l`, `recheck` is that role when `link_access` holds and `0`
  otherwise.

## M6. An editor can move content out of a restricted folder (major, intent gap)

- Where: `kernel/authority.bend:33-34`, `kernel/mutations.bend:56-57`
- Rules: 20, 25, 52
- Rule 25 lets only a manager unrestrict. Rule 52 lets an editor move an
  item, and "inherited access becomes the new parent's". An unrestricted
  page inside a restricted folder takes the restriction from its parent.
  When an editor moves it out, the page loses that protection.
- Counterexample (probe `n5`, output `[1, 0, 0, 1]`):
  1. In `restricted()`, user 2 grants user 3 editor on folder 2, and user 4
     viewer on space 1.
  2. User 3 is not a manager of page 3 (`0`). User 4 cannot read page 3
     (`0`).
  3. User 3 moves page 3 to space 1. The history is reachable (`1`).
  4. User 4 can now read page 3 (`1`).
- The same path lets an editor move a page into a published folder, which
  publishes it without manager rights (rule 25).
- The spec follows rule 52 literally, so this is not a kernel bug. The
  operator must decide whether a move that widens access needs manager.
- Required change: add a Question. Until the answer, say in
  `reading/tree-roles.md` that a move can widen access past a restriction
  or into a publication.
