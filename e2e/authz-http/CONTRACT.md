# HTTP authorization contract (layer 2)

This contract states how the HTTP API expresses each command and view of the
proven authorization kernel (`authz/Kernel.bend`, tag `kernel-proven-8`, revision 16, source `spec-frozen-10`).
The gate `npm run gate:authz-http` checks a running server against it. The
rules come from `authz/INTENT.md`. The storage decision is
`docs/adr/0001-authz-event-log.md`.

Layer 2 must make every route in this file answer as stated. Where the
current server has no route, the table says **new**. Where the current
route has another shape, the table says **changed**.

## General rules

### Who makes a request

| Kernel subject or actor | HTTP credential |
| --- | --- |
| `Person{u}`, `Request{User{u}}` | The Better Auth session cookie of user `u`. |
| `Token{a}`, `Request{Agent{a}}` | `Authorization: Bearer <token>` of agent `a`. An agent is a personal access token with a ceiling. |
| `Sync{}` | `Authorization: Bearer <SOTAI_SCIM_TOKEN>` on the SCIM routes only. |
| `SignIn{}` | The sign-in flows: invitation acceptance, or Entra SSO. |
| `Request{Anonymous}` | No credential. |
| `Group{g}` | Never makes requests (rule 46). |

- If a credential is missing, unknown, or belongs to a person who is not
  active (disabled, deleted) or to an agent that is revoked or whose owner
  is not active, the answer is **401** on every route except the anonymous
  read routes. The kernel rejects or hides everything for these subjects, so
  the 401 never reveals a resource.
- A request presents a share link with the query parameter
  `?share=<token>` on any read route. This is the `link` of the kernel
  `Request`. The token is the secret that `POST .../share-links` returned.
- The server uses its own process clock (`Date.now()`, `new Date()`) in
  milliseconds since the epoch as the kernel's `now` (rule 50). It does not
  use the database clock for authorization.

### Ids

- The server chooses every space, folder, page, share-link and agent id
  (rule 57). Create commands carry no id. An id is an opaque string. Ids are
  never reused.
- The instance is the node with id `instance` (kernel resource `0`).
- Users have the server's user id.
- Groups have a **key**. Local groups take the key that the instance admin
  gives. Synced groups take the Entra object id that the sync sends as SCIM
  `externalId`. A key is never reused, also after the group is deleted.
  The system group `everyone` (kernel group `0`) has the key `everyone`.

### Answers

- An accepted command answers **2xx**. A create answers **201** with the new
  `id`.
- A rejected command answers the status and the `reason` below. The body is
  `{"error": "<message>", "reason": "<code>"}`. A view that answers 404 also
  carries `"reason": "not_found"`, so the gate can tell it from a route that
  does not exist.

| Kernel `Reason` | Status | `reason` |
| --- | --- | --- |
| `Forbidden` | 403 | `forbidden` |
| `NotFoundReason` | 404 | `not_found` |
| `Invalid` | 400 | `invalid` |
| `LastAdmin` | 409 | `last_admin` |
| `Cycle` | 409 | `cycle` |
| `SystemGroup` | 409 | `system_group` |
| `SyncOnly` | 409 | `sync_only` |
| `BatchRefused{refusals}` | 200 | none: the body is `{ok: false, refusals}`, and each `reason` is a constructor name (decision 18) |

- On `/scim/v2` routes a missing target user or group answers 404, not the
  mapping above (decision 16).
- A body that fails schema validation (wrong JSON types, unknown role name)
  answers 400 `invalid` before authorization. The gate sends only
  well-formed bodies, so this order is never observed.
- A command is decided by the kernel. The server writes nothing when the
  kernel rejects it (ADR 0001).

### Roles and kernel values on the wire

- Request bodies name roles as `viewer`, `commenter`, `editor`, `manager`
  (kernel 1-4).
- A response that returns kernel values (grant tuples, audit entries, log
  entries, space directory entries) uses the encoding of
  `authz/EVALUATOR-CONTRACT.md` with two changes: each kernel id is replaced
  by the server id of that entity (user id, node id, group key, agent id,
  share-link id), and each kernel time is in milliseconds since the epoch.
  Roles and flags keep their kernel values. Example:
  `{"$": "Fact", "relation": {"$": "GrantUser"}, "object": "<node id>", "subject": "<user id>", "value": 3}`.

### Subjects in paths

A subject in a path is `<type>/<id>`: `user/<user id>`, `group/<group key>`,
`agent/<agent id>`, or `anonymous/-`.

## Commands

| Kernel command | Method and route | Body | Status |
| --- | --- | --- | --- |
| `FirstSignIn{u, synced: false, invitation}` | `POST /api/invites` by an instance admin, then `POST /api/invite/:token/accept` | invite: `{email, grants: [{node, role}]}` (**changed**: `grants` replaces `memberships`) | Accepted: the accept answers 201 and a session. Rejected: the invite create or the accept is refused, and no account exists. Grants follow rule 83. |
| `FirstSignIn{u, synced: true, invitation: None}` | Entra SSO sign-in (existing) | | Accepted: a session. Rejected: no session, no account. |
| `Grant{r, s, role}` | **new** `PUT /api/nodes/:r/grants/:subject` | `{role}` | 200 |
| `Revoke{r, s}` | **new** `DELETE /api/nodes/:r/grants/:subject` | | 200 |
| `Restrict{r}` | **new** `PUT /api/nodes/:r/restriction` | | 200 |
| `Unrestrict{r}` | **new** `DELETE /api/nodes/:r/restriction` | | 200 |
| `Publish{r}` | **new** `PUT /api/nodes/:r/publication` | | 200 |
| `Unpublish{r}` | **new** `DELETE /api/nodes/:r/publication` | | 200 |
| `CreateLink{r, expiry}` | **new** `POST /api/nodes/:r/share-links` | `{expiresAt?: ISO 8601}` | 201 `{id, token}` |
| `RevokeLink{l}` | **changed** `DELETE /api/share-links/:l` | | 200 |
| `CreateSpace{}` | **changed** `POST /api/spaces` | `{name}` | 201 `{id, ...}`. Needs `space creator` (rule 30). The server also writes the template home page `index.md` in the same transaction, so the new space holds one page that `CreateSpace` does not make. The gate reads its id with `GET /api/resolve?space=<id>&path=index.md` and adds it to the oracle side with the kernel's own `CreatePage` when it compares a `lookup` (`e2e/authz-http/homes.ts`). |
| `CreateFolder{p}` | **new** `POST /api/folders` | `{parent, name}` | 201 `{id}` |
| `CreatePage{p}` | **changed** `POST /api/pages` | `{parent, title, retryKey?}` | 201 `{id}`. See rule 57 below. |
| `DeleteResource{r}` | **new** `DELETE /api/nodes/:r` | | 200 |
| `MoveResource{r, d}` | **new** `POST /api/nodes/:r/move` | `{destination}` | 200 |
| `CreateGroup{g, synced: false}` | **new** `POST /api/groups` | `{key, name}` | 201 `{key}` |
| `CreateGroup{g, synced: true}` | **new** `POST /scim/v2/Groups` (sync) | `{externalId: key, displayName}` | 201 `{id: key}` |
| `RenameGroup{g, name}` | **new** `PATCH /api/groups/:g`; sync: `PATCH /scim/v2/Groups/:g` | `{name}`; SCIM `{Operations: [{op: "replace", path: "displayName", value}]}` | 200 |
| `DeleteGroup{g}` | **new** `DELETE /api/groups/:g`; sync: `DELETE /scim/v2/Groups/:g` | | 200 or 204 |
| `SetMembers{g, members}` | **new** `PUT /api/groups/:g/members`; sync: `PUT /scim/v2/Groups/:g` | `{members: [{type, id}]}`; SCIM `{members: [{value, type: "User" or "Group"}]}` | 200 |
| `AddMember{g, m}` | **new** `PUT /api/groups/:g/members/:subject`; sync: `PATCH /scim/v2/Groups/:g` | SCIM `{Operations: [{op: "add", path: "members", value: [{value, type}]}]}` | 200 |
| `RemoveMember{g, m}` | **new** `DELETE /api/groups/:g/members/:subject`; sync: `PATCH /scim/v2/Groups/:g` | SCIM `{Operations: [{op: "remove", path: "members", value: [{value, type}]}]}` | 200 |
| `AppointManager{g, u}` | **new** `PUT /api/groups/:g/managers/:u` | | 200 |
| `RemoveManager{g, u}` | **new** `DELETE /api/groups/:g/managers/:u` | | 200 |
| `EnableUser{u}` | `PATCH /api/users/:u`; sync: **new** `PATCH /scim/v2/Users/:u` | `{disabled: false}`; SCIM `{Operations: [{op: "replace", path: "active", value: true}]}` | 200 |
| `DisableUser{u}` | `PATCH /api/users/:u`; sync: **new** `PATCH /scim/v2/Users/:u` | `{disabled: true}`; SCIM `active` `false` | 200 |
| `DeleteUser{u}` | **new** `DELETE /api/users/:u`; sync: **new** `DELETE /scim/v2/Users/:u` | | 200 or 204 |
| `ProvisionUser{u, active}` (sync) | **new** `POST /scim/v2/Users` with a work email that no account has | `{externalId: <fresh Entra object id>, userName, active, emails: [{type: "work", value: <fresh unused email>, primary: true}], displayName}` | 201 `{id}`: the new Sotai user id. The server picks the id, so `u` names the user only for the gate. An `active: false` user is disabled by the sync. |
| `ConvertUser{u}` (sync) | **new** `POST /scim/v2/Users` with a work email that a local account has | The same body, with a fresh `externalId` and the work email of local user `u`. `active` is `true`. | 201 `{id}`: the Sotai id of `u`. Refusals keep the mapping above: an admin target answers 403 `forbidden`. |
| `AddAdmin{u}` | `PATCH /api/users/:u` | `{isAdmin: true}` | 200 |
| `RemoveAdmin{u}` | `PATCH /api/users/:u` | `{isAdmin: false}` | 200 |
| `GrantCreator{s}` | **new** `PUT /api/space-creators/:subject` | | 200 |
| `RevokeCreator{s}` | **new** `DELETE /api/space-creators/:subject` | | 200 |
| `CreateAgent{maximum, scopes}` | **new** `POST /api/agents` | `{maximum: role, scopes: null or [node id]}` | 201 `{id, token}` |
| `EditAgent{a, maximum, scopes}` | **new** `PATCH /api/agents/:a` | `{maximum, scopes}` | 200 |
| `RevokeAgent{a}` | **new** `DELETE /api/agents/:a` | | 200 |
| `AdminBatch{changes}` | **new** `POST /api/admin/access/batch`, a cookie session of an instance admin | `{changes: [{space, subject: {type, id}, role}]}`; `role` is `viewer`, `commenter`, `editor`, `manager` (`SpaceGrant`) or `none` (`SpaceRevoke`) | 200 `{ok: true}`, or 200 `{ok: false, refusals: [{index, reason}]}` with the kernel `Reason` name. See decision 18. |

The existing `PATCH /api/users/:u` and `/api/me/tokens` routes stay only if
they answer as this table states. Layer 2 removes routes that bypass the
kernel (`POST /api/access/bulk`, `PUT /api/pages/:id/access`,
`PATCH /api/spaces/:space` visibility, `/api/spaces/:space/members`), or
makes them call the same kernel commands.

### Rule 57: server-picked page ids and the retry key

- `POST /api/pages` does not accept an `id` field. A body with `id` answers
  400 `invalid` for every value, also when a page with that id exists. The
  answer never depends on whether the id exists, so it reveals nothing.
- The current route answers 409 "a page with this id already exists" when
  the id exists in another space or kind (`server/routes.ts`, near line
  800). That answer reveals a hidden page. Layer 2 removes it.
- An offline device sends its local ULID as `retryKey`. The server keeps the
  first answer of each (actor, retryKey) pair. A repeated request from the
  same actor with the same `retryKey` answers 200 with the same page id and
  creates nothing. The key of another actor is independent, so a retry key
  never reveals another actor's page.

## Views

| Kernel view | Method and route | Answer |
| --- | --- | --- |
| `read_answer`, `recheck`, `check` | **new** `GET /api/nodes/:r` | 200 `{id, type, role, can}` when the request can read `r` (`Found` or `FoundByAdminRead`), else 404. `type` is `instance`, `space`, `folder` or `page`. `role` is the role name of `recheck`. `can` maps each action (`read`, `comment`, `create`, `edit`, `move`, `delete`, `share`, `manage`, `audit`) to the result of `check`. |
| `lookup` | **new** `GET /api/nodes?type=<type>&within=<r>&can=<action>` | 200 `{ids}`: the ids that `lookup` returns, in any order. 404 when `within` is given and the request cannot read it (`LookupNotFound`). `can` defaults to `read`; `within` is optional. |
| `list_grants` | **new** `GET /api/nodes/:r/grants` | 200 `{grants: [Fact]}` for `GrantResults`, 404 for `GrantsNotFound`. Any order. |
| `audit` | **new** `GET /api/nodes/:space/audit` | 200 `{entries: [AuditEntry], people}` in kernel order (newest first). Each entry also has `time`, the ISO 8601 instant of the event that wrote it (ADR 0047, Access history). The order stays the kernel's even where two recorded times disagree with it. `people`, when present, lists `{id, name}` for people that the entries name, and no one else. Without `time`, the entries equal the kernel's, which include every Restrict, Unrestrict, Grant and Revoke by a person on a folder or page (rule 140). A reader without rights gets an empty list, as the kernel returns, for every id. |
| `agent_audit` | **new** `GET /api/agents/:a/audit` | 200 `{entries: [AuditEntry]}`, as above. |
| `space_directory` | **new** `GET /api/space-directory` | 200 `{spaces: [SpaceInfo]}`, any order. |
| `group_names` | **new** `GET /api/me/groups` | 200 `{groups: [group key]}` of the signed-in user, any order. |
| `group_info` | **new** `GET /api/groups/:g` | 200 `{members: [Fact], synced}` for `GroupDetails`, 404 for `GroupNotFound`. |
| `admin_membership_audit` | **new** `GET /api/admin-membership-log` | 200 `{entries: [AdminMembershipEntry]}` in kernel order; empty for a reader without rights. |
| `apply_live`, `tick` | WebSockets `/collab/:id`, `/events` | Not in this gate. A socket gate must cover rule 43. |
| `reachable` | none | Kernel internal. |

Every read route also answers anonymous requests and requests with
`?share=`. Search, backlinks, graph, tags and the tree must list only
resources that `GET /api/nodes/:r` answers 200 for (rule 41). This gate does
not check them.

## Decisions

The operator decided each question on 2026-10-20 and accepted the reading
stated here. Items 6 and 7 record the chosen answer.

1. **Sync channel.** INTENT names "the Entra sync" as an actor but no
   protocol. This contract uses SCIM 2.0 routes with a bearer token
   (`SOTAI_SCIM_TOKEN`), because Entra provisioning pushes SCIM. A pull from
   Microsoft Graph has no route to test.
2. **Log routes for readers without rights.** The kernel returns an empty
   list. The contract answers 200 with an empty list for every id, so a
   hidden space and a missing space look the same. A 404 would also hide
   the space, but the kernel's answer does not tell the gate when to expect
   it.
3. **Who creates invitations.** The kernel lets any user be an inviter
   (rule 83 checks the inviter's authority at sign-in). The sign-in slice
   lets only instance admins create invitations (sign-in gate item 5). The
   gate sends only invitations from active instance admins. Should space
   managers invite?
4. **First sign-in of an existing synced user.** Over HTTP this is a normal
   sign-in, not a refused first sign-in. The gate does not send it.
5. **Known users who never signed in.** The kernel seed has user 5 known but
   not active. HTTP has no such state. The gate realizes user 5 as an
   accepted invitation followed by an admin disable. The kernel treats both
   states the same for every command and view the gate sends; the gate does
   not prove this. One command breaks it: a sync enable of such a user makes
   the user active in the kernel, but the server keeps the admin's disable.
   The gate does not send that command.
6. **Folders.** The current server has folders only as Git directories,
   pages only as files, and no folder grants. The contract needs folders and
   pages as nodes with server ids and parents. Decision: a node table maps
   each server id and its parent to a Git path. The Git tree stays the
   content store.
7. **Agents and personal access tokens.** The contract makes every agent a
   bearer token with a ceiling (`/api/agents`). The current
   `/api/me/tokens` has `read` and `write` scopes and no ceiling. Decision: MCP
   OAuth connections also become agents with a ceiling.
8. **Agent tokens after the owner is enabled again.** The kernel keeps the
   agent live, so the token must work again. The sign-in gate item 12 only
   requires refusal while the owner is disabled.
9. **`Invalid` status.** The contract uses 400 for every `Invalid`,
   including a reused group key. 409 would be more usual for the key, but
   the kernel has one reason, so the contract has one status.
10. **Retry key scope.** The contract scopes a retry key to the actor (user
    or agent). INTENT rule 57 says only "one-time retry key". Scoping to the
    user, not the agent, would let two agents of one user collide.
11. **Grants to anonymous.** The kernel decides `Grant` with grantee
    `Anonymous`. The contract gives it the path `anonymous/-`. Should the
    route exist at all?
12. **Share-link create body.** Operator, 2026-10-20: the body of
    `POST /api/nodes/:r/share-links` is strict. Any field other than
    `expiresAt`, including `mode`, answers 400 `invalid`, and no link is
    created.
13. **Agent revokes its owner's link.** Operator, 2026-10-20: an agent may
    revoke a share link that its owning user created, within its ceiling.
    An agent whose ceiling allows the revoke (an `editor` ceiling) succeeds.
    An agent with a `viewer` ceiling is refused, and the link keeps working.
14. **Sync identity commands** (spec revision 14, rules 95-104). One route,
    `POST /scim/v2/Users`, carries both. The work email decides (rule 99):
    no account with that email provisions, a local account converts. The
    gate sends these cases and does not send the rest, because HTTP has no
    request for them:
    - A provisioning refusal for a zero, known or deleted id. The server
      picks the id of a new user, so the request cannot name one.
    - A conversion of an unknown or deleted user. A work email without a
      local account is a provisioning request.
    - A conversion of a synced user. A work email that a synced user holds
      answers SCIM 409 (`uniqueness`) before the kernel runs. The kernel's
      `Invalid` has no request that reaches it.
    - Any actor except the sync. The SCIM token is the only credential of
      the route.

    Sessions and object ids. The `externalId` of a provisioning or a
    conversion is a fresh lower-case GUID, the Entra object id (`oid`). The
    gate signs in through Entra with that `oid` (the opt-in claim of the OIDC
    mock) and the work email, as soon as the user is active and whenever the
    user needs a session. Rule 98: the sign-in opens the Sotai account that
    the sync made or converted (the same id), and no new user. A converted
    user loses its sessions first (rule 100), so the gate drops its cookie
    and signs in again. A user provisioned with `active: false` has no
    session until a Sync `EnableUser`; requests as that user are not run.
    Agent tokens of a converted user keep working (rule 100).
15. **Payload `active` of a conversion.** The kernel's `ConvertUser` changes
    nothing but `SyncedUser`; an inactive account stays inactive and a
    locally disabled account stays locally disabled. The gate always sends
    `active: true`, Entra's normal case. A conversion that sends
    `active: false` is two kernel commands on the server, `ConvertUser` then
    `DisableUser`. The gate does not send it, because no single kernel
    command stands for it.
16. **Missing targets on SCIM routes.** Operator, 2026-10-29: on `/scim/v2`
    routes only, a sync request whose path names a user that is unknown or
    removed, or a group that does not exist, answers **404** with a SCIM
    error body and no kernel `reason`. Entra treats a 404 `DELETE` as done.
    A user is missing when it is not `KnownUser` or is `UserDeleted`. A group
    is missing when it is neither `0` (`everyone`), a local group nor a
    synced group. This replaces the kernel's `Invalid` (400) for these
    cases: `EnableUser`, `DisableUser` and `DeleteUser` of a missing user,
    and `RenameGroup`, `DeleteGroup`, `SetMembers`, `AddMember` and
    `RemoveMember` of a missing group. An existing local user or group still
    reaches the kernel and gets its refusal (`Invalid` 400, `SyncOnly` 409,
    and so on). `/api` routes are unchanged. A member named in a body is not
    the target: an unknown member user or group keeps the kernel mapping.
17. **First sign-in of a deleted id.** The kernel never reuses a user id, so
    a `FirstSignIn` of a deleted user is `Invalid`, local or Entra. HTTP
    cannot name the id: a removed user frees its email, so an invitation to
    that email followed by an acceptance, or an Entra sign-in with that
    email, makes a new account with a new id (ADR 0012: a new sign-in
    creates a new user). The gate sends neither form, as for a provisioning
    of a deleted id (decision 14).
18. **Admin batch** (revision 15, rules 105 to 111, 117 and 118; oracle tag
    `spec-frozen-6`). The server owner confirmed this mapping on 2026-10-29.
    The request shape is the one of `shared/accessBatch.ts` (the type that
    the access matrix page sends).
    - **Request.** `POST /api/admin/access/batch` with
      `{changes: [{space, subject: {type, id}, role}]}`. `subject.type` is
      `user`, `group`, `agent` or `anonymous` (`anonymous` has the id `-`).
      `role` `none` is a `SpaceRevoke`; a role name is a `SpaceGrant`.
    - **Accepted.** If every change is allowed, the answer is 200
      `{ok: true}`. The batch is one event, and the changes apply in list
      order, so a later change to the same space and subject wins (rule 118).
    - **Refused by index.** If at least one change is refused, the answer is
      200 `{ok: false, refusals: [{index, reason}]}`, and nothing applies.
      `refusals` lists every refused change in list order. `index` counts
      from 0. `reason` is the name of the kernel `Reason` constructor, not
      the lower-case code of the "Answers" table: a change is decided on
      the state before the batch (rule 118), so `Forbidden`, `NotFoundReason`
      and `Invalid` occur. A folder or page target, or a
      recipient that is no user and no group (an agent, `anonymous`), is
      `Invalid` (rule 109); a target that nobody can read, such as a missing
      or deleted space, is `NotFoundReason`.
    - **Other rejections** of a person: `Forbidden` (a person who is no
      admin) answers 403, and `Invalid` (an empty batch, rule 117) answers
      400. The gate checks the status only. A session of a person who is not
      active gets 401.
    - **Bearer header.** Any `Authorization: Bearer` header on this route is
      refused with 403 before authentication: an agent token (rules 106, 111),
      the SCIM token (rule 111), and also an unusable token. The answer is
      never 401 and never 2xx.
    - **Not sent.** A `SpaceGrant` with a role outside 1-4: `none` stands for
      the revoke, and an unknown role name fails the whole body (see
      "Answers"). The sign-in system submits no batch.
    - **Read back.** After a batch of an admin, the gate reads the grants and
      the space audit of up to three touched spaces, as that admin. A refused
      batch must change neither (rule 110). An accepted one must show its
      changes in order, one audit entry for each (rule 118).
    - **Admin read** (rules 105 and 107). `GET /api/nodes/:r` answers 200 for
      an active admin on every live resource, with `role` `viewer` at least
      and `can.read` true. No documented route exposes the kernel's
      `FoundByAdminRead` marking, so this gate does not check it. The
      audit entry of rule 107 is written by the content routes
      (`e2e/access-matrix/ROUTES.md`); the access matrix gate owns it.
19. **Routes that refuse any Bearer header before authentication.** Source:
    the server owner, 2026-10-29 (for the first route also
    `docs/adr/0012-user-removal.md`). Exactly three routes refuse any
    `Authorization: Bearer` header with 403 before they authenticate:
    `DELETE /api/users/:id`, `GET /api/admin/access/matrix` and
    `POST /api/admin/access/batch` (decision 18). An agent token, the SCIM
    token, and also an unusable token (revoked, or its owner disabled) get
    403 there, never 401. Every other cookie-only route authenticates first:
    an unusable credential gets 401 and a valid token gets 403 (the
    kernel's `Forbidden`). The gate applies the early 403 to these routes
    only. It sends the first and the third; the matrix route is a read with
    no kernel view.
