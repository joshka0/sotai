# Entra gate run

Source: `6227f2b33629c128e22c68c2f6edd9fd59dc492b` (6 uncommitted files in the gate and product folders).
Reproduce: `gondr run -- npm run gate:entra`
Started 2026-11-02T02:00:56.541Z, 583 s. Results: {"PASS":71,"RED":1,"PREREQUISITE-RED":0,"HARNESS_ERROR":0}. Cleanup complete: true.
Receipt: `artifacts/1793584856540-86209/results.json` (server logs and screens are beside it).

| Item | Cases | Result |
|---|---:|---|
| S1 | 1 | PASS |
| S2 | 1 | PASS |
| S3 | 1 | PASS |
| S4 | 1 | PASS |
| S5 | 2 | PASS |
| S6 | 2 | PASS |
| S7 | 1 | PASS |
| S8 | 1 | PASS |
| S9 | 1 | PASS |
| S10 | 3 | PASS |
| G1 | 1 | PASS |
| G2 | 1 | PASS |
| G3 | 1 | PASS |
| G4 | 1 | PASS |
| G5 | 1 | PASS |
| G6 | 1 | PASS |
| G7 | 1 | PASS |
| G8 | 11 | PASS |
| G9 | 3 | PASS |
| G10 | 2 | PASS |
| G11 | 3 | PASS |
| G12 | 2 | PASS |
| G13 | 0 | NOT RUN |
| G14 | 1 | PASS |
| G15 | 3 | PASS |
| X1 | 1 | PASS |
| X2 | 1 | PASS |
| X3 | 1 | PASS |
| R1 | 1 | PASS |
| R2 | 1 | PASS |
| R4 | 2 | PASS |
| R5 | 1 | PASS |
| R6 | 1 | PASS |
| R7 | 1 | PASS |
| R9 | 1 | PASS |
| R10 | 1 | PASS |
| R11 | 1 | RED |
| T1 | 1 | PASS |
| T2 | 1 | PASS |
| C1 | 2 | PASS |
| C2 | 1 | PASS |
| N1 | 2 | PASS |
| N2 | 3 | PASS |
| N3 | 1 | PASS |
| N4 | 2 | PASS |

| Item | Case | Result | Evidence and failure |
|---|---|---|---|
| S1 | Microsoft on: only the Microsoft button and the link show; the Microsoft button is the one accent button and has focus | PASS | ; screens/001-microsoft-on-first-view.png |
| S2 | the link opens the form and focuses Email; a failed password sign-in keeps the form open; Microsoft stays the only accent button | PASS | ; screens/002-failed-password.png |
| S10 | the bootstrap admin signs in with the password through the opened form | PASS | ; screens/003-admin-signed-in.png |
| S5 | no "Log in" text on the sign-in screen in any state, in English and Ukrainian | PASS | ; en: 5 screen states scanned for "log in"; uk: 5 screen states scanned for "log in" |
| S6 | a real round trip for each outcome the server decides shows its own message: cancelled, wrong organisation, account exists, disabled | PASS | ; screens/004-cancelled.png; screens/005-tenant.png; screens/006-account-exists.png; screens/007-disabled.png; 4 round trips, messages: cancelled, tenant, account-exists, disabled |
| R10 | a disabled user who completes a Microsoft sign-in is sent to the sign-in screen with ?error=ACCOUNT_DISABLED, not left on a raw 401; no session is made | PASS |  |
| S6 | every code the callback can append shows a message of its own, not the generic text | PASS | ; 33 codes: ACCOUNT_DISABLED SYSTEM_ACCOUNT access_denied account_already_linked_to_different_user account_not_linked email_does_not_match email_not_found email_not_verified invalid_callback_request invalid_code invalid_request invalid_scope issuer_mismatch issuer_missing no_callback_url no_code nonce_binding_missing oauth_provider_not_found server_error signup_disabled signup_not_allowed state_invalid state_mismatch state_not_found temporarily_unavailable tenant_not_allowed unable_to_create_session unable_to_create_user unable_to_get_user_info unable_to_link_account unable_to_update_account unauthorized_client unsupported_response_type |
| S7 | an unknown code shows the generic text and the code | PASS |  |
| S8 | the error leaves the address bar after load; a reload shows no error; other parameters stay | PASS |  |
| S9 | a deep link (path, query, fragment) survives the Microsoft round trip and the page opens | PASS | ; screens/008-deep-link-after-microsoft.png |
| S10 | an MCP authorization sent to the sign-in screen continues after the password sign-in, and the token works | PASS | ; screens/009-mcp-sign-in.png; screens/010-mcp-after-sign-in.png |
| S3 | Microsoft off: the form is open at once with Email focused and its Sign in button is the primary button | PASS | ; screens/011-microsoft-off.png |
| S5 | the first-account form says "Sign in" and never "Log in" (title, pending and failure text; English and Ukrainian) | PASS | ; screens/012-first-account-failed-en.png; en: 4 first-account states scanned; screens/013-first-account-failed-uk.png; uk: 4 first-account states scanned |
| S10 | the first account is created with the bootstrap address and then signs in with its password | PASS |  |
| S4 | a demo instance with Microsoft on: the demo accounts and the open form are shown; one click signs in as a demo account | PASS | ; screens/014-demo-instance.png |
| G14 | the admin People tab shows the last run, the last good run, refused and held items, Sync now and Apply held changes | PASS | ; screens/015-before-first-run.png; screens/016-after-first-run-with-refusal.png; screens/017-held.png; screens/018-after-apply.png |
| G1 | assigned users and the users of an assigned group are provisioned, nobody else is; the email falls back to the principal name only when mail is empty | PASS |  |
| G6 | a second run with no Graph change applies no command and writes no audit or authorization row | PASS |  |
| G3 | a disabled Entra account or a user removed from scope is disabled, and comes back enabled when Entra says so | PASS |  |
| G4 | a user deleted in Entra (Graph answers 404) is deleted in the wiki; a user that is only out of scope is not | PASS |  |
| G5 | a synced group follows the assigned group: name, members (nested ones too), deletion; a nested group is not synced | PASS |  |
| G2 | a local account with the work email is converted: same id, grants and history; no password, no browser session | PASS | ; after the run: session rows gone after 285 ms; old cookie rejected at 285 ms |
| X3 | an account that Microsoft sign-in made before the first run is managed afterwards: no repeated conversion, disabled when it leaves the scope | PASS |  |
| G8 | a Graph 500 on the assignment list changes nothing | PASS |  |
| G8 | a rejected Graph token request changes nothing | PASS |  |
| G8 | Graph rejecting the access token changes nothing | PASS |  |
| G8 | a broken second page of the assignments (500) changes nothing | PASS |  |
| G8 | a second page that is not JSON changes nothing | PASS |  |
| G8 | a second page without a value list changes nothing | PASS |  |
| G8 | a page whose items have the wrong shape changes nothing | PASS |  |
| G8 | a failure while reading the members of an assigned group changes nothing | PASS |  |
| G8 | a 429 with Retry-After is waited out and retried; the run succeeds | PASS | ; 429 gaps 1002, 1003 ms |
| G8 | a 503 with Retry-After on a user lookup is retried too | PASS |  |
| G8 | a Graph that throttles for ever ends the run as failed after at most three tries, and changes nothing | PASS |  |
| G12 | only an instance admin with a browser session can read or run the sync | PASS |  |
| X1 | run log lines name the outcome and counts, and carry no name or email of a directory user | PASS | ; 72 run lines in the server log, 214 names and emails checked |
| X2 | the run table keeps the last 20 runs | PASS |  |
| G7 | a kernel refusal for one item skips it, is listed with a reason, and the other items are applied | PASS |  |
| G10 | two runs at once, one holding the lock while the other starts, 30 rounds over two servers: one applies, one is skipped | PASS | ; 30 rounds with the lock held, alternating the two servers |
| G10 | two runs fired together with random offsets, 40 rounds over two servers: the commands are applied once | PASS | ; 40 free rounds: {"ok":40,"skipped":40,"both":0} (both = the runs did not overlap) |
| G11 | a first sign-in lands while a run is planning, 12 rounds: one account, no error, the run is ok | PASS | ; 12 rounds where the sign-in committed between the run's read of the wiki and its first write |
| R11 | a Microsoft sign-in paused at its code exchange does not hold up a run or an unrelated write (3 rounds); the sign-in then completes | RED | AssertionError: round 0: the run and an unrelated write waited for a hung Microsoft for 4 s |
| G11 | a run starts while the first sign-in is half done (paused at Microsoft's code exchange), 12 rounds: the sign-in reuses or creates one account | PASS | ; 12 rounds with the sign-in paused at the code exchange; in 12 of them the run and an unrelated space write were still waiting 1.2 s later (the auth request holds the authorization queue while it waits for Microsoft) |
| G11 | sign-in and run fired together with random offsets, 120 rounds: one account per object id, no error | PASS | ; 120 free rounds; the run provisioned in 27, the sign-in came first in 93 |
| R1 | the fake Graph answers 400 Request_UnsupportedQuery to an OData cast without $count=true and ConsistencyLevel: eventual (every page) and to unsupported appRoleAssignedTo parameters; a run still reads every page | PASS | ; 3 member reads, all 200; 8 requests refused with Request_UnsupportedQuery |
| R4 | a synced group that is unassigned and assigned again is a new group with its members; its old space roles do not return; a second run applies nothing | PASS |  |
| R4 | SCIM POST /Groups with the Entra id of a deleted synced group creates a new group; the old roles do not return | PASS |  |
| R5 | a user an admin disabled in the wiki stays disabled while Graph says enabled and assigned; a second run applies nothing; leaving the scope sets the Sync cause so an admin re-enable does not activate them | PASS |  |
| R7 | converting a local account applies the Graph name in the first run; the second run applies nothing | PASS |  |
| R6 | an assigned group with a local administrator (conversion refused): unchanged runs write no kernel event and count no group change, and every run reports the member | PASS |  |
| R9 | one good run, then 21 failed runs: the status still shows the time of the good run | PASS |  |
| T2 | the lock connection of a running run is killed and a second run starts: the first applies nothing more and ends failed (superseded); one run applies | PASS | ; lock session pid 1082 terminated |
| R2 | a scheduled run on a second server whose cache is older than the user disables them when Graph does (a control user the cache knows is disabled too) | PASS | ; server A runs only by hand, server B only on its 1-minute timer |
| C1 | Apply held changes with the digest of an old plan applies nothing when the fresh plan is below the cap (11 removals shown, 10 now): held, no hold reason, a new digest; the new digest applies exactly the new plan | PASS | ; old digest: held, holdReason null, new digest, no writes (twice); the new digest applied 10 disables and 1 provision |
| C1 | a held run without a hold reason tells the admin that the directory changed and that nothing was applied, and Apply held changes then applies the new plan | PASS | ; screens/019-held-no-reason.png; screens/020-after-apply.png |
| C2 | an assigned group with a disabled Entra user who has no wiki account: the result names the object id with a reason, the user is not provisioned, and an unchanged second run reports it again and writes nothing | PASS | ; reported 8aae829b-08a5-4eac-92cb-d25f817c01ed: disabled_in_entra |
| N1 | a Graph deletion waits for the assistant execution of the removed user: the run returns only after the held write is released, then ok; the model is not asked again | PASS | ; sync answered 17 ms after the release |
| N1 | when the assistant shutdown outlasts its bound the run ends failed with an error that names the user, the user is removed, the server logs no unhandled rejection and still runs | PASS | ; failed after 10040 ms: User ac15aef1-1931-4024-bf68-07e7d78ff2b3 is removed, but its assistant work did not stop: User removed; assistant shutdown timed out |
| N2 | SCIM: group "team" is deleted and created again three times, each time while a group keyed "team#deleted-<id>" exists: 201 and a new group, the other group untouched, the old group keeps its kernel id | PASS | ; kernel ids of "team": 5, 7, 9 |
| N2 | a local group "local-team" is deleted and created again through SCIM, then through SCIM again, each time while a local group keyed "local-team#deleted-<id>" exists | PASS |  |
| N2 | Graph: a synced group with an Entra id is unassigned and assigned again three times, each time while a local group keyed "<id>#deleted-<kernel id>" exists: the run is ok with one created group, the other group is untouched | PASS |  |
| N4 | group "team" (viewer on a space, the administrator a member) is deleted and created again; a live group "team#<old kernel id>" has its own grant: the audit and the admin membership log show the two as different subjects, the grants show the live ones as plain keys | PASS | ; kernel ids: team 1 then 2; the live lookalike is team#1 |
| N4 | in the audit, the grants and the admin membership log a live group never carries a retired marker or a kernel id, and every retired group keeps its Group tag, an old key and a numeric kernel id | PASS |  |
| N3 | live groups keyed "<key>#deleted-<n>" (n their own kernel id, another group's id or an unused number; created through the API and through SCIM) keep their members and space grant in the API and in SCIM after a restart that replays migration 069 | PASS | ; 0 migration 069 row(s) removed to replay it at the start |
| G9 | cap of 10 (30 synced users): 10 removals apply, 11 are held and listed; Apply held changes applies only the shown plan | PASS | ; cap 10: 10 applied, 11 held, confirmation applied 11 |
| G9 | cap of 10 % (120 synced users, cap 12): 12 removals apply, 13 are held | PASS | ; cap 12: 12 applied, 13 held, confirmation applied 13 |
| G9 | an empty scope is held when the wiki has synced users (not when it has none), and confirming applies it | PASS |  |
| T1 | a held plan is confirmed only by its own digest: the same targets with other members, group name or user name are not applied; the digest the admin saw applies exactly that plan | PASS | ; three value changes with unchanged targets were not confirmed by the digest of the shown plan; the shown plan then applied |
| G15 | with ENTRA_SYNC_INTERVAL_MINUTES=1 the scheduled run repeats about every 60 s and applies the directory | PASS | ; two scheduled runs 60001 ms apart |
| G15 | with ENTRA_SYNC_INTERVAL_MINUTES=0 nothing runs by itself (75 s watched) | PASS |  |
| G12 | without Entra configuration the endpoints answer 404 to an admin | PASS |  |
| G15 | without Entra configuration a 1 minute interval runs nothing (75 s watched) | PASS |  |
