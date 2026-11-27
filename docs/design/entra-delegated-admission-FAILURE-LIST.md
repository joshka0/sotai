# Entra delegated admission failure list

Date: 2026-11-16. Independent acceptance contract for issue #17.

Governing records: ADR 0029, `entra-delegated-tokens.md`, ADR 0021's
credential transaction admission amendment, and MT11. The existing
`CredentialAdmission` and `OperationsFinish` model properties remain unchanged.
No `decided:` tag occurs on the affected functions or their admission helpers.

An independent author owns the acceptance tests. The implementer owns only
the pre-fix reproduction in `e2e/jwks-lock/repro.ts`.

| ID | Failure trigger | Required result |
| --- | --- | --- |
| J01 | JWKS cache expires or a key id needs a fetch during initial resolution | Verify before queue entry. A stalled endpoint does not hold advisory lock 590161 or the local authorization queue. |
| J02 | JWKS cache expires after resolution and before transaction admission | Admission uses the verified local key. No discovery or JWKS fetch occurs under the lock. |
| J03 | Discovery cache is empty or a previous discovery failed | Discovery runs before queue entry and has an explicit five-second timeout, including its response body. A timeout refuses authentication. |
| J04 | Discovery or JWKS stalls while another replica needs authorization | The other replica obtains lock 590161 without waiting for the stalled fetch. Measure lock ownership and queue wait. |
| J05 | A resolved identity is used with another bearer token, including another token for the same app and user | Refuse it. A verified key or grant cannot authorize a replacement raw credential. |
| J06 | A copied or constructed identity lacks its verified token result | Refuse it without a network request under the lock. |
| J07 | The original token expires while waiting for admission | Recheck exp with the existing five-minute clock tolerance after queue entry. Refuse before allocation when expired. |
| J08 | A token is not yet valid, has the wrong issuer or audience, or fails the RS256 signature check | Preserve the existing jose claim and signature checks. Refuse authentication. |
| J09 | The configured tenant, calling app, audience or issuer no longer accepts the token | Apply the current configuration at admission. Refuse before allocation. |
| J10 | The token has only read scope, lacks delegated scopes or is app-only | Refuse write admission. Keep per-token scopes even when the app and user share an agent principal. |
| J11 | The Entra account mapping is deleted or points to another user before admission | Read the account on the active write client and refuse the original identity. |
| J12 | The user is disabled or the agent is revoked before admission | Keep stillActive inside the transaction. Refuse before allocation. |
| J13 | A request opens successive write transactions after a credential or account change | Each transaction rechecks locally. A prior admission is not reused. |
| J14 | Asset transfer reauthenticates before its queue and revalidates within it | Carry that resolution's verified result to revalidation. Preserve credential kind, credential id, owner, scope and account checks. |
| J15 | A PAT, MCP OAuth token or session reaches the changed code | Keep its existing recheck and write-client behavior. No Entra proof is required for these kinds. |
| J16 | Discovery recovers after a failed request | A later request may resolve normally. Do not turn the failed request into successful authentication or retry it inside the lock. |
| J17 | An Entra principal already exists, or a different request registers it first | Keep one agent per app and person, editor ceiling 3, and the existing authorization publication order. |

The reproduction command is
`DATABASE_URL=postgres://postgres@127.0.0.1:<fixture-port>/postgres node_modules/.bin/tsx e2e/jwks-lock/repro.ts jwks`.
Replace `jwks` with `discovery` for the separate discovery case. Use a private
throwaway PostgreSQL instance. Each run creates and removes its own schema.
The endpoint fault holds a response for 600 ms. The JWKS case advances only
`Date.now` by 601 seconds to expire jose's key cache; token claim time still
uses the real clock. The discovery case first clears the successful cache
through a failed discovery request. Both cases start with a real resolved
identity and call the real credential recheck under the authorization lock.
