# Review 6: major findings

[Review 6 index](../REVIEW-6.md)

No blocker. Two major findings. Both are in the rule-84 routing. In both,
the kernel and the intent projection give the same history (probe
`mismatches` is `0`), so `space_audit_contents_are_exact` holds. The spec
decides an open point of rule 84, and the decision leaves the purpose of
rules 28, 80 and 84 unmet: "an admin never reads silently through a group".

## MD1. A shadowed self-joined group grant makes no entry (major, intent gap)

- Where: `kernel/group-exposure-audit.bend:52` (`raised_node` compares the
  role through the group with the admin's full prior role),
  `laws/intent-group-exposure.bend:51` (`qualifying_grant`, same test),
  `reading/group-exposure-audit.md:28-33`
- Rules: 28 ("so reading is never silent"), 80 ("an admin never reads
  silently through a group"), 84 ("raises their role in a space through
  that group")
- The spec reads "raises their role through that group" as: the role
  through the group is higher than the admin's full role before the
  event. The reading says so at lines 31-33. A grant to the group that
  only equals a role the admin already has from another path makes no
  entry. No later event makes one either: the revoke of the other path
  lowers no role, and raises none.
- Counterexample (probe `shadow`, output `[1, 2, 2, 2, 1, 1, 0]`):
  1. In `world()`, manager 2 revokes admin 1's manager grant on space 1.
  2. Manager 2 grants `everyone` (group 0) viewer on space 1.
  3. Admin 1 creates local group 40, appoints themselves manager, and adds
     themselves. Group 40 holds no grant, so rule 80 routes no entry.
  4. Manager 2 grants group 40 viewer on space 1. Admin 1 already has
     viewer through `everyone`, so no entry.
  5. Manager 2 revokes the `everyone` grant. No entry.

  The history is reachable (`1`). Space 1's audit has 2 entries after
  step 3, after step 4, and after step 5. After step 5 admin 1 reads page
  3 (`1`) only through group 40 (member `1`). Manager 2 cannot see group
  40's members (rule 74, `kernel/group-views.bend:8-9,36-38`).
- Variant (probe `shadow_direct`, output `[1, 2, 1, 0]`): the shadowing
  path is an ordinary viewer grant from manager 2 to admin 1. Manager 2
  grants group 40 viewer, then revokes admin 1's own grant. Admin 1 still
  reads page 3. The audit still has 2 entries.
- Effect: the manager believes the admin lost access. The admin reads
  through a group they joined with admin power, and no entry ever shows
  it. This is the same class of gap as REVIEW-5 MC2.
- Required change: ask the operator Q42 (see the index). Options:
  1. (Recommended) Compare the role through the marked group before and
     after the event: `private_role(group_policy(old))` against
     `private_role(group_policy(next))`. Step 4 then makes an entry. The
     entry can repeat an access the admin already has; that is audit
     noise, not a silent read.
  2. Keep the current test, and also audit an event after which the
     group path becomes the admin's only source of their role.
  3. Accept the gap. Then change rule 80's last sentence and the readings
     so that they claim only what the routing gives.

## MD2. A rule-84 entry does not name the admin (major, intent gap)

- Where: `kernel/audits.bend:50` (`space_events` adds
  `T.AuditEntry{actor, cmd}` of the triggering event),
  `laws/intent-audits.bend:56`, `kernel/types.bend:148-150`
  (`AuditEntry`), `reading/group-exposure-audit.md:43-44`
- Rules: 28, 74, 80, 84 ("An instance admin ... is audited whenever any
  later event raises their role")
- Rule 80 entries are the admin's own group change, so they name the
  admin. A rule-84 entry is a later event by someone else: a manager's
  grant, another manager's nesting change, or a sync edit. The entry has
  no field for the admin whose role rose, or for the group they joined.
- Evidence (probe `payload`, output `[3, 1, 1]`): after the REVIEW-5
  sleeper history (`sl1`), space 1's audit holds three entries, newest
  first. The new entry has actor `Person{3}`: manager 3's own
  `Grant{1, Group{40}, 1}`. The two older entries are admin 1's
  `world()` actions. No entry names admin 1 as a member of group 40.
- Rule 74 gives group member lists only to group managers and instance
  admins. So manager 3 learns only that some admin gained a role through
  this grant. When several admins exist, the manager cannot tell which
  one reads. With nesting, the entry names the outer group, not the
  group the admin joined.
- Required change: ask the operator Q43 (see the index). Recommended:
  add an entry variant, for example
  `GroupRoleGained{admin: Nat, group: Nat, actor: Actor, command: Command}`,
  one per admin and marked group, in place of or next to the event entry.
  This tells space managers about one membership that rule 74 otherwise
  hides. Rule 84 is the later rule, but the operator should confirm that
  trade. Encode the answer in `space_events`, `space_history` and the
  reading. If the operator says the event alone is enough, change
  `reading/group-exposure-audit.md` to say that the entry does not name
  the admin.
