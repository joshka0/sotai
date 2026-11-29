# SCIM gate (layers L1 to L3)

This gate checks the SCIM endpoint (`/scim/v2/Users`, `/scim/v2/Groups`)
through real HTTP: the read side (L1, items 1 to 34), user provisioning and
conversion, user updates and group writes (L2 and L3, items 35 to 69). The test
contract is [FAILURE-LIST.md](FAILURE-LIST.md) (69 failure modes),
`authz/INTENT.md` rules 95 to 104, and Microsoft's sample
requests from
[Tutorial: Develop a SCIM endpoint](https://learn.microsoft.com/en-us/entra/identity/app-provisioning/use-scim-to-provision-users-and-groups).
The gate does not read `server/authorization/scim*.ts` or `server/auth/accounts.ts`.

## Run it

```sh
npm run gate:scim
```

You need Node 24 or later and a running Docker daemon with Compose. The gate
reuses the stack of `e2e/authz-http` (`ServerTarget`): PostgreSQL, Redis and
the OIDC mock of `e2e/auth`, the repository server with `FOLIO_SCIM_TOKEN` set.
It uses the same ports (4880, 4881, 5480, 6380, 8088, 4884), so it cannot run
beside another gate. The server log goes to
`e2e/authz-http/artifacts/server.txt`.

The gate writes `e2e/scim/report.md`: verdict, reproduce command, one row per
failure list item, one row per check, and the text of each failure. It exits 0
only when every check passes, none is blocked, and the setup had no problem.

## How it works

1. The stack starts. A second server without `FOLIO_SCIM_TOKEN` runs once for
   item 1, then stops.
2. The real server starts. The gate builds this state through HTTP routes:
   the bootstrap admin (sign-up), a local password account (invitation),
   five Microsoft users (`ms.alice` to `ms.erin`, through the OIDC mock, each
   with its own `oid` claim),
   `bob` disabled and `carol` removed through `PATCH` and `DELETE` on
   `/scim/v2/Users/:id`, one local group (`POST /api/groups`), and 111 synced
   groups (`POST /scim/v2/Groups`; more than 100, so the page cap shows).
3. Read checks run first, then checks that change groups, then the write
   checks (items 35 to 69), then the refusal check, then the database-down
   check, then the two sweeps (items 6 and 7) over every response that the run
   recorded. The write checks add users and groups, so they run after every
   check that counts them. Each write check makes its own accounts and groups
   (`world.ts`); it never converts the fixture accounts of step 2.

The write checks use real credentials, not database rows. A local account
signs in with its password, creates a personal access token, an agent and an
OAuth connection (dynamic client, consent, code exchange); the conversion is a
`POST /scim/v2/Users`. A provisioned or converted user then signs in through
Microsoft with `oid` equal to the `externalId` that the sync sent. Sotai-side
state comes from `/api/users`, `/api/me/groups`, `/api/nodes/:id`, the page
history route, and the `audit_log` table (read with `psql` in the database
container, as `e2e/user-removal` does).

### The `oid` claim of the OIDC mock

`e2e/auth/mock-oidc.mjs` puts an `oid` claim into the ID token and the
userinfo answer only when the `/control` body carries `oid` (a lower-case
GUID; anything else answers 400). A body without `oid` gives the same claims
as before, so the gates `e2e/auth`, `e2e/authz-http` and `e2e/onboarding`,
which never send it, see the same tokens. This gate sends `oid` through its own
sign-in helper (`world.ts`, `signInWithMicrosoft`), because `auth.sso` of
`e2e/auth/client.ts` cannot.

A check that needs a fixture that is missing is **BLOCKED**, not skipped. A
blocked check fails the run, because it protects nothing. Every negative
check has a positive control (the same request must find the resource when it
should), so a check cannot pass because a route answers nothing.

## Failure list coverage

All 69 items have a check. Items 14 and 35 to 69 were added with L2 and L3; the
table lists them.

| Items | Check |
| --- | --- |
| 1 | `1` (server started without the token) |
| 2, 3, 4, 5 | `2`, `3`, `4`, `5` |
| 6, 7 | `6`, `7` (sweeps over all responses) |
| 8 | `8` (seven refused writes) |
| 9 | `9` (database container stopped) |
| 10 to 13, 15, 16 | `10`, `11`, `12`, `13`, `15`, `16` |
| 17 to 22 | `17` to `22` |
| 23 to 29 | `23` to `29` |
| 30 to 34 | `30` to `34` |
| 14 | `14` (`externalId` equals the `oid` of the sign-in; replaces `14-partial`) |
| 35 to 42 | `35` to `42` (`checks-provision.ts`) |
| 43, 48 to 50, 52 to 54 | `43`, `48` to `50`, `52` to `54` (`checks-convert.ts`) |
| 44 to 47, 51 | `44` to `47`, `51` (`checks-credentials.ts`) |
| 55 to 59 | `55` to `59` (`checks-patch.ts`) |
| 60 to 69 | `60` to `69` (`checks-groupwrite.ts`) |

Microsoft sample checks: `ms-user-404` (error body of the sample), `ms-group-create`
(POST with the ADSCIM group schema), `ms-group-members` (PATCH `Add` and `Remove`
members with a bare value), PascalCase `Replace` on `active` (seed, checks 13 and 15)
and on `displayName` (check 25), the Test Connection requests (checks 17 and 27), `ms-user-create` (sample POST body
with the enterprise schema, `roles` and `meta`), `ms-user-patch` (the
multi-valued email and single-valued `userName` PATCH bodies).

## Not covered

| What | Reason | Future action |
| --- | --- | --- |
| Rule 100: conversion "closes its live connections" (sockets) | The failure list has no item for it (item 46 names browser sessions only). A check needs a WebSocket or `/events` stream that the gate keeps open across the conversion. | Add with `e2e/authz-sockets` style helpers when the list names it. |
| `GET /ServiceProviderConfig`, `/Schemas`, `/ResourceTypes` (Microsoft samples) | The failure list has no item for them; the gate cannot say what a correct answer holds. | Add an item, then a check. |

## Decisions where the failure list is ambiguous

- Item 1: a server that refuses to start without the token passes only when
  its output names `FOLIO_SCIM_TOKEN`. A running server must answer 401, 403 or 503.
- Item 8: the list names no refusal to provoke. Check `8` sends seven refused
  writes (duplicate group key, `DELETE /Groups/everyone`, unknown user, removed
  user, local group, local group rename, local account). Every refusal must
  carry `reason`, except the two that name a missing user in the path: they
  answer 404 with a SCIM error body and no `reason` (operator decision
  2026-10-29, `authz-http/CONTRACT.md` decision 16). At least one refusal must
  carry a kernel reason.
- Item 9: the gate stops the database container (found by port 5480) and asks
  for resources with the valid token. The check is BLOCKED if no 5xx comes back
  (for example the server exits).
- Item 11: "no other system account" is checked as: the list holds exactly the
  four synced users that are not removed.
- Items 18, 19, 26: read as `externalId` is case-exact; `userName`, the email
  filters and `displayName` ignore case.
- Item 22: a missing quote must answer 400. Microsoft's own page shows
  `filter=externalId eq jyoung` without quotes; the gate follows the failure list.
- Item 29: the gate provokes the kernel refusal with a duplicate key and with a
  re-created deleted key (keys are never reused). It is BLOCKED if neither is refused.
- Item 32: the cap is exactly 100 when more groups exist. A non-integer `count`
  or `startIndex` may answer 200 or a 400 SCIM error; 5xx fails.
- Group `id` and `externalId` are the same key (`CONTRACT.md` of `authz-http`).
- Item 14: a signed-in user's `externalId` must equal the `oid` claim of its
  ID token (the mock sends `oid` and `sub`; the server prefers `oid`).
- Item 35: the answer must carry the User schema and `meta.resourceType: "User"`
  next to the four fields the list names.
- Item 36: an instance admin's enable of a provisioned inactive user is
  refused with any 4xx; the sync's enable is the positive control.
- Items 37, 41, 44: "in `everyone`", "opens the account" and "keeps its grants"
  are read through a real Microsoft sign-in (`/api/me/groups`, `/api/nodes/:id`).
  Check 41 also signs in with an email claim that differs from the work email
  (rule 98: the `oid` is the join key).
- Item 40: a second POST with a known `externalId` passes when it answers 409,
  or 2xx with the existing user's id; it fails when it creates a user or
  answers 5xx. Same for the `externalId` of a Microsoft user.
- Items 43, 50: conversion answers 200 or 201 with the account's own `id`.
- Item 51: the entry has `actor_id` null, names `scim` or `sync` in `meta`,
  holds the `externalId`, has a time, and holds none of the email, the email's
  local part, the invited name, the sent display name or the `userName`.
  Writing is fire-and-forget on the server, so the check polls up to 10 s.
- Item 52: a conversion of a disabled account may answer 2xx (stays disabled) or
  4xx; it must not answer 5xx, show `active: true`, or enable the account.
- Items 55, 56, 59, 62, 63, 65, 67: PATCH and PUT of users and groups may
  answer 200 or 204; item 64 requires exactly 204 with no body.
- Item 57: a refused PATCH of a local account is any 4xx with a `reason`.
- Item 69: the refused operation is an add of a local account, or of an
  unknown user, to a synced group. The group must keep both members and name.
- Known deviation from Microsoft's "store as sent" guideline: Sotai stores
  email addresses lower-cased (`users.email` is citext). `ms-user-patch` and
  any email comparison against Sotai compare case-insensitively.
- `PATCH` and `DELETE` on users are used to build state. If they fail, the
  checks that depend on them report BLOCKED or FAIL.

## Limits

- `npm run typecheck` does not include `e2e/`. The gate files were checked
  with `tsrs` and an ad hoc config that includes `e2e/scim/*.ts`.
- The L2 and L3 checks (items 35 to 69 and the oid check 14) were written
  without Docker and have not run. The first run may show harness errors (a
  wrong guess about an answer shape) as FAIL. Decide per failure whether the
  harness or the product is wrong.
- `report.md` is generated; do not edit it by hand.
