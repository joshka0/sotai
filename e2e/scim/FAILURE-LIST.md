# SCIM endpoint: failure list (layer L1, read-only)

This list is the test contract for `server/authorization/scim.ts` and
`server/authorization/scimFilter.ts`. The code author wrote it before any
test exists. A separate agent writes the tests from this list and from
Microsoft's sample requests
(https://learn.microsoft.com/en-us/entra/identity/app-provisioning/use-scim-to-provision-users-and-groups).
Tests run against the real server and Postgres, as `e2e/authz-http` does.

## Authentication

1. A request without `FOLIO_SCIM_TOKEN` set on the server is accepted.
2. A request with a wrong, missing or non-Bearer token is accepted.
3. A 401 answer has no SCIM error body or is not `application/scim+json`.

## Transport

4. A body sent as `Content-Type: application/scim+json` is refused (415) or not parsed.
5. A malformed JSON body answers 500 instead of 400 `invalidSyntax`.
6. A response (success or error) is not `application/scim+json`.
7. An error body lacks `schemas: [urn:ietf:params:scim:api:messages:2.0:Error]` or `status` as a string.
8. A kernel refusal on a SCIM write loses its `reason` code.
9. A 500 answer leaks the internal error message.

## Users: what is visible

10. A local email-and-password account appears in `GET /scim/v2/Users`.
11. The public visitor or another system account appears.
12. A removed user (`UserDeleted`) appears.
13. A disabled synced user is missing (it must appear with `active: false`).
14. A synced user who signed in through Microsoft lacks `externalId` equal to its Entra object id.
15. `id` is not the Sotai user id that `DELETE` and `PATCH /scim/v2/Users/:id` accept.
16. `GET /scim/v2/Users/:id` answers 200 for an unknown id, a local account, or a removed user (must be 404).

## Users: filters

17. `filter=userName eq "<random>"` answers anything but 200 with `totalResults: 0` and `Resources: []` (Test Connection).
18. `filter=externalId eq "<oid>"` misses the matching user, or matches by case-insensitive compare.
19. `userName`, `emails.value` and `emails[type eq "work"].value` compare case-sensitively.
20. Two clauses joined by `and` (any case) do not both apply.
21. A quoted value with `\"` or spaces inside is cut or mis-parsed.
22. An unknown attribute, an operator other than `eq`, a missing quote, or a trailing `and` answers 200 or 500 (must be 400 `invalidFilter`).

## Groups

23. A local group, or the system group `everyone`, appears in `GET /scim/v2/Groups`.
24. `displayName` of a group created by `POST /scim/v2/Groups` is not the sent `displayName`.
25. After `PATCH` with `replace displayName`, `GET` still shows the old name.
26. `filter=displayName eq "<name>"` is case-sensitive or misses the group.
27. `excludedAttributes=members` answers 400.
28. `GET /scim/v2/Groups/:key` answers 200 for an unknown or local group.
29. A refused `POST /scim/v2/Groups` (kernel reject) still stores the display name.

## Pagination

30. `totalResults` counts only the page, not all matches.
31. `startIndex` is not 1-based, or values below 1 are not treated as 1.
32. `count` above 100 returns more than 100, `count=0` returns resources, or a non-integer answers 500.
33. `itemsPerPage` differs from the length of `Resources`.
34. The order changes between two identical requests.

# Layers L2 and L3: writes (INTENT rules 95 to 104)

Code: `server/authorization/scimUsers.ts`, `scimGroups.ts`, `scimResources.ts`,
`server/auth/accounts.ts` (`endBrowserSessions`). Every refusal that the
kernel decides keeps the status and `reason` of `e2e/authz-http/CONTRACT.md`.

## Provisioning (`POST /scim/v2/Users`, no matching work email)

35. The answer is not 201 with the full user resource (`id`, `externalId` equal to the sent one, `active`, work email).
36. `active: false` (boolean or the string `"False"`) gives an active user, or a user that an instance admin can enable (rules 95, 102).
37. A provisioned user is not in `everyone`, cannot be added to a synced group, or cannot receive a grant while active.
38. A body without a work email (`emails[type eq "work"]`) creates a user; it must answer 400.
39. `userName` is used to find or match an account (rule 99).
40. A second `POST` with the same `externalId` creates a second user.
41. A Microsoft sign-in whose `oid` equals the `externalId` creates a new account instead of opening the provisioned one (rule 98).
42. The display name ignores `displayName`, then `name.formatted`, then `givenName familyName`, in that order.

## Conversion (`POST /scim/v2/Users`, work email of a local account)

43. A non-admin local account is not converted: a new user appears instead, or the request fails.
44. The converted account changes id, or loses grants, group memberships, agents or page history (rule 96).
45. The old password still signs in after conversion (rule 100).
46. A browser session of the account stays valid after conversion (rule 100).
47. A personal access token or connected OAuth app of the account stops working at conversion (rule 100).
48. An instance admin account, active or disabled, is converted (rules 96, 103). It must be refused with 403 `forbidden`.
49. An account that is already synced under another `externalId` is converted again (rule 97). It must answer 409.
50. The work email matches case-sensitively (rule 99).
51. Conversion writes no `user.converted` audit entry, or the entry holds an email or other personal data (rule 101).
52. A locally disabled account becomes active by conversion.
53. After conversion the sync cannot disable, enable or delete the account (rule 96).
54. After an admin removes the admin role, the sync still cannot convert the account (rule 104).

## User updates (`PATCH /scim/v2/Users/:id`)

55. `op` in any case (`Replace`, `replace`) or a pathless `value` object is refused.
56. `active` as the string `"False"` or `"True"` is refused or read wrongly.
57. A `displayName` or work-email change of a local account succeeds (Sync must not change local accounts).
58. A work-email change to an address that another account holds succeeds; it must answer 409.
59. Unsupported attributes (`userName`, `name.givenName`) make the request fail.

## Groups (`/scim/v2/Groups`)

60. `POST` does not answer 201 with the full group, or ignores `members` in the body.
61. A member sent as a bare `{value}` (no `type`) is refused, for a user id or a synced group key.
62. `PATCH` `remove` with path `members[value eq "<id>"]` and no value leaves the member in the group.
63. `PATCH` `remove` with path `members` and no value does not empty the group.
64. `PATCH` answers with a body or a status other than 204.
65. A pathless `replace` with `{"displayName": ...}` does not rename.
66. A `replace` of `externalId` to another value succeeds; it must answer 400.
67. `PUT` without `members` keeps the old members.
68. `DELETE` answers other than 204, or the group still lists.
69. A refused operation inside a multi-operation `PATCH` keeps the earlier operations (the request must change nothing).
