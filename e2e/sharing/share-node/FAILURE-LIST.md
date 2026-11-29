# Share a node by email or username: failure list

Contract: [ADR 0036](../../../docs/adr/0036-share-node-by-person.md).
Feature A only. The operator approved `sotai_share_node` and its bounded token
policy on 2026-11-09. The reviewed kernel amendment is proved at
`kernel-proven-7`. The operator maps A44 and A52 to the separate passing
`gate:authz` receipt at the same tested revision. The independent sharing
tests stay unchanged. See intent rules 132 to 136.

Amended 2026-11-13 for INTENT rule 140 (operator decision 2026-11-12, `spec-frozen-10`,
`kernel-proven-8`, revision 16): every Grant and Revoke by a person on a folder or page enters
the audit of its space. Before rule 140, A35 required that a non-administrator's Grant had no
entry; it now requires exactly one Person entry. The token checks of A35 are unchanged.

The independent author owns the tests. The implementer owns this list and
the product. Run one worker. Use invented accounts and disposable services.
Preserve a machine-readable report and the exact command for both builds.
Separate fixture failure from product failure. Do not count a request that
never reached its intended check as proof of that check.

## Inputs and identity resolution

| Id | Failure that the gate must catch | Required result |
| --- | --- | --- |
| A01 | A node id resolves to the wrong resource. | A folder and each page kind can be shared by its own id. No neighboring node changes. |
| A02 | A path resolves across spaces, by prefix, or by title. | `{space,path}` selects the exact folder or page path. Equal paths in another space remain unchanged. |
| A03 | A folder path resolves to its index page. | The folder and its index page have separate target ids and grants. |
| A04 | A malformed target selects a default resource. | Reject missing targets, both selector forms, empty paths, absolute paths, backslashes, empty segments, `.` and `..`. A space or instance id is not a Feature A target. No write occurs. |
| A05 | Email matching depends on case or uses a pattern. | Different email case finds the same account. Prefixes, substrings and SQL pattern characters never find a different account. |
| A06 | Username lookup uses email, display name, folding or fuzzy search. | Match the stored username exactly and case-sensitively. A changed case, display name or partial username returns `no such user`. |
| A07 | A selector is coerced or both selector keys are accepted. | Reject blank values, surrounding whitespace, user-id selectors and entries with neither or both email and username. Reject malformed emails. |
| A08 | The batch accepts an invalid shape after earlier writes. | Reject empty lists, more than 100 people, invalid entries anywhere in the list, extra selector fields and invalid roles before any write. All 100 valid entries are accepted. |
| A09 | One missing person prevents valid entries from working. | In a mixed list, known people receive the role. Each missing entry contains only its submitted selector, error status and `no such user`. |
| A10 | Account absence leaks a directory or related account data. | No suggestions, internal ids, display names, alternate identities, match counts or user lists occur in REST or MCP output. |
| A11 | Resolved but unadmitted, removed or system users receive a grant or expose kernel state. | Independently probe a database human row that has never received KnownUser, a retained removed-user row without KnownUser, a system account and a missing account. All return exactly `no such user`; kernel Invalid and NotFound never escape. No accepted command targets them. |
| A12 | A disabled account is enabled by sharing. | Keep the existing grants-route behavior for the known human identity. Sharing never enables the account or admits it to a session. |
| A13 | Results are reordered or duplicate identities are lost. | Return exactly one result per input entry in input order. Duplicate selectors and email/username aliases follow the same sequential Grant/Revoke behavior. |

## Rights and information disclosure

The token success cases below test the approved policy. Do not weaken them
to match the current kernel's unconditional refusal. Report that baseline
as product RED, and wait for the parent to freeze the reviewed amendment.

| Id | Failure that the gate must catch | Required result |
| --- | --- | --- |
| A14 | A caller can share without authentication. | Anonymous REST and unauthenticated MCP calls fail. A cookie alone cannot authenticate MCP. |
| A15 | A read-scoped token can change access. | REST and MCP reject grant and revoke without write scope. No person lookup or write occurs. |
| A16 | A cookie editor uses Share to grant a named role. | Viewers, commenters and editors cannot grant or revoke named access. A manager can. Share-link authority alone is insufficient. |
| A17 | An unreadable target reveals people or target existence. | Missing and unreadable targets give the same refusal. No per-person result or person lookup occurs. Probe known and unknown selectors. |
| A18 | A readable target without authority permits account discovery. | Refuse before person lookup. Known and unknown people produce the same request-level refusal. |
| A19 | A token gains all of its owner's authority or loses a valid own grant. | A write token with effective Share whose owner manages the folder/page can grant and revoke. Outside its ceiling, a token without an effective own grant fails; an effective own editor grant can provide Share when the owner still manages the target. No extra scope-root test overrides Share. |
| A20 | A token with an editor owner can grant or revoke. | The owner's named-grant decision must pass. Editor owners fail even when the token passes Share. |
| A21 | A token's own editor grant bypasses its owner's role. | Its own grants cannot permit sharing where its owner cannot perform the identical grant or revoke. |
| A22 | Granting manager removes the token's editor cap. | A permitted token can assign manager to a person, but the token still cannot Manage, restrict, publish or administer the instance. |
| A23 | An instance admin's read exception becomes token sharing authority. | Admin read alone permits no named grant. A token must have Share and its owner must pass the grant decision. |
| A24 | Sharing writes admit `.agent/**` or alter existing token reads. | Probe `sotai_share_node` by id and path, plus existing id-based Grant and Revoke write routes. Only these write paths add a token-aware guard. It refuses every token on `.agent/**`, even with a space-admin owner, and refuses a cookie page manager without space-admin rights. Keep the store guard. Do not change hiddenAgentNode or its read-route calls at routes.ts:81,94,98; existing token `.agent` read behavior stays unchanged. |
| A25 | A valid cookie rescues an invalid or underpowered bearer token. | The presented bearer credential alone decides the request. No cookie fallback occurs. |
| A26 | A retired cookie generation can still share. | Missing or wrong expected-principal admission fails as existing write admission requires. A correct live principal works. |
| A27 | A credential revoked while queued can still share. | Revoke or disable before transaction admission. The queued request fails without person results or accepted grants. A replacement credential cannot rescue it. |
| A28 | A stale role authorizes a later request. | Remove the owner's manager role, narrow the token scope, or revoke the token before admission. The later request observes current rights. |
| A29 | An endpoint changes which credentials REST accepts. | Preserve REST cookie/PAT rules. MCP OAuth and run grants do not become general REST credentials. MCP keeps its existing external credential types. |

## Effects, audit and transaction outcome

| Id | Failure that the gate must catch | Required result |
| --- | --- | --- |
| A30 | A valid role is dropped, raised or assigned to the wrong person. | Verify viewer, commenter, editor and manager separately through real access checks for each recipient. |
| A31 | `none` leaves a direct grant or removes unrelated grants. | Remove only that person's direct grant on the target. Parent, group and other people's grants remain. Inherited access may remain. |
| A32 | A new direct grant bypasses restrictions or changes membership. | Existing inheritance and restriction rules still govern access. No new space membership, invitation, account or public policy appears. |
| A33 | A repeated assignment changes access differently from the existing route. | Final access and accepted-command history match the same ordered existing Grant/Revoke commands. Repeating `none` remains safe. |
| A34 | A write records the owner instead of the credential actor. | Cookie commands retain Person; token commands retain Token. Resource, grantee and role use the existing command shape in `authorization_log`. |
| A35 | The new entry point omits, duplicates or misroutes audit entries. | Every accepted Token Grant and Revoke appears exactly once in the event-prefix target space audit, including a non-admin owner's commands and Agent revocations. Actor stays Token and displays `<owner> via token <name>`. Unrelated spaces and unauthorized audit readers see none. A Grant or Revoke by a person on the target (an instance administrator or not) appears exactly once as a Person entry with no token label (INTENT rule 140, `spec-frozen-10`); readers stay the managers of the space, not a manager of the page alone. Unknown people and refusals produce no accepted event or audit entry. |
| A36 | A database or COMMIT failure returns success or leaves half a batch. | Roll back every grant from the transaction and return a request failure. Do not report an unconfirmed grant as successful. |
| A37 | A concurrent removal or target move invalidates a stale resolution. | Resolve and apply inside the authorization transaction. A recipient removal or target deletion that wins admission is respected; no stale grant lands on a replacement node. |
| A38 | A demo account can use the new route to bypass access-change limits. | Keep the existing demo access-change refusal on REST and MCP. No grant event lands. |

## MCP and both builds

| Id | Failure that the gate must catch | Required result |
| --- | --- | --- |
| A39 | REST and MCP implement different semantics. | Equivalent credential authority and input produce the same ordered structured result and access changes. Refusals preserve each transport's error format. |
| A40 | The tool lacks a usable schema or is treated as read-only. | `tools/list` has `sotai_share_node`, typed selectors, all five roles, structured output (`nodeId`, `results`, `role`, and only the optional `notice` of ADR 0042 H23) and write annotations. The MCP write-tool registry includes it. |
| A41 | An assistant or public caller gains an access-management tool. | The public and in-process assistant tool sets do not expose `sotai_share_node`. A run grant cannot acquire it through the external tool registry. |
| A42 | Tokens gain access to the user directory. | `/api/users` still requires a cookie and instance-admin rights. A manager cookie without instance admin and every bearer identity fail. |
| A43 | React and Foldkit ship different APIs. | Run the same black-box gate against each build. Their shared schemas, server behavior, MCP contract and persisted commands agree. |
| A44 | A native kernel change disagrees with its oracle. | The independent Bend differential gate passes the reviewed amended oracle and catches the old unconditional token refusal plus a planted missing-owner or missing-Share check. |

## Existing id routes and review regressions

Use `PUT /api/nodes/:id/grants/:type/:who` for Grant and `DELETE` on that
same route for Revoke. These routes use the same amended kernel. The named
sharing tool itself still accepts people only. A test of an authorized
grantee rejection first establishes current Share and owner-manager rights,
so a blanket permission refusal cannot count as the required shape check.

| Id | Failure that the gate must catch | Required result |
| --- | --- | --- |
| A45 | The id route drops Group 0 or treats it as Anonymous. | An authorized token grants Group 0 (`everyone`) on a page. The resulting Group grant changes access under the existing everyone semantics and appears once in the space audit. |
| A46 | The id route accepts token Anonymous grants or returns the wrong reason. | With Share and a manager owner, Grant to `anonymous/-` returns kernel Invalid, with no accepted event or audit entry. Revoke of Anonymous remains invalid under the existing owner decision. |
| A47 | The id route lets a token grant to an Agent. | Grant to self, another owned Agent, an unknown Agent and a foreign Agent is always refused. No accepted event, Agent grant or allowance increase occurs. Refusal retains the specified owner-decision and masking rules. |
| A48 | The id route either blocks cleanup or lets a token probe absent foreign-Agent grants. | A token with Share and an authorized manager owner can revoke an existing foreign-Agent grant under rule 81. That accepted Token Revoke appears once in the space audit. The same command without an existing foreign grant is refused as NotFound, with no new event. |
| A49 | The amended id route gives named-grant rights to cookie editors. | A cookie editor's Grant and Revoke still fail even though Share is true. A cookie manager retains the existing Person decisions and grantee types. |
| A50 | A list uses one stale permission snapshot for every entry. | First entry demotes the owner from manager, or removes its last manager grant. Entry 1 succeeds. Entry 2 targets another known person and returns `forbidden` before lookup or command. Entry 1 remains applied and audited; entry 2 adds no event. Run through both REST and MCP. |
| A51 | An entry point omits the audit label, revocation loses it, or metadata exposes a bearer secret. | Probe accepted Token Grant and Revoke through both the id grants route and sotai_share_node. Each displays `<owner> via token <name>` before and after ordinary token revocation. The common accepted-kernel-command writer stores metadata for every accepted command in its event transaction, not only at sotai_share_node admission. Keep structured Token identity. No secret appears in output or retained metadata. User-removal erasure and Former member naming remain effective. |
| A52 | The formal amendment omits D1 or D2. | Independent model/differential checks catch a planted token Grant-to-Agent acceptance and a missing, duplicate or wrong-space Token audit projection. Retain positive User, Group 0 and existing foreign-Agent Revoke cases. |

## Evidence limits

The preparatory change contains no product code or acceptance tests.
At React base `1671bcc0`, source inspection shows no `sotai_share_node`, no matching
REST route, and unconditional token Grant/Revoke refusal. These observations
are not an executed baseline gate. `node_modules` is absent; no dependency
install or runtime check was run during preparation.

## D5/D6 verified email resolution fix

The operator requires this amendment before Feature B and the next live
release. ADR 0036 defines it. This A fix returns exactly `no such user` for
both unknown and unverified emails. Feature B will change both uniformly
to pending later. The independent author owns every new assertion.

| Id | Failure that the gate must catch | Required result |
| --- | --- | --- |
| A53 | An unverified stored email is distinguishable from a missing account | REST and MCP give the same ordered per-entry error, exactly no such user, for unknown and unverified emails, including with Graph down. Both use the database-only timing class, with zero Graph calls, retries or Graph-specific errors. No user id, provider, tenant, domain verdict, list or suggestion. Test grant and none; no event or pending row. |
| A54 | A known account created from a spoofed allowed-tenant email is granted | A valid signed identity in tenant A with canonical email in tenant B's domain gets no qualifying local proof, even if both tenants are allowed. Email sharing then masks that known account as unknown. A same-tenant verified-domain admission/refresh creates a local proof and succeeds. |
| A55 | Legitimate Microsoft email sharing depends on Graph during the request | A bound Entra object with a matching fresh local proof for canonical mail, own allowed tenant and verified domain resolves case-insensitively for every role and revoke. Bring Graph down after proof capture: sharing still uses only that valid local proof and ordinary events. |
| A56 | UPN-only canonical accounts are excluded or aliases become selectors | A sign-in/sync proof for stored canonical UPN records the matching UPN attribute and own verified domain. Local email resolution accepts it. Canonical mail also works. Another alias, display name, username-like email or similar address does not resolve the person. |
| A57 | Proof refresh uses the sharer's tenant, first tenant or a union | Persist the signed tid or sync tenant on the recipient binding. Graph proof collection queries that tenant only with its own application credential. Different sharer/recipient tenants and configuration order do not alter eligibility. Do not scan other allowed tenants or borrow their domains. |
| A58 | Stored domain evidence was inferred too broadly | Proof capture uses only complete exact domain ids with isVerified:true. Absent/false, substring, suffix, wildcard and inferred parent/subdomain matches never create a positive proof. Sharing checks the stored exact domain locally, with a positive eligible control. |
| A59 | Password presence or an arbitrary emailVerified flag substitutes for a pin | A password account admitted through an inviter-pinned exact-email invitation resolves. An unpinned invitation, bootstrap admission, raw account and caller-supplied trust flag do not establish email eligibility. Existing admission success/refusal policy is preserved. |
| A60 | Historical provenance is guessed instead of using the approved join | Backfill requires this user's post-migration FirstSignIn invitation event plus an accepted nonempty pinned invite row with the same inviter id and exact canonical email. A bare email_verified flag, password, similar address or another user's proof cannot qualify. A76/A77 distinguish eligible and ineligible histories. |
| A61 | Stable tenant or account evidence is missing or crosses bindings | Missing/malformed object binding, missing stored tenant, Graph object-id or mail/UPN mismatch, or proof fields belonging to another account/user/tenant fails closed. Current proof must match its existing binding and allowed tenant. Neither local sharing nor refresh guesses a tenant from an email or scans alternatives. |
| A62 | Conversion or identity changes keep stale local proof usable | Canonical email, object, tenant or source changes invalidate incompatible proof atomically. convertUser from a password account selects Microsoft rules and cannot use stale pinned provenance. An older in-flight refresh cannot restore the invalidated proof. A matching new trusted refresh can establish only the current binding. |
| A63 | Recipient validation is bypassed by a valid email proof | System, removed and not-yet-admitted users still return the base masked error and get no grant. A verified disabled admitted recipient follows existing kernel validation and remains unable to read/sign in. A positive ordinary recipient control succeeds. |
| A64 | The fix silently changes username or id grants | Exact usernames and existing User/Group/Agent id operations retain A's behavior, including explicit grants to a person whose email is unverified. Share/manager/D1 checks and .agent guards remain. Email trust does not become actor authority or a global user-disable rule. |
| A65 | Graph outage selects a distinct sharing response or slow path | After creating fresh proof controls, stop Graph or make it answer 403, timeout and malformed bodies. Unknown, unverified and stale-proof email entries still return only no such user through local lookup, without Graph calls, waits or 503. A fresh positive proof still resolves unless a separate failed refresh has invalidated it. Other accepted batch entries keep normal per-person semantics. |
| A66 | Local person/proof lookup happens after sharing authority is lost | First entry demotes the owner or removes token Share. Later email entries return forbidden before local person/proof lookup. Hidden/missing/unauthorized targets retain masking. No share request, authorized or not, starts or joins a Graph refresh. Preserve the existing admission race controls. |
| A67 | Email verification substitutes a different actor or audit shape | Accepted verified-email grants/revokes retain the original Person or Token and ordinary command shape. Token labels remain owner display name via token name, including credential revocation. Rejected unverified matches append no event or audit entry. |
| A68 | A proof is renewed by lookup, failed refresh or unrelated tenant changes | Share requests never alter checkedAt or proof data. Only successful same-binding Graph reads renew positive evidence. A negative/failed current refresh leaves no current positive proof; a later share cannot fall back to it. Removing the stored tenant from the allowlist invalidates local eligibility immediately. |
| A69 | Proof survives failed admission or personal-data removal | Force account-insert and deferred-COMMIT failures: no usable pinned or Graph proof survives rollback. A successful capture binds the exact account/user/email/source. Account deletion and user removal erase retained email evidence; another account cannot inherit it. Backfill is idempotent and changes no kernel log or content grant. |
| A70 | Grantor credentials or user-directory rules weaken | Invalid/expired/revoked bearer cannot borrow a cookie or verified recipient to pass. Write scope, current Share, owner manager rights, demo protection and .agent writes keep their controls. Tokens still cannot list users; assistants/public callers gain no sharing surface. |
| A71 | Local proof classification or refresh publication is unproved or divergent | Cross-family-reviewed Bend proof and native differential gate cover binding/source/domain, inclusive 24-hour age, pinned admission/backfill and positive progress. A Quint/TLC model binds concurrent refresh publication/invalidation; an independent stale-completion bug fails replay. Frozen authorization definitions/laws and kernel-proven-7 stay unchanged. |
| A72 | Builds differ in local trust, data shape or errors | Both builds use identical local resolver, proof/binding schema, provenance/backfill and REST/MCP masked results. Run base sharing, new cases, gate:authz and tsrs typecheck on both. Preserve source revisions, both receipts and exact replay commands; no per-share Graph error or network path exists. |

### Local-proof review regressions

| Id | Failure that the gate must catch | Required result |
| --- | --- | --- |
| A73 | An allowed tenant without Graph consent is treated as verified or breaks sharing | Startup logs the tenant misconfiguration without secrets/emails. Its users get no proof, and later sharing masks them as unknown without Graph calls or 503. No other tenant is tried for them. A readable allowed tenant still captures proof and resolves its own accounts. |
| A74 | A sync-provisioned account needs an interactive login for email sharing | Entra sync stores its tenant and a matching Graph proof when it provisions the account. Before any Microsoft sign-in, local sharing resolves it. Bound unchanged accounts also refresh on the sync cadence. No old ID token or password provenance is needed or borrowed. |
| A75 | Proof age uses the wrong boundary or is extended on use | A matching Graph proof is usable at age 24 hours exactly, and unknown at 24 hours plus one millisecond. Future timestamps fail closed. Lookup, sign-in without successful Graph evidence and failed refresh never advance checkedAt. Password pinned evidence has no Graph-age expiry. |
| A76 | Eligible post-migration password history is not backfilled | A password account with its FirstSignIn invitation event and an accepted pinned invite for the same inviter/email gains native pinned provenance at startup. Case-insensitive exact email works. Repeat backfill makes no duplicate or Grant event. Later expiry/revocation of the accepted invite does not erase the historical pin. |
| A77 | Genesis or unmatched history is backfilled as a pin | Genesis-only account, missing/None invitation event, wrong inviter, mismatched or similar email, missing/unaccepted/unpinned invite, removed/system/unadmitted account or non-password current source does not qualify. An account admitted by a pinned invitation whose inviter was later removed, with its invite row cascade-deleted, remains username/id-only. Current password/admin/email_verified flags cannot repair missing history. Username/id controls still work. |
| A78 | Unvalidated tid or unrelated sync context overwrites a binding | Microsoft binding tenant comes from signature-validated tid; sync binding tenant comes from that Graph run. Unvalidated profile fields, another tenant's data and missing provenance do not set it. A conflicting existing tenant is not silently overwritten; no proof follows that conflict. Query only the bound tenant. |
| A79 | A late refresh restores evidence after a newer failure or identity change | Hold two refresh completions and complete them out of order. Per-account generation and binding revision reject stale positive/negative publication, including after email/source conversion. Publishing and invalidation commit atomically. A newer failed refresh cannot be undone by an older success. Quint trace replay catches a planted missing-generation check. |
| A80 | Scheduled refresh skips unchanged/never-signed-in accounts or renews without evidence | Advance the existing sync cadence with an unchanged Microsoft account and a sync-provisioned account that never signed in. Successful own-tenant Graph reads refresh their proof; failed reads leave no current positive proof. Interval zero preserves no-schedule behavior; proof ages out and share never starts a replacement refresh. |
| A81 | Sign-in refresh exceeds its budget, publishes before auth commit or completes after timeout | Hold authTransaction before COMMIT: no Graph proof publication occurs inside it. After COMMIT, Graph reads run outside the queue and publication uses a new short transaction. A Graph response or retry that exceeds the shared three-second sign-in refresh budget is aborted; Retry-After is never waited on. Sign-in still succeeds with no positive proof, and a late response cannot publish success. A later scheduled sync can establish the proof. A fast successful refresh publishes only after auth commit. |

## AF21: script in the print HTML on the docs origin (PR1-PR6)

Contract: the AF21 failure list of 2026-11-12, found by the HTML artifacts design review. The print routes serve the
stored page body as HTML on the docs origin. Cases in `print-*.case.ts`; controls C1 and C2 come first and use a page
the gate serves itself.

| Id | Failure that the gate must catch | Required result |
| --- | --- | --- |
| C1 | The browser probe cannot see script, so PR1/PR2 pass for the wrong reason | On a page of our own with no policy, every payload of `LIVE_IN_CHROMIUM` (57 of 70) is seen, and detections occur on load, click, submit and hover. |
| C2 | A CSP is taken to be enough | Under the PR3 policy, only `javascript:` form submissions (`action`, `formaction`) still run in Chromium; nothing else does. The server must remove those URLs too. |
| PR1 | Stored content runs script in `GET /api/pages/:id/print` | For the corpus in `printProbe.ts` (70 raw HTML payloads and 3 markdown links, four families: URLs, event attributes, elements, SVG/MathML), no script runs in headless Chromium on load, on click of every link and button, on form submit, or on hover. The reader still gets the document (200). |
| PR2 | The same through `GET /api/export/print/:ticket` | As PR1, with a fresh ticket for every reload. |
| PR3 | A print answer has no script-blocking policy | Both routes send `Content-Security-Policy` that forbids script (`script-src 'none'`, or `default-src 'none'` without script-src), with `object-src 'none'` (or default-src 'none' without object-src), `base-uri 'none'`, `form-action 'none'`, `frame-ancestors 'self'`, and `X-Content-Type-Options: nosniff`. |
| PR4 | The print document stops working | Through both routes: headings (base stylesheet h1 20pt), lists, task lists, tables with a repeating header, the wide-table class, code blocks, an uploaded image inlined as data: and a data: image in the body both render, the space export stylesheet applies, links keep their href (http, https, mailto, fragment, raw HTML; root- and path-relative as before the fix). The PDF export is a PDF whose text holds the body and the header/footer templates. |
| PR5 | Access changes | Anonymous print and `?ticket=1`: 401, also in a published space. Outsider and a space viewer on a restricted page: 404 `not found` on both. Ticket: `expiresInSeconds` at most 60, second use 404, unknown ticket 404, unused ticket after 61 s 404. Public site md/pdf/docx: 200 with their types as attachments; a restricted page 404. |
| PR6 | The builds differ | `git diff <merge-base>..<fix> -- server` without `index` lines is the same for `PR6_COMPARE` (older name `PR6_REACT`) on the legacy React build and `PR6_MAIN` on main. Without those variables every ref defaults to `HEAD`, so it compares nothing and passes vacuously. |
