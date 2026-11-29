# Authorization intent

This file records the authorization rules for effect-folio, as the operator
agreed them. The Bend kernel (`Kernel.bend`) and its laws (`LAWS.bend`) are
written from this file. A later section wins over an earlier one.

## 2026-10-19: first interview

The model is designed from scratch. It does not keep Sotai's old rules.

### Subjects

1. A subject is a user, a group, an agent, or anonymous.
2. A user is a person who signs in (email and password, or Entra SSO).
3. A disabled user has no access of any kind. Agents that act for a disabled
   user also have no access.
4. A group contains users and other groups. Membership is transitive.
5. A change that makes a group contain itself, directly or through other
   groups, is rejected.
6. The system group `everyone` contains every active user. Nobody changes
   its members by hand.
7. Groups synced from Entra are changed only by the sync. Instance admins
   and group managers cannot edit their members.
8. Instance admins create local groups and appoint group managers. A group
   manager adds and removes members of that group.
9. An agent acts for exactly one user. Its access is the user's access,
   intersected with the agent's ceiling (rule 31-33).
10. Anonymous means a request with no user. Anonymous access comes only from
    publishing and share links (rules 35-39).

### Resources

11. Resources form a tree: instance > space > folder > page. Folders nest.
12. A grant gives one subject one role on one resource. It applies to that
    resource and everything below it, unless a restriction cuts it off
    (rules 18-21).

### Roles

13. Roles are ordered: viewer < commenter < editor < manager.
14. viewer: read.
15. commenter: viewer, plus comment.
16. editor: commenter, plus create, edit, move and delete content, and create
    share links (rule 36).
17. manager: editor, plus grant and revoke roles, restrict and unrestrict,
    and publish. A manager of a space is the space admin.

### Inheritance and restriction

18. Without restrictions, a subject's role on a resource is the highest role
    from any grant on that resource or above it, to the subject or to a
    group that contains it.
19. A grant on a lower level can give more than the inherited role (for
    example, viewer on the space and editor on one folder).
20. A manager can mark a folder or page as restricted. Grants above a
    restricted resource do not reach it or anything below it. Only grants on
    the restricted resource and below it apply there.
21. Exception to rule 20: space managers keep their role everywhere in their
    space, also inside restricted resources.
22. When a manager restricts a resource, the same change adds a manager
    grant on it for that manager. Nobody locks themselves out by
    restricting.
23. Instance admins have no implicit access to content (rule 27).

### Delegation

24. Only a manager of a resource can grant or revoke roles on it and below
    it. A manager can grant any role, including manager.
25. Only a manager can restrict, unrestrict, or publish a resource.
26. A space can be left with no manager. An instance admin recovers it
    (rule 28). No rule prevents this.

### Instance admins

27. An instance admin has no role on any content by being admin. Content
    access needs a grant like everyone else.
28. An instance admin can create and delete spaces, appoint space managers,
    and grant themselves any role in any space. Every such action is
    recorded in an audit log that the space's managers can read, so reading
    is never silent.
29. The instance always keeps at least one active instance admin. A change
    that would leave none (demote, disable, delete) is rejected.
30. Creating a space needs the instance permission `space creator`.
    Instance admins have it. They can grant it to users and groups,
    including `everyone`. The creator of a space becomes its manager.

### Agents

31. Each agent has a ceiling: a maximum role and an optional set of spaces
    and folders. With no set, the ceiling covers the whole instance.
32. An agent's role on a resource is the lower of the user's role and the
    ceiling's role, and it is none outside the ceiling's set.
33. An agent's role is never above editor, whatever the ceiling says.
    Agents never grant, revoke, restrict, unrestrict, publish, or act as
    instance admin.
34. An agent's access is evaluated on every request, so a change to the
    user's access changes the agent's access at once.

### Anonymous access

35. A manager can publish a space, folder or page. Anyone, signed in or
    not, can then read it and everything below it, except restricted
    resources below it that are not published themselves.
36. An editor or manager of a folder or page can create a share link for
    it. A share link gives viewer on that resource and everything below it,
    except restricted resources below it.
37. A share link can have an expiry time. After it, the link gives nothing.
38. A share link can be revoked. It also stops working while its creator no
    longer has at least editor on its resource.
39. Anonymous access is never above viewer.

### Visibility and revocation

40. A resource that a subject cannot read is indistinguishable from one
    that does not exist: the answer is "not found", and it never appears in
    lists, search, links, backlinks or counts.
41. A list of readable resources and a check on one resource always agree:
    a resource is in the list exactly when the check allows read.
42. Every request is checked against the current grants, groups,
    restrictions, publications, links and user status.
43. When any of those changes, open live sessions (live editing, the
    notification socket) are re-checked at once, and closed or downgraded.

## Native module

- The native evaluator is a TypeScript module in `server/authz/`. Its data
  lives in PostgreSQL as relation tuples (`object#relation@subject`), shaped
  so that SpiceDB could replace the evaluator later.
- Public interface (to be fixed in the spec step):
  - `check(subject, action, resource) -> allow | deny`
  - `lookup(subject, action, resourceType, within) -> set of resources`
  - `apply(actor, command) -> accepted state | rejected(reason)` for every
    change: grant, revoke, restrict, unrestrict, publish, unpublish, create
    and revoke share link, group and membership changes, user status, and
    instance admin changes.

## 2026-10-19: answers to the spec questions Q1-Q12

44. Q8: A subject has at most one role per resource. A new grant to the
    same subject on the same resource replaces the earlier role. Revoke
    removes the subject's grant on that resource.
45. Q1: The creator of a share link or a manager of its resource can
    revoke it.
46. Q6: A group never makes requests. Requests come from a user, an agent,
    or anonymous.
47. Q9: An agent can receive its own grants. Its role on a resource is
    min(user's role, editor, max(ceiling role where the ceiling covers the
    resource, the agent's own grant)). An own grant can reach outside the
    ceiling, never above the user, never above editor. This replaces rule
    32 where they differ.
48. Q4: The owning user creates, edits and revokes their own agents. An
    instance admin can revoke any agent (audited), but cannot create or
    widen one. A ceiling scope must name existing resources. If a scope
    root is deleted, that part of the ceiling covers nothing.
49. Q11: A share link created by an agent records the owning user as its
    creator. Rule 38 checks that user. Revoking the agent leaves the link.
50. Q7: A share link is valid while now < expiresAt. Time is the server
    clock in milliseconds since the epoch, passed to the kernel as `now`.
51. Q2: Pages can have child pages. Deleting a folder or page deletes its
    subtree with every grant, restriction, publication and link on it. Ids
    are never reused. Delete needs editor on the resource and on everything
    below it; if something below is not readable for the actor, the delete
    is refused as not found.
52. Q2b: Moving needs editor on the item and on the destination. Grants,
    restrictions and links in the moved subtree move with it. Inherited
    access becomes the new parent's. A restricted item stays restricted.
53. Q3: Instance admins enable, disable and delete users, and add and
    remove instance admins (rule 29 holds). The Entra sync disables a user
    who is disabled or removed in Entra. Admins can also disable synced
    users locally.
54. Q12: A list scoped to a resource needs read on that resource; otherwise
    it answers not found. Resources readable through their own grant appear
    in unscoped lists and through their own path only.
55. Q5: The Entra sync is an authenticated system actor. It creates,
    renames and deletes synced groups and sets their members. Instance
    admins appoint and remove group managers on any group, and grant and
    revoke `space creator`. Deleting a group removes its grants and
    memberships.
56. Q10: An instance admin may grant any role to any user or group,
    including themselves, on any space, folder or page, and may grant
    `space creator`. Every such grant goes to the audit log that the
    space's managers read. The first instance admin comes from
    `FOLIO_BOOTSTRAP_ADMIN_EMAIL`.

## 2026-10-19: answers to review 1 questions Q13-Q18

57. Q14: The server allocates every new space, folder, page and share-link
    id. Create commands carry no id. The kernel assigns a fresh id that was
    never used.
58. Q13: When a share link expires, live sessions opened with it are
    re-checked at the deadline and closed, like any other revocation
    (rule 43).
59. Q15: Only managers of a resource and instance admins can list its
    grants. A failed grant or revoke attempt by anyone else tells them
    nothing about existing grants.
60. Q16: Unrestrict removes the manager grant that the matching restrict
    added, unless that grant was changed after the restrict.
61. Q17/Q18: An agent may do what its owning user may, within rule 47 and
    the editor cap: it may create a space when the user is a space creator
    (the owning user becomes the space's manager), change members of a
    group the user manages, and present a share link (it then gets the
    link's viewer access, never more than the link gives).

## 2026-10-19: answers to spec questions Q19-Q22

62. Q19: Only instance admins rename or delete local groups. Group managers
    only change members.
63. Q20: Restrict on a restricted resource and unrestrict on an open one
    are accepted and change nothing. A repeated restrict adds no second
    manager grant.
64. Q21: An agent can create a space or change group members only when its
    ceiling covers the whole instance with role editor, and its owning user
    has that authority. A scoped or lower ceiling cannot.
65. Q22: Instance admins can see that every space exists (name and
    managers) in order to administer it, but not its content. Rule 40 hides
    spaces from everyone else, and hides folders and pages from everyone
    without read, admins included.

## 2026-10-19: answers to review 2 questions Q23-Q31

66. Q23: A move that makes an item readable by more subjects (out of a
    restriction, or into a published resource) needs manager on the item,
    plus editor at the destination. Other moves follow rule 52.
67. Q24: Unrestrict restores the restrictor's role from before the
    restrict, or removes the grant if there was none. Any grant command on
    that subject and resource after the restrict, also with the same role,
    counts as a change, and unrestrict then leaves the grant alone.
68. Q25: Every signed-in subject who can read a space can see its managers.
    Instance admins see the managers of every space. Anonymous readers do
    not see them.
69. Q26: An agent that presents a share link keeps its own access. Its role
    is the higher of its normal role and viewer where the link covers.
70. Q27: A user disabled by the Entra sync can be re-enabled only by the
    sync. Instance admins can disable synced users locally and re-enable
    only a local disable.
71. Q28: Space managers and instance admins can delete a space. Every space
    deletion goes to the audit log.
72. Q29: The audit of a deleted space, and admin revocations of agents, are
    readable by instance admins. The owner of an agent can also read the
    revocation of that agent.
73. Q30: Deleting a user removes their grants, group memberships, manager
    appointments and agents. Links they created stop working (rule 38).
74. Q31: A user sees the names of the groups they belong to. Member lists
    and sync status of a group are visible to its managers and to instance
    admins.

## 2026-10-19: answers to review 3 questions Q32-Q35

75. Q32: When a share link expires or is revoked, a live session that used
    it drops to the role its subject has without the link. It closes only
    when that role is none.
76. Q33: A published resource gives viewer to every subject, agents
    included, regardless of an agent's ceiling.
77. Q34: The server allocates agent ids (rule 57). For anyone except its
    owner and instance admins, another user's agent is not found.
78. Q35: Whether a move widens access (rule 66) is judged by the users and
    anonymous subjects who could read the item, not by agents of users who
    already can. A rejected move answers the same as a forbidden one and
    reveals no reader.

## 2026-10-19: clarification during revision 4

The spec author wrote rule 79 without asking. The operator confirmed it on
2026-10-19.

79. Q36: Rule 77 applies to agent-targeting commands and recipient
    validation only. It does not hide agent ids in grant lists or space
    audits that the reader is authorized to read.

## 2026-10-19: answers to review 4 questions Q37-Q39

80. Q37: When an instance admin changes the managers or members of a group,
    an audit entry goes to every space where that group holds a grant, and
    those spaces' managers can read it. This keeps rule 28: an admin never
    reads silently through a group.
81. Q38: A manager of a resource can revoke any grant on it, including a
    grant to another user's agent (rule 24).
82. Q39: The sign-in system is an authenticated system actor, like the
    Entra sync. On a user's first sign-in it adds the user as active and as
    a member of `everyone`. When the user came through an invitation, the
    invitation's grants are applied and attributed to the admin who created
    the invitation.

## 2026-10-19: answer to spec question Q40

83. Q40: When an invited user first signs in, each grant of the invitation
    is applied only if its inviter could give that grant at that moment
    (active, and still holding the authority rules 24 and 56 require).
    Grants the inviter can no longer give are dropped, and the drop is
    audited. This refines rule 82.

## 2026-10-19: answer to review 5 question Q41

84. Q41: An instance admin who joined a group through an admin action (they
    added themselves, or appointed themselves its manager and then joined)
    is audited whenever any later event raises their role in a space
    through that group: a grant to the group, a change of nested groups,
    or a membership change. The audit entry goes to that space and its
    managers can read it. This completes rule 80.

## 2026-10-19: instance-wide admin membership log (replaces rules 80 and 84)

85. Rules 80 and 84 no longer apply. Instead, one instance-wide admin log
    records every change to an instance admin's group memberships and group
    manager appointments, by any actor (admins, group managers, the Entra
    sync). It also records each promotion to instance admin together with
    the groups the user is in at that moment. Each entry names the admin
    and the group. Every space manager and every instance admin can read
    this log. This is how rule 28 is kept for access through groups: an
    admin's group membership is never secret from space managers.

## 2026-10-19: answer to spec question Q45

86. Q45: Every promotion to instance admin writes exactly one entry in the
    rule 85 log. It names the new admin and lists the groups the user is in
    at that moment. The list can be empty. The entry is written whether the
    user is active or disabled.

## 2026-10-19: answer to review 7 question Q46

87. Q46: Each rule 85 log entry names the actor of the change, also when it
    is the Entra sync. Readers of the log may therefore learn that a group
    is synced; rule 74 is relaxed for this one fact in this log. An entry
    never lists other members of the group.

## 2026-10-19: answers to review 8 questions Q47 and Q49

88. Q47: A move of a folder or page from one space to another writes an
    entry to the destination space's audit. The entry names the moved item
    and every grant to an instance admin inside the moved subtree. The
    destination space's managers can read it.
89. Q49: The promotion entry of rule 86 lists every group the new admin is
    a member of or manages, and marks for each whether they are a member.

## 2026-10-19: answer to review 8 question Q48

90. Q48: A synced group contains only users who signed in through Entra and
    other synced groups. The sync never adds a local email-and-password
    account, also when its email matches.

## 2026-10-26: Entra sync removes users (ADR 0012)

91. Rule 53 changes for a user that is removed in Entra. The Entra sync may
    delete a user who signed in through Entra (`SyncedUser`). The deletion
    is the same as an instance admin's delete: it removes the user's
    grants, group memberships and agent access, and it is final. The last
    active instance admin cannot be deleted by the sync either (rule 29).
    The sync never deletes a local email-and-password account. Disabling
    and enabling by the sync stay as rule 53 and rule 55 say.

## 2026-10-26: answers to review 11 questions Q1 to Q3

92. Q1: An account counts as signed in through Entra only when its first
    sign-in was through Entra (`SyncedUser`). A local account that later
    links Entra stays local: only an instance admin can delete it.
93. Q2: The model needs no user-deletion audit entry. The application's
    audit log records each removal (actor, time, target id, no personal
    data), as ADR 0012 says.
94. Q3: The sync follows the calls that Entra sends. A deactivation
    (`active: false`) disables the user (rule 53). A delete removes the
    user (rule 91). The model adds no delay and does not require a prior
    disable.

## 2026-10-29: Entra sync provisions and converts users (SCIM readiness)

Operator answers to the SCIM readiness summary and the intent interview of
2026-10-29. Rules 95 to 97 change rule 90 and rule 92. The kernel decides who
may become a synced user. Matching, passwords, sessions and the audit log are
native work; rules 98 to 101 record them so that the native code follows
them, and the model does not cover them.

95. Rule 90 changes. The Entra sync may provision a user before that user
    signs in. A provisioned user is a synced user (`SyncedUser`) from the
    start. It is active when Entra sends `active: true`, and it is then a
    member of `everyone` (rule 6). It can be added to synced groups and
    receive grants like any other active user. A synced group still never
    contains a local account.
96. The Entra sync may convert a local email-and-password account into a
    synced user. After conversion the account is a synced user: the sync may
    disable, enable and delete it (rules 53, 55, 91). It keeps its grants,
    group memberships, agent access and history. The sync never converts an
    instance admin: that request is refused, and an instance admin converts
    such an account by hand. Rule 92 changes accordingly: an account counts as
    signed in through Entra when its first sign-in was through Entra, when
    the sync provisioned it, or when the sync converted it.
97. A user who is already a synced user cannot be converted again, and a
    provisioned user is a new user: provisioning never reuses an existing
    user.
98. Native. The Entra object id (`oid`) is the join key of a synced user. A
    Microsoft sign-in whose `oid` equals the object id of a provisioned or
    converted user opens that account; it does not create a new one.
99. Native. Conversion matches only on the work email that Entra sends
    (`emails[type eq "work"].value`), compared case-insensitively with the
    account's email. Without a match, the sync provisions a new user. The
    user principal name (`userName`) is never used to match.
100. Native. Conversion deletes the account's password in the same step, so
     the person signs in only through Microsoft. It ends the account's
     browser sessions and closes its live connections. Personal access
     tokens and connected OAuth apps keep working until the sync disables
     or deletes the user.
101. Native. Each conversion writes one entry to the application audit log:
     actor (the sync), time, target user id and Entra object id, no email
     or other personal data (as rule 93).

## 2026-10-29: answers to revision 14 questions Q1 to Q3

102. Q1: A user that the sync provisions with `active: false` is disabled
     by the sync, as an Entra deactivation (rule 94). Only the sync can
     enable that user; an instance admin's enable is refused (rule 70).
103. Q2: The sync refuses to convert any user who holds the instance admin
     role, also while that user is disabled.
104. Q3: The model has no conversion command for a person. To convert an
     instance admin, an instance admin removes the admin role, and the sync
     then converts the account. The admin role may be granted again after
     the conversion; the account stays a synced user.

## 2026-10-29: access matrix (revision 15, operator interview)

Instance admins manage access across all spaces from one place, and read all
content. These rules replace rule 23 and amend rules 27 and 28. Rules 25, 33
and 35 stay: agents never grant, and publishing and restriction stay with
managers.

105. An instance admin reads every resource of the instance, restricted
     folders and pages included, without a grant. This is read only: admin
     status gives no comment, create, edit, move, delete, share or manage
     right on content. Rule 23 no longer applies, and rule 27 holds for
     every action except read.
106. Rule 105 applies to the person only. An agent of an instance admin gets
     no admin read: its role is computed from its owner's grants and its
     ceiling (rules 31 and 32), as before.
107. Each read by an instance admin that only rule 105 allows writes one
     entry to the audit log of the resource's space: actor, time and
     resource. The managers of that space can read the entry (as rule 28).
     A read that a grant also allows writes no entry.
108. An instance admin grants and revokes roles on a space, to users and to
     groups (`everyone` included), without holding a role on that space. A
     grant to `everyone` is how a space becomes instance-wide. Each grant
     and revoke is recorded in the space audit log, as rule 28.
109. Rule 108 covers grants on a space only. Publishing a resource,
     restricting and unrestricting, and grants on folders and pages still
     need the manager role on that resource (rules 24, 25 and 35).
110. An instance admin can submit several space-level changes (rule 108) as
     one batch. The batch applies only if every change in it is allowed;
     otherwise no change applies, and the answer names each refused change
     and its reason.
111. Agents never submit or apply admin changes of rules 108 to 110
     (rule 33).

## 2026-10-29: answers to access matrix questions (before revision 15)

112. Rule 107: the kernel does not log reads. Its read answer states when
     a read is allowed by rule 105 alone. The application then writes the
     entry (actor, time, resource) to the space audit log that the space's
     managers read. The model needs no read event.
113. Rule 108: an instance admin's change may leave a space without a
     manager. The change is allowed; an instance admin can grant a manager
     again later.

## 2026-10-29: answers to revision 15 questions Q1 to Q6

114. Q1: Only opening a resource, or starting a live session on it, is a
     read for rule 107. A list, search result, backlink or count that shows
     a resource writes no entry.
115. Q2: A read that publication or a share link allows writes no rule 107
     entry, also when an instance admin makes it.
116. Q3: Every revoke by an instance admin in a space is recorded in the
     space audit log, at any level, as admin grants are (rule 56).
117. Q4: An empty batch is refused as invalid, and nothing is recorded.
118. Q5: Every change in a batch is decided on the state before the batch,
     and the changes apply in list order: a later change to the same space
     and subject wins. Each change gets its own audit entry.
119. Q6: Rule 109 applies to invitation grants: at redemption, a grant on a
     folder or page needs the inviter to manage it, else it is dropped and
     audited. Space grants in an invitation keep rule 108.

## 2026-10-29: native admin-read rules (operator decisions, no kernel change)

These rules apply the kernel's `read_answer` in the application. The kernel
definitions of revision 15 do not change.

120. Native. A route that returns page text or comment text to a person is
     an open for rule 107: page content, page meta (headings and blocks),
     history versions, exports, prints at ticket redemption, embeds, and
     comment threads. When `read_answer` is `FoundByAdminRead`, the route
     writes one entry on the space. Lists, search snippets, counts and
     socket refreshes stay outside rule 107 (rule 114).
121. Native. A file read that only rule 105 allows writes one rule 107 entry
     on the file's space, with the file path. Each read writes its own
     entry, also for images that load while a page is shown.
122. Native. Comment mention and reply notices go only to people who read
     the page through a grant, publication or share link (`read_answer` is
     `Found`). Admin read alone never makes someone a recipient. The
     notification feed applies the same check when it lists notices, so a
     notice for a page the person now reads only as an admin leaves the
     feed. The feed therefore writes no rule 107 entry.
123. Native. The in-app assistant (Sotai AI) is an agent of its user for
     rule 106, also when it runs with the user's session. It reads only what
     the user's grants, publication or share links allow (`read_answer` is
     `Found`): its navigation gate (space and page context, `.agent`
     rules) and every tool read. Admin read never puts content in an
     assistant conversation or sends it to a model provider.
     Operator decision 2026-10-29, from gate `assistant-bedrock` A04.

## 2026-11-09: bounded token grants and revokes

Operator decision, recorded in ADR 0036. These rules amend rule 33 and the
earlier statements that prohibit all agent grants and revokes. They do not
change other token control boundaries. The operator approved `spec-frozen-9`
and `kernel-proven-7` after cross-family review and proof. Rules 124 to 131
are reserved for the separate redemption amendment.

132. A live token may grant or revoke a role only when it has Share on the
     target and its active owner could make the identical grant or revoke
     through the existing manager `grant_decision`. Both conditions are
     required. A qualifying valid command succeeds. The checks use the
     current state and the same grantee, target, role and operation.
     Grant permits User and Group subjects only, including Group 0
     (`everyone`); token Grant to Agent or Anonymous always fails. Revoke
     may remove Agent grants, including existing foreign-agent grants
     under rule 81, but still needs the owner's identical-revoke authority.
     An absent foreign-agent grant remains refused.
133. Direct human grants and revokes keep their existing manager authority
     and validation. The existing Share check is unchanged. It includes a
     token's own grants as well as its ceiling. No new ceiling-root test
     removes that existing source of Share. Share is false on a space or
     instance, so the exception gives no token space-level admin powers.
134. The token's content role remains capped at editor. Granting manager to
     a person never grants Manage to the token. Tokens still cannot
     restrict, unrestrict, publish, unpublish, submit AdminBatch or act as
     instance admin. Rules 105, 106 and 108 to 111 remain in force.
135. An accepted token grant or revoke records the Token actor in the
     existing event with the original command. It never records a Person
     event that impersonates the owner. Every accepted token Grant and
     Revoke appears in the audit projection of the target's space, whether
     or not the owner is an instance admin. The displayed actor is
     `<owner> via token <name>`. Audit reader rights stay unchanged. The
     kernel routes the Token event; the native adapter supplies non-secret
     credential names. The common accepted-kernel-command writer stores
     the label metadata for every Token Grant and Revoke in the event's
     transaction, regardless of entry point (id route or `sotai_share_node`).
     Capture is not confined to `sotai_share_node` admission. A refused command
     appends no event.
136. Native. A token also needs write scope and current credential admission.
     Every existing named-grant entry point uses the amended kernel. The
     external MCP tool does not become an in-process or public assistant
     tool, and tokens gain no user-directory listing right.
     The id Grant/Revoke write routes and `sotai_share_node` alone add a
     token-aware `.agent/**` write guard. It refuses tokens even when the
     owner is a space admin. Keep the store guard. Do not change
     `hiddenAgentNode` or its read-route calls; token `.agent` read
     behavior stays unchanged.
     Each list entry is decided against the state after the previous
     entry. Recheck authority before that entry's person lookup. Lost
     authority yields `forbidden` for later entries without a lookup.
     For a resolved person, any kernel Invalid or NotFound result becomes
     exactly `no such user`, including removed or not-yet-admitted users.

## 2026-11-12: the creator of a folder may restrict it

Operator GO on 2026-11-12, after reading both effects named in rule 139
(ADR 0047). The kernel stays at `spec-frozen-9` until the steps of ADR 0047
are done. The spec packet is
[`docs/design/folder-creator-restrict-kernel-amendment.md`](../docs/design/folder-creator-restrict-kernel-amendment.md).

137. A person who created a folder may restrict it without being its
     manager, while the folder is not yet restricted, has no folder or page
     below it, and the person can create in the folder's current parent.
     Rule 22 applies: the restrict adds a manager grant on the folder for
     that person. This amends rules 20 and 25 for that case only. Pages are
     not covered. Tokens and agents do not get this right (rule 33 and
     rules 132 to 136 stay). Unrestrict is unchanged: it needs the manager
     role, and rule 60 removes the grant that the restrict added.
     Review of 2026-11-12: the right is decided from current state (rule
     42). After a move it needs Create in the new parent, and Create in the
     old parent no longer counts. A child counts when it is alive, also
     when the person cannot see it; a deleted child does not count. Rule 63
     describes a repeat by someone who is otherwise authorized and gives no
     authority: a creator who is not a manager is refused on a folder that
     is already restricted.
138. The kernel records the creator of a folder for rule 137. The record
     gives no role and no access by itself: check and read answers do not
     depend on it. Review of 2026-11-12:
     a. The creator of a folder is the person who was the actor of the
        accepted command that created it. This holds for every folder in
        the log, also one created before this amendment. At the upgrade
        each instance rebuilds its stored authorization state from its
        log, and no request is decided by the old and the new evaluator
        mixed.
     b. A folder created by a token, by an agent or by an assistant run
        has no creator. The owner of the token is not its creator, and no
        application field such as "created by" makes one.
     c. The record stays with the folder through moves, grants, restricts
        and unrestricts, and while the person is disabled, enabled or
        converted. It ends when the folder is deleted or the person is
        deleted.
139. The operator accepts both effects of rule 137. Any editor of any space
     can make a folder that the other members of the space cannot see. That
     editor becomes the manager of the folder and can grant roles on it,
     also to people outside the space. Rule 21 stays: managers of the space
     keep the manager role inside the folder. Rules 105 and 107 stay: an
     instance admin reads it, and the read is recorded.
140. Operator decision, 2026-11-12: every Restrict, Unrestrict, Grant and
     Revoke by a person on a folder or page enters the audit of its space.
     The entry names the person and the command, as the entries of rule 28
     do. The audit stays derived from the log, so it also shows such
     changes made before this amendment. Readers are unchanged: the
     managers of the space, and an instance admin for a deleted space
     (rule 72). A manager of a folder who is not a manager of the space
     does not read it. This rule exists because rule 139 relies on it:
     managers of a space see what an editor who made a private folder does
     with it. Entries of rules 28, 88, 108, 110 and 135 are unchanged; a
     command that two rules cover gets one entry.
