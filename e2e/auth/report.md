# Sign-in acceptance gate

Run: 2026-10-24T21:53:11.597Z

Source under test: `e003438f5168b91bc1386e1fe6ab48376f2520ae`. The gate files have the SHA-256 hashes in `artifacts/run.json`.

Command: `e2e/auth/run.sh`

Exit code: 0. Cases: 67. Passed: 67. Failed: 0.

Server log: [artifacts/server.txt](artifacts/server.txt). Result data: [artifacts/results.json](artifacts/results.json).

The log strips URL queries and invitation secrets. All identities and keys are local fixtures.

The suite ran against the repository server with PostgreSQL 17, Redis 7, and the containerized OIDC issuer.

| Item | Cases | Pass | Fail | Result and first failure |
|---|---:|---:|---:|---|
| 1 | 1 | 1 | 0 | PASS |
| 2 | 1 | 1 | 0 | PASS |
| 3 | 1 | 1 | 0 | PASS |
| 4 | 4 | 4 | 0 | PASS |
| 5 | 1 | 1 | 0 | PASS |
| 6 | 1 | 1 | 0 | PASS |
| 7 | 1 | 1 | 0 | PASS |
| 8 | 2 | 2 | 0 | PASS |
| 9 | 1 | 1 | 0 | PASS |
| 10 | 2 | 2 | 0 | PASS |
| 11 | 1 | 1 | 0 | PASS |
| 12 | 2 | 2 | 0 | PASS |
| 13 | 2 | 2 | 0 | PASS |
| 14 | 1 | 1 | 0 | PASS |
| 15 | 1 | 1 | 0 | PASS |
| 16 | 5 | 5 | 0 | PASS |
| 17 | 1 | 1 | 0 | PASS |
| 18 | 1 | 1 | 0 | PASS |
| 19 | 1 | 1 | 0 | PASS |
| 20 | 1 | 1 | 0 | PASS |
| 21 | 3 | 3 | 0 | PASS |
| 22 | 5 | 5 | 0 | PASS |
| 23 | 1 | 1 | 0 | PASS |
| 24 | 1 | 1 | 0 | PASS |
| 25 | 4 | 4 | 0 | PASS |
| 26 | 3 | 3 | 0 | PASS |
| 27 | 1 | 1 | 0 | PASS |
| 28 | 1 | 1 | 0 | PASS |
| 29 | 1 | 1 | 0 | PASS |
| 30 | 1 | 1 | 0 | PASS |
| 31 | 6 | 6 | 0 | PASS |
| 32 | 4 | 4 | 0 | PASS |
| 33 | 5 | 5 | 0 | PASS |

## Coverage limits

- A case that fails in fixture setup has no behavioral result for its later assertions. It is failed, never skipped.
- Items blocked by bootstrap sign-up are weakly covered in this baseline. They need a rerun after the adapter and implementation align.
- The suite uses HTTP and real WebSockets. It does not prove browser rendering, browser cookie enforcement, or a built-container runtime.
- Item 9 samples three protected route families plus users and PATs; it cannot prove every future route.
- Item 17 checks public account state and the original password. It cannot inspect private provider-link rows.
- Item 22 covers token create/list/revoke, profile change and user administration; it does not enumerate every admin route.
- Item 23 rejects a concrete privilege union. It does not mandate one precedence rule for every pair of valid credentials.
- Item 7 proves the active limit blocks a correct password. It does not wait for the limit to expire.
- Item 25 uses dynamic client registration, which the contract permits instead of CIMD.
- Items 7, 10, 31 and 32 use bounded rate-limit, expiry and socket-close timing assumptions documented in README.md.
- No case depends on Better Auth table names. Account absence is observed through the administrator user API.

## Per-case results

| Item | Case | Result | Reason |
|---|---|---|---|
| 01 | [01] uninvited signup creates no account | PASS |  |
| 02 | [02] bootstrap creates exactly one admin and refuses other addresses | PASS |  |
| 03 | [03] empty instance with bootstrap unset refuses every signup | PASS |  |
| 04 | [04] invitation is bound to its email and a refusal does not consume it | PASS |  |
| 04 | [04] expired invitation creates no account | PASS |  |
| 04 | [04] revoked invitation creates no account | PASS |  |
| 04 | [04] an invitation can be accepted only once | PASS |  |
| 05 | [05] only instance admin can create invitations | PASS |  |
| 06 | [06] unknown email and wrong password have identical refusals | PASS |  |
| 07 | [07] failed attempts rate-limit even a correct password | PASS |  |
| 08 | [08] session cookie protects API with PUBLIC_URL http | PASS |  |
| 08 | [08] session cookie protects API with PUBLIC_URL https | PASS |  |
| 09 | [09] sign-out revokes the captured session on all protected route families | PASS |  |
| 10 | [10] missing and made-up sessions are refused with 401 | PASS |  |
| 10 | [10] an issued session expires and is refused with 401 | PASS |  |
| 11 | [11] foreign Origin cannot change the account | PASS |  |
| 12 | [12] disable revokes the existing session, password login and PAT | PASS |  |
| 12 | [12] disable revokes issued MCP OAuth access and refresh tokens | PASS |  |
| 13 | [13] last admin cannot be disabled | PASS |  |
| 13 | [13] last admin cannot be demoted | PASS |  |
| 24 | [24] OAuth metadata describes MCP and PKCE authorization server | PASS |  |
| 25 | [25] dynamic client completes S256 code flow; code is single use | PASS |  |
| 25 | [25] OAuth refuses plain PKCE and creates no grant | PASS |  |
| 25 | [25] OAuth refuses none PKCE and creates no grant | PASS |  |
| 25 | [25] S256 exchange refuses the wrong verifier | PASS |  |
| 26 | [26] anonymous cannot approve browser consent | PASS |  |
| 26 | [26] PAT cannot approve browser consent | PASS |  |
| 26 | [26] OAuth cannot approve browser consent | PASS |  |
| 27 | [27] OAuth access token initializes MCP but is refused on REST | PASS |  |
| 28 | [28] refresh token rotates; replay revokes the whole grant | PASS |  |
| 29 | [29] revoking an OAuth connection revokes its access and refresh tokens | PASS |  |
| 30 | [30] MCP refuses a live cookie without a bearer token | PASS |  |
| 31 | [31] collaboration socket refuses missing session | PASS |  |
| 31 | [31] collaboration socket refuses made-up session | PASS |  |
| 31 | [31] collaboration socket refuses expired session | PASS |  |
| 31 | [31] notification socket refuses missing session | PASS |  |
| 31 | [31] notification socket refuses made-up session | PASS |  |
| 31 | [31] notification socket refuses expired session | PASS |  |
| 32 | [32] sign-out closes an open collaboration socket | PASS |  |
| 32 | [32] disable closes an open collaboration socket | PASS |  |
| 32 | [32] sign-out closes an open notification socket | PASS |  |
| 32 | [32] disable closes an open notification socket | PASS |  |
| 33 | [33] removed route /api/auth/setup answers 404 | PASS |  |
| 33 | [33] removed route /api/auth/google/start answers 404 | PASS |  |
| 33 | [33] removed route /api/auth/google/callback answers 404 | PASS |  |
| 33 | [33] removed route /api/auth/github-connect/start answers 404 | PASS |  |
| 33 | [33] removed route /api/auth/github-connect/callback answers 404 | PASS |  |
| 14 | [14] configured-tenant SSO provisions once with everyone and no admin rights | PASS |  |
| 15 | [15] another tenant cannot provision an account | PASS |  |
| 16 | [16] OIDC rejects wrong signature without provisioning | PASS |  |
| 16 | [16] OIDC rejects wrong issuer without provisioning | PASS |  |
| 16 | [16] OIDC rejects wrong audience without provisioning | PASS |  |
| 16 | [16] OIDC rejects wrong nonce without provisioning | PASS |  |
| 16 | [16] OIDC rejects wrong expiry without provisioning | PASS |  |
| 17 | [17] SSO cannot link an existing password account or change its login | PASS |  |
| 18 | [18] disabled SSO account cannot sign in again | PASS |  |
| 19 | [19] PAT is shown once, is absent from listing, and can be revoked | PASS |  |
| 20 | [20] PAT bearer authenticates REST and a false bearer does not | PASS |  |
| 21 | [21] revoked PAT is refused with 401 | PASS |  |
| 21 | [21] made-up PAT is refused with 401 | PASS |  |
| 21 | [21] disabled PAT is refused with 401 | PASS |  |
| 22 | [22] PAT cannot perform cookie-only create | PASS |  |
| 22 | [22] PAT cannot perform cookie-only list | PASS |  |
| 22 | [22] PAT cannot perform cookie-only revoke | PASS |  |
| 22 | [22] PAT cannot perform cookie-only account | PASS |  |
| 22 | [22] PAT cannot perform cookie-only admin | PASS |  |
| 23 | [23] member cookie plus admin PAT cannot obtain admin rights | PASS |  |
