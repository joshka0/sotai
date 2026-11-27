# HTTP authorization gate: failure list

This list names each way that the HTTP layer of the authorization model can
be wrong. The gate in this directory exists to detect each item. It was
written before the gate code. The expected answers come only from the proven
Bend kernel (`authz/Kernel.bend`, tag `kernel-proven-8`, revision 16, source `spec-frozen-10`) and from
`authz/INTENT.md`. The routes and status codes come from
[CONTRACT.md](CONTRACT.md).

Each item names the observable failure, the rule it breaks, and how the gate
sees it.

## Commands (writes)

1. A command that the kernel rejects is accepted by the API (2xx), or a
   command that the kernel accepts is refused. Rules 24-33, 44-90. The gate
   compares the status class of every command attempt with `apply`.
2. A rejected command answers a status code or a `reason` other than the
   contract maps from the kernel's `Reason`. Rule 40 (not found), rule 29
   (last admin), rule 5 (cycle), rule 6 (system group), rule 7 (sync only).
3. A rejected command against a resource the actor cannot see answers 403
   instead of 404. This reveals that the resource exists. Rule 40.
4. A command that the kernel rejects changes server state anyway (a partial
   write). The gate sees it as a later view that differs from the oracle.
5. An accepted create (space, folder, page, share link, agent) answers no
   server id, or an id that the gate already holds. Rule 57.
6. `POST /api/pages` accepts a client-chosen page id, or answers 409 "a page
   with this id already exists". The 409 reveals a hidden page. Rule 57,
   rule 40. The gate sends one probe with the id of a page the actor cannot
   read and one probe with an unused id. Both must answer 400 `invalid`.
7. A retried `POST /api/pages` with the same retry key from the same actor
   creates a second page, or answers a different page id. Rule 57.
8. An agent (bearer token) does something its owner cannot do, or something
   above editor, or outside its ceiling. Rules 31-34, 47, 61, 64.
9. A disabled, deleted or never-registered person, or a revoked or unknown
   agent token, gets any answer other than 401. Rules 3, 34, 42.
10. The Entra sync (SCIM) changes something other than synced groups and the
    status of synced users, or an instance admin edits a synced group.
    Rules 7, 55, 70.
11. A first sign-in (invitation or Entra SSO) creates an account that the
    kernel refuses, or refuses one that the kernel admits. Rules 82, 83, 90.
    This also covers the sync's `POST /scim/v2/Users`: a provisioning or a
    conversion that the kernel refuses is accepted (a conversion of an admin,
    rule 103), one that the kernel admits is refused, a provisioned user
    answers an id other than its Sotai id, an inactive provisioning leaves
    the user enableable by an admin (rule 102), or a conversion leaves the
    account local (it then refuses a Sync disable or delete). Rules 95-97,
    102-104. The self-check mutants `convert-admin`,
    `provision-inactive-enabled` and `convert-keeps-local` stand for these.

## Views (reads)

12. A resource answers 200 to a subject who cannot read it, or 404 to one who
    can. Rules 18-23, 35-40.
13. The role or the permitted actions that the API reports for a resource
    differ from `recheck` and `check` for each of the nine actions.
14. A list of resources contains a resource the subject cannot act on, or
    leaves out one it can. A scoped list on an unreadable scope does not
    answer 404. Rules 40, 41, 54.
15. A share link gives access after its expiry or after revocation, gives
    more than viewer, or reaches through a restriction below its target.
    Rules 36-39, 45, 50, 75.
16. A published resource is not readable by anonymous requests, or a
    restricted resource below it is. Rules 35, 76.
17. The grant list of a resource is shown to someone other than its
    managers and instance admins, or differs from the kernel's grant tuples.
    Rule 59.
18. A space audit, an agent audit or the instance-wide admin membership log
    shows entries to a reader the kernel does not allow, hides entries from
    one it allows, or lists different entries. Rules 28, 72, 85-89, 140.
    The gate compares the entries without their `time` with the kernel's,
    and checks the additions apart (item 37).
19. The space directory shows a space or its managers to a reader the kernel
    does not allow, or shows managers to anonymous requests. Rules 65, 68.
20. A user sees the names of groups they neither belong to nor manage, or a
    group's members to someone who does not manage it. Rule 74.
21. A view answers from a stale clock. The server must use its process
    clock as `now`. Rule 50.

## Gate integrity

22. The gate cannot fail: a server that permits everything passes. The
    self-check runs a permissive stub and requires mismatches.
23. The gate cannot detect a single wrong rule. The self-check runs a
    reference stub built on a kernel with one changed rule and requires
    mismatches.
24. The gate cannot pass at all: its own mapping from kernel to HTTP is
    wrong. The self-check runs a reference stub built on the unchanged
    kernel and requires zero mismatches.
25. The gate silently skips cases. Every case that the gate cannot express
    over HTTP, or does not run after a desync, is counted in the report.
26. Two runs with the same seed run different cases. The report records the
    seed, the case counts and the exact command.

## Admin batch (revision 15, CONTRACT.md decision 18)

27. A batch with a refused change applies any change, or records any audit
    entry. Rule 110. The gate reads the grants and the space audit of the
    touched spaces after each batch, and compares them with the kernel.
28. A refused batch omits a refused change, names the wrong index or reason,
    or lists the refusals out of order. Rule 110.
29. An empty batch is accepted. Rule 117.
30. A batch accepts a recipient that is no user and no group, or a target
    that is no space. Rules 108, 109.
31. A person who is no admin, an agent token, or the sync submits a batch
    successfully, or a Bearer header on the batch route is not refused with
    403 before authentication. Rules 106, 111.
32. Changes to one space and subject do not apply in list order, or an
    accepted batch lacks one audit entry for each change. Rule 118.
33. A bearer credential on `DELETE /api/users/:id` or the batch route is
    answered 401, or accepted, instead of 403 before authentication.
    CONTRACT.md decisions 18 and 19.

## Content changes in the space audit (revision 16, rule 140)

34. A Restrict, Unrestrict, Grant or Revoke by a person (an instance admin
    or not) on a folder or page is missing from the audit of its space.
    Rule 140. Self-check: mutant `person-change-unaudited`.
35. Such a change appears more than once, or a command that two rules
    cover (rule 28 and rule 140) gets two entries. Rule 140. Self-check:
    mutant `audit-person-duplicate`.
36. The space audit is shown to a reader other than the managers of the
    space (and an instance admin for a deleted space, rule 72): a viewer,
    an editor, or a manager of a folder or page who is not a manager of the
    space. Rule 140. Self-check: mutant `audit-every-reader`.
37. An audit entry has no `time`, the entries leave kernel order (for
    example sorted by recorded time where it disagrees with the log), or `people`
    (when present) names someone whom no entry names. CONTRACT.md, `audit`.

## Generated batches (rule 110)

38. The generated sequences never send a batch in which some changes would
    apply on their own and at least one is refused, so a server that
    applies the allowed changes of a refused batch (item 27) passes. Rule
    110. At the default seed the gate must send such batches from an active
    admin on a live space: each one is refused (`BatchRefused`), names
    exactly its planted refusals, and its other changes alone are accepted.
    The read back of item 27 then shows any change that applied.
    Self-check: mutant `batch-partial`.

Not covered here: the rule 107 entry that an admin-only read writes. No
documented route exposes the kernel's `FoundByAdminRead` marking, and the
content routes that write the entry belong to the access matrix gate
(`e2e/access-matrix/`).

## Not covered by this gate

- Live sessions (rule 43, kernel `apply_live` and `tick`) need WebSockets.
  A separate socket gate must cover them.
- `reachable` is a kernel internal with no HTTP meaning.
- Search, backlinks, graph and tag routes must agree with the node list
  (rule 40). This gate does not call them.
