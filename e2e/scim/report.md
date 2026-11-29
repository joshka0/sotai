# SCIM gate (layers L1 to L3)

Verdict: **PASS**. 74 of 74 checks pass; 0 fail; 0 blocked; 0 setup problems.

- Reproduce: `npm run gate:scim`
- Commit: 8c5c86c8c0daf7fa05c0ad00f962b6b3b56ee4dc. Date: 2026-11-02T01:19:33.675Z.
- Target: the repository server (`server/index.ts`) with PostgreSQL 17, Redis 7 and the OIDC mock of `e2e/auth/compose.yaml`, Compose project `folio-http-gate-75136-7a0c7f24`.
- Server resets: 1. Mean start time: 5.5 s. Server log: `e2e/authz-http/artifacts/server.txt`.

## Failure list items

| Item | Failure | Result | Checks |
| --- | --- | --- | --- |
| 1 | A request without `FOLIO_SCIM_TOKEN` set on the server is accepted. | PASS | 1 |
| 2 | A request with a wrong, missing or non-Bearer token is accepted. | PASS | 2 |
| 3 | A 401 answer has no SCIM error body or is not `application/scim+json`. | PASS | 3 |
| 4 | A body sent as `Content-Type: application/scim+json` is refused (415) or not parsed. | PASS | 4 |
| 5 | A malformed JSON body answers 500 instead of 400 `invalidSyntax`. | PASS | 5 |
| 6 | A response (success or error) is not `application/scim+json`. | PASS | 6 |
| 7 | An error body lacks `schemas: [urn:ietf:params:scim:api:messages:2.0:Error]` or `status` as a string. | PASS | 7 |
| 8 | A kernel refusal on a SCIM write loses its `reason` code. | PASS | 8 |
| 9 | A 500 answer leaks the internal error message. | PASS | 9 |
| 10 | A local email-and-password account appears in `GET /scim/v2/Users`. | PASS | 10 |
| 11 | The public visitor or another system account appears. | PASS | 11 |
| 12 | A removed user (`UserDeleted`) appears. | PASS | 12 |
| 13 | A disabled synced user is missing (it must appear with `active: false`). | PASS | 13 |
| 14 | A synced user who signed in through Microsoft lacks `externalId` equal to its Entra object id. | PASS | 14 |
| 15 | `id` is not the Folio user id that `DELETE` and `PATCH /scim/v2/Users/:id` accept. | PASS | 15 |
| 16 | `GET /scim/v2/Users/:id` answers 200 for an unknown id, a local account, or a removed user (must be 404). | PASS | 16 |
| 17 | `filter=userName eq "<random>"` answers anything but 200 with `totalResults: 0` and `Resources: []` (Test Connection). | PASS | 17 |
| 18 | `filter=externalId eq "<oid>"` misses the matching user, or matches by case-insensitive compare. | PASS | 18 |
| 19 | `userName`, `emails.value` and `emails[type eq "work"].value` compare case-sensitively. | PASS | 19 |
| 20 | Two clauses joined by `and` (any case) do not both apply. | PASS | 20 |
| 21 | A quoted value with `\"` or spaces inside is cut or mis-parsed. | PASS | 21 |
| 22 | An unknown attribute, an operator other than `eq`, a missing quote, or a trailing `and` answers 200 or 500 (must be 400 `invalidFilter`). | PASS | 22 |
| 23 | A local group, or the system group `everyone`, appears in `GET /scim/v2/Groups`. | PASS | 23 |
| 24 | `displayName` of a group created by `POST /scim/v2/Groups` is not the sent `displayName`. | PASS | 24 |
| 25 | After `PATCH` with `replace displayName`, `GET` still shows the old name. | PASS | 25 |
| 26 | `filter=displayName eq "<name>"` is case-sensitive or misses the group. | PASS | 26 |
| 27 | `excludedAttributes=members` answers 400. | PASS | 27 |
| 28 | `GET /scim/v2/Groups/:key` answers 200 for an unknown or local group. | PASS | 28 |
| 29 | A refused `POST /scim/v2/Groups` (kernel reject) still stores the display name. | PASS | 29 |
| 30 | `totalResults` counts only the page, not all matches. | PASS | 30 |
| 31 | `startIndex` is not 1-based, or values below 1 are not treated as 1. | PASS | 31 |
| 32 | `count` above 100 returns more than 100, `count=0` returns resources, or a non-integer answers 500. | PASS | 32 |
| 33 | `itemsPerPage` differs from the length of `Resources`. | PASS | 33 |
| 34 | The order changes between two identical requests. | PASS | 34 |
| 35 | The answer is not 201 with the full user resource (`id`, `externalId` equal to the sent one, `active`, work email). | PASS | 35 |
| 36 | `active: false` (boolean or the string `"False"`) gives an active user, or a user that an instance admin can enable (rules 95, 102). | PASS | 36 |
| 37 | A provisioned user is not in `everyone`, cannot be added to a synced group, or cannot receive a grant while active. | PASS | 37 |
| 38 | A body without a work email (`emails[type eq "work"]`) creates a user; it must answer 400. | PASS | 38 |
| 39 | `userName` is used to find or match an account (rule 99). | PASS | 39 |
| 40 | A second `POST` with the same `externalId` creates a second user. | PASS | 40 |
| 41 | A Microsoft sign-in whose `oid` equals the `externalId` creates a new account instead of opening the provisioned one (rule 98). | PASS | 41 |
| 42 | The display name ignores `displayName`, then `name.formatted`, then `givenName familyName`, in that order. | PASS | 42 |
| 43 | A non-admin local account is not converted: a new user appears instead, or the request fails. | PASS | 43 |
| 44 | The converted account changes id, or loses grants, group memberships, agents or page history (rule 96). | PASS | 44 |
| 45 | The old password still signs in after conversion (rule 100). | PASS | 45 |
| 46 | A browser session of the account stays valid after conversion (rule 100). | PASS | 46 |
| 47 | A personal access token or connected OAuth app of the account stops working at conversion (rule 100). | PASS | 47 |
| 48 | An instance admin account, active or disabled, is converted (rules 96, 103). It must be refused with 403 `forbidden`. | PASS | 48 |
| 49 | An account that is already synced under another `externalId` is converted again (rule 97). It must answer 409. | PASS | 49 |
| 50 | The work email matches case-sensitively (rule 99). | PASS | 50 |
| 51 | Conversion writes no `user.converted` audit entry, or the entry holds an email or other personal data (rule 101). | PASS | 51 |
| 52 | A locally disabled account becomes active by conversion. | PASS | 52 |
| 53 | After conversion the sync cannot disable, enable or delete the account (rule 96). | PASS | 53 |
| 54 | After an admin removes the admin role, the sync still cannot convert the account (rule 104). | PASS | 54 |
| 55 | `op` in any case (`Replace`, `replace`) or a pathless `value` object is refused. | PASS | 55 |
| 56 | `active` as the string `"False"` or `"True"` is refused or read wrongly. | PASS | 56 |
| 57 | A `displayName` or work-email change of a local account succeeds (Sync must not change local accounts). | PASS | 57 |
| 58 | A work-email change to an address that another account holds succeeds; it must answer 409. | PASS | 58 |
| 59 | Unsupported attributes (`userName`, `name.givenName`) make the request fail. | PASS | 59 |
| 60 | `POST` does not answer 201 with the full group, or ignores `members` in the body. | PASS | 60 |
| 61 | A member sent as a bare `{value}` (no `type`) is refused, for a user id or a synced group key. | PASS | 61 |
| 62 | `PATCH` `remove` with path `members[value eq "<id>"]` and no value leaves the member in the group. | PASS | 62 |
| 63 | `PATCH` `remove` with path `members` and no value does not empty the group. | PASS | 63 |
| 64 | `PATCH` answers with a body or a status other than 204. | PASS | 64 |
| 65 | A pathless `replace` with `{"displayName": ...}` does not rename. | PASS | 65 |
| 66 | A `replace` of `externalId` to another value succeeds; it must answer 400. | PASS | 66 |
| 67 | `PUT` without `members` keeps the old members. | PASS | 67 |
| 68 | `DELETE` answers other than 204, or the group still lists. | PASS | 68 |
| 69 | A refused operation inside a multi-operation `PATCH` keeps the earlier operations (the request must change nothing). | PASS | 69 |

## Checks

| Check | Items | Result | What it proves |
| --- | --- | --- | --- |
| 1 | 1 | PASS | A server without FOLIO_SCIM_TOKEN refuses every SCIM request |
| 2 | 2 | PASS | A wrong, missing or non-Bearer token is refused with 401, and nothing changes |
| 3 | 3 | PASS | A 401 answer is a SCIM error body of type application/scim+json |
| 4 | 4 | PASS | A body sent as application/scim+json is accepted and parsed |
| 5 | 5 | PASS | A malformed JSON body answers 400 invalidSyntax, not 500 |
| 6 | 6 | PASS | Every SCIM response with a body, success or error, is application/scim+json |
| 7 | 7 | PASS | Every error body has the Error schema and status as a string |
| 8 | 8 | PASS | A refused SCIM write keeps its reason code |
| 9 | 9 | PASS | A 5xx answer does not leak the internal error message |
| 10 | 10 | PASS | Local email-and-password accounts are not listed |
| 11 | 11 | PASS | GET /Users lists exactly the synced users, so no visitor or system account |
| 12 | 12 | PASS | A removed user (UserDeleted) is not listed |
| 13 | 13 | PASS | A disabled synced user is listed with active false |
| 14 | 14 | PASS | externalId of a synced user is the Entra object id (oid claim) of its sign-in |
| 15 | 15 | PASS | A user id is the Folio user id, and DELETE and PATCH take it |
| 16 | 16 | PASS | GET /Users/:id answers 404 for an unknown id, a local account and a removed user |
| 17 | 17 | PASS | Test Connection: a filter on a random userName answers 200 with no resources |
| 18 | 18 | PASS | filter externalId eq matches the exact value only |
| 19 | 19 | PASS | userName, emails.value and emails[type eq "work"].value compare case-insensitively |
| 20 | 20 | PASS | Two clauses joined by and (any case) both apply |
| 21 | 21 | PASS | A quoted value with escaped quotes, spaces or the word and is read whole |
| 22 | 22 | PASS | A malformed or unsupported filter answers 400 invalidFilter |
| 23 | 23 | PASS | GET /Groups lists the synced groups only: no local group and no everyone |
| 24 | 24 | PASS | displayName of a group is the displayName that POST /Groups sent |
| 25 | 25 | PASS | After PATCH replace displayName, GET shows the new name (lower-case and PascalCase op) |
| 26 | 26 | PASS | filter displayName eq finds the group and ignores case |
| 27 | 27 | PASS | excludedAttributes=members does not make the request fail |
| 28 | 28 | PASS | GET /Groups/:key answers 404 for an unknown or local group |
| 29 | 29 | PASS | A refused POST /Groups does not store its display name |
| 30 | 30 | PASS | totalResults counts all matches, not the page |
| 31 | 31 | PASS | startIndex is 1-based; values below 1 count as 1 |
| 32 | 32 | PASS | count is capped at 100, count=0 returns no resources, a non-integer is not a 500 |
| 33 | 33 | PASS | itemsPerPage equals the number of Resources |
| 34 | 34 | PASS | The order is the same between identical requests and across page sizes |
| 35 | 35 | PASS | POST /Users of a new work email answers 201 with the full user resource |
| 36 | 36 | PASS | A user provisioned with active false (boolean or "False") is disabled, and only the sync enables it |
| 37 | 37 | PASS | A provisioned user is in everyone, can join a synced group and can receive a grant |
| 38 | 38 | PASS | POST /Users without a work email answers 400 and creates nothing |
| 39 | 39 | PASS | userName never finds or matches an account: a userName equal to a local email provisions a new user |
| 40 | 40 | PASS | A second POST /Users with the same externalId creates no second user |
| 41 | 41 | PASS | A Microsoft sign-in with the oid of a provisioned user opens its account |
| 42 | 42 | PASS | The display name is displayName, else name.formatted, else "givenName familyName" |
| 43 | 43 | PASS | POST /Users with the work email of a non-admin local account converts that account |
| 44 | 44 | PASS | Conversion keeps the id, grants, group memberships, agents and page history |
| 45 | 45 | PASS | After conversion the old password does not sign in |
| 46 | 46 | PASS | After conversion the browser sessions of the account are refused |
| 47 | 47 | PASS | A personal access token and an OAuth connection keep working after conversion, until the sync disables the user |
| 48 | 48 | PASS | An instance admin, active or disabled, is not converted: 403 forbidden |
| 49 | 49 | PASS | An account that is already synced is not converted again: 409 |
| 50 | 50 | PASS | The work email matches a local account without regard to case |
| 51 | 51 | PASS | Each conversion writes one user.converted audit entry without personal data; a refused one writes none |
| 52 | 52 | PASS | A locally disabled account stays disabled after conversion |
| 53 | 53 | PASS | After conversion the sync can disable, enable and delete the account |
| 54 | 54 | PASS | After an admin removes the admin role, the sync converts the account |
| 55 | 55 | PASS | PATCH accepts op in any case and a pathless value object |
| 56 | 56 | PASS | active as the string "False" or "True" is read as a boolean |
| 57 | 57 | PASS | The sync cannot change the display name or work email of a local account |
| 58 | 58 | PASS | A work-email change to an address that another account holds answers 409 |
| 59 | 59 | PASS | Unsupported attributes (userName, name.givenName) do not make PATCH fail |
| 60 | 60 | PASS | POST /Groups answers 201 with the full group and applies the members of the body |
| 61 | 61 | PASS | A member sent as a bare {value} (user id or synced group key) is accepted |
| 62 | 62 | PASS | PATCH remove with path members[value eq "<id>"] and no value removes that member |
| 63 | 63 | PASS | PATCH remove with path members and no value empties the group |
| 64 | 64 | PASS | PATCH of a group answers 204 with no body |
| 65 | 65 | PASS | A pathless replace with {"displayName": ...} renames the group |
| 66 | 66 | PASS | A replace of externalId to another value answers 400 and changes nothing |
| 67 | 67 | PASS | PUT replaces the group: without members the old members are gone |
| 68 | 68 | PASS | DELETE /Groups/:key answers 204 and the group is gone |
| 69 | 69 | PASS | A refused operation in a multi-operation PATCH leaves the group unchanged |
| ms-group-create | Microsoft sample or weak form | PASS | Microsoft sample: POST /Groups answers 201 with the group |
| ms-group-members | Microsoft sample or weak form | PASS | Microsoft sample: PATCH Add and Remove members with a bare value |
| ms-user-404 | Microsoft sample or weak form | PASS | Microsoft sample: a removed user answers the 404 SCIM error of the sample |
| ms-user-create | Microsoft sample or weak form | PASS | Microsoft sample: POST /Users with the sample body (enterprise schema, roles, meta) |
| ms-user-patch | Microsoft sample or weak form | PASS | Microsoft sample: PATCH of a multi-valued email with a name, and of userName |

## Not covered

- No failure list item. README.md lists what the list does not name.
