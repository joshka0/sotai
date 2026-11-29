# Entra gate: failure list

The contracts are the two specs of the Entra branch: the sign-in screen
(S1 to S10) and the Graph sync layer 1 (G1 to G15). X1 to X3 are behaviours the
Graph sync spec states outside its failure list. R1 to R11 and T1, T2 are the
failures of fix round 1 (`entra-fix-round-1.md`); C1, C2, N1 and N2 are those of fix round 2 (`entra-fix-round-2.md`). The statements below repeat the
specs; each row is one id the gate must cover.

Not a row of their own: R3 is owned by T1 (a plan that differs only in command values),
R8 by the S6 case that reads every callback code from Better Auth's files, and R12
(the invitation button says "Accept and sign in") by `gate:onboarding` (`e2e/onboarding/access.ts`, case I7).

| Id | Failure |
|---|---|
| S1 | With Microsoft on, the email form or its submit button is visible before the user asks for it, or the Microsoft button is not the primary button or lacks focus. |
| S2 | **Sign in with email and password** does not open the form, or does not focus Email, or the form closes after a failed attempt. |
| S3 | With Microsoft off, the form is hidden or needs an extra click. |
| S4 | On a demo instance, the demo accounts or the form are hidden. |
| S5 | Any "Log in" text remains on the sign-in or first-account screens (en or de). |
| S6 | A known error code shows the generic text, or the account-exists message contradicts the server's behaviour. |
| S7 | An unknown error code shows nothing, or does not show the code. |
| S8 | The error stays in the address bar after load, or a reload shows it again. |
| S9 | A deep link is lost after Microsoft sign-in. |
| S10 | The password sign-in for the bootstrap admin or an MCP authorization stops working. |
| G1 | A user assigned directly, or through an assigned group, is not provisioned; or a user not assigned is provisioned. |
| G2 | A local account with the same work email is not converted, or it loses its id, grants or history, or it keeps its password or browser sessions. |
| G3 | An `accountEnabled: false` user, or a user removed from scope, stays enabled; or re-adding the user does not enable them. |
| G4 | A user deleted in Entra (Graph 404) is not deleted in the wiki, or a user that is only out of scope is deleted. |
| G5 | A group's name, members (including members of nested groups) or deletion does not follow Graph; or a nested group becomes a synced group. |
| G6 | A second run with no change applies any command or writes any audit row. |
| G7 | A kernel refusal for one item aborts the run, or is missing from the run result. |
| G8 | A Graph failure (500, a bad token, a broken page) changes anything; 429 with `Retry-After` is not retried. |
| G9 | A run over the cap, or an empty scope with synced users, applies anything; **Apply held changes** applies a plan other than the one shown. |
| G10 | Two runs at the same time both apply commands. |
| G11 | First sign-in racing a run for the same object id gives two accounts, an error to the user, or a failed run. |
| G12 | A non-admin can run or read the sync; the endpoints exist when Entra is not configured. |
| G13 | The SCIM routes change behaviour (`gate:scim`, `gate:authz-http` regress). Run those two gates beside this one; this gate does not repeat them. |
| G14 | The admin UI does not show the last run, the refused or held items, or **Sync now**. |
| G15 | The scheduled run does not run at the interval, or runs when the interval is 0 or Entra is off. |
| X1 | A run log line carries personal data (a name or an email) of a directory user. |
| X2 | The run table keeps more than the last 20 runs. |
| X3 | A user whose first Microsoft sign-in came before the first run is not managed by the sync afterwards (the run says it converted them again and again, or never disables them). |
| R1 | The fake Graph accepts a request that Graph refuses (an OData cast without `$count=true` and `ConsistencyLevel: eventual`, on any page; `$top`, `$count`, `$orderby`, `$expand` or `$search` on `appRoleAssignedTo`), or a run over an assigned group with several pages of members does not finish. |
| R2 | A scheduled run on a server whose cache is older than a user (the user was provisioned on another server) does not disable that user when Graph does. |
| R4 | A synced group that was unassigned and is assigned again does not return as a new group with its members (also through SCIM `POST /Groups` with the old externalId), or the old group's space roles return, or a second run applies commands. |
| R5 | A run enables a user an admin disabled while Graph says enabled and assigned, or applies commands again and again for that user; or a user who left the scope after an admin disable becomes active when an admin enables them. |
| R6 | A group that contains a refused member (a local administrator) writes a kernel event or counts a group change in every unchanged run, or a run does not report the member. |
| R7 | The first run that converts a local account does not set the Graph name, or the second run applies a command. |
| R9 | The status forgets the time of the last good run once 20 other runs have been stored. |
| R10 | A disabled user who completes a Microsoft sign-in is left on a raw 401 response instead of the sign-in screen with `?error=ACCOUNT_DISABLED`, or a session or an account token write happens. |
| R11 | A Microsoft sign-in that waits for the token answer holds up a sync run or an unrelated write. |
| T1 | **Apply held changes** applies a plan whose digest is not the one the admin saw, including a plan that has the same commands (kind and target) with other values (members, names); or the shown digest does not apply the shown plan. |
| T2 | When the lock connection of a running run dies and a second run starts, both apply commands; or the overtaken run does not end `failed` with an error that starts `superseded`. |
| C1 | **Apply held changes** with the digest of an old plan applies a fresh plan that is below the hold threshold (no zero-write held result, no new digest), or the run that ends held because of this says nothing to the admin (`holdReason` is null: the admin UI must tell that the directory changed and that nothing was applied); or the new digest does not apply exactly the new plan. |
| C2 | An assigned group member who does not end up in the group (a disabled Entra user with no wiki account) is missing from the run result, is reported without its object id or a reason, is provisioned, or is reported in the first run but not in an unchanged second run; or an unchanged second run writes anything. |
| N1 | A Graph deletion of a user with a running assistant execution returns before that execution has stopped; or, when the bounded shutdown fails, the run does not end `failed` with an error that names the user, or the failure becomes an unhandled rejection in the server log. |
| N2 | Recreating a deleted group after SCIM `POST /Groups` or a Graph reassignment fails (not 201 / not a new group) because another group holds a key that looks like the old retirement key (`<key>#deleted-<id>`); or the other group, or either history, changes; on the second or third delete and recreate. |
| N3 | A live group whose accepted key ends in `#deleted-<n>` (n is its own kernel id, another group's id, or an unused number) loses its public binding when the server restarts on its database: the API or SCIM answers 404 for its key, SCIM omits it, or its members or space grant are no longer shown under that key. |
| N4 | The audit, grants or admin membership log of a space shows a retired group (deleted, its key given to a new group) with the same group subject as a live group: a retired group shown as a plain live key such as `team#<old kernel id>`, or without a retired marker and its kernel id; or a live group, with any key, shown with a retired marker; or a retired group that loses its `Group` tag. |

## Link Microsoft account (L1 to L30)

The explicit link of branch `feat/link-microsoft`: a signed-in user links a Microsoft identity to their own account from
Settings (`/api/auth/link-social`, the redirect flow to Entra only). Cases are in `link-microsoft.ts`; L2 runs on an
instance with Microsoft off. L13 sets `users.is_system` in the database between the start and the callback, because no
API makes a system user and a system user has no session to start a link.

| Id | Failure |
|---|---|
| L1 | With Microsoft on, a password user's Settings has no **Link Microsoft account** row, or an `entra` row exists before any link. |
| L2 | With Microsoft off, Settings shows a Microsoft row, or `POST /api/auth/link-social {provider:'entra'}` is not 404, or it writes a row. |
| L3 | A signed-out `POST /link-social` is not 401, or it writes a state or returns a Microsoft address. |
| L4 | A link with the same email (other letter case) from an allowed tenant does not make exactly one `entra` row (lowercase oid, that user, the `tid`), or the browser does not return to the same path with Settings open and "linked", or the address keeps `microsoftLink`, `error` or `error_description`, or the user's name or email changes. |
| L5 | After a link, an Entra delegated token for that oid is refused on `/mcp`, or acts as someone else. |
| L6 | After a link, a Microsoft sign-in with that identity does not sign in as the same user, or creates a user. |
| L7 | A Microsoft email that differs links, or the result is not `email_does_not_match` with its own message, or the user changes. |
| L8 | An identity of a tenant that is not allowed links, or the result is not `tenant_not_allowed` with its own message. |
| L9 | An oid linked to user B links to user A, or the result is not `account_already_linked_to_different_user` with its own message, or B's row changes. |
| L10 | A user with oid X links a second oid Y, or the result is not `microsoft_already_linked`, or X is lost. |
| L11 | Linking the same oid again makes a second row or fails. |
| L12 | A user disabled between the start and the callback gets a row, or the result is not `ACCOUNT_DISABLED`. |
| L13 | A system user gets a row, or the result is not `SYSTEM_ACCOUNT`. |
| L14 | A signed-out Microsoft sign-in for a password account's email links implicitly (a row, a session), or is not `account_not_linked`, or the password stops working. |
| L15 | `POST /link-social` for another provider is not 400 `LINK_NOT_ALLOWED`, or writes a state. |
| L16 | `POST /link-social` with an `idToken` (valid, matching email) is not 400 `LINK_NOT_ALLOWED`, or writes a row. |
| L17 | `POST /api/auth/unlink-account` is not 404, or removes the row. |
| L18 | A foreign-origin `callbackURL` or `errorCallbackURL` is not 403, or writes a state. |
| L19 | A cross-site `POST /link-social` (foreign `Origin`) is not 403, or writes a state. |
| L20 | A replayed callback is not refused with an expired-state code, or adds a row. |
| L21 | A callback completed in another browser (another user's session, no state cookie) is not a state mismatch, or writes a row for either user. |
| L22 | A linked row has no `tenant_id`, or no Graph email-proof read for its oid follows the link. |
| L23 | Two concurrent link callbacks of one user with two oids leave more than one `entra` row for the user, or none. |
| L24 | Two users who link one oid at once get two rows, or the loser ends with success. |
| L25 | A cancelled consent (`access_denied`) does not show "Linking was cancelled.", or writes a row. |
| L26 | An unknown code does not show the generic text with the code (at most 80 characters, as text), or the address keeps the link parameters. |
| L27 | A reload after the return shows the message again. |
| L28 | The button is enabled while the link starts, or a double click sends two `/link-social` requests. |
| L29 | A failed `/list-accounts` shows the Microsoft row. |
| L30 | An ID token without a UUID `oid` links (by `sub` or the bad oid), or the result is not `unable_to_get_user_info`. |
