# Expected-principal gate retarget

The contract requires cookie writes to declare the principal captured by the client. These changes affect test setup only. All assertions stay unchanged. Product source stays unchanged at `3d85ebc1`.

| Client | Old setup | New setup | Evidence |
| --- | --- | --- | --- |
| `e2e/onboarding/api.ts` `Actor.raw` | Cookie writes omitted the declaration. | Non-read cookie requests send `user:<Actor.id>`, captured when the actor signs in. Explicit headers and bearer requests keep their caller declaration. | Baseline `034a42ef`: exit 1; 24 PASS, 3 RED and 65 HARNESS_ERROR. All 68 non-passing cases report missing principal declarations directly or through phase setup. Receipt: `e2e/onboarding/artifacts/1793362515707-62265/results.json`; cleanup passed. |

The one retarget rerun at `737eb064` exited 1: 79 PASS, 13 RED, no HARNESS_ERROR. Cleanup passed and `data/` was absent. The missing-declaration failures are closed. The first two remaining failures are I3: `access.ts:42-43` clicks **Sign out**, then waits for **Log in**. The product showed **Reload** instead (`screens/014-failure.png`). The coordinator classified this as a product regression: local sign-out must show **Log in**; only an externally detected account change needs **Reload**. Eleven later cases reused the ended sessions because I3 did not reach its re-login setup. No assertion changed. Further onboarding runs wait for Astra's EP-87 product commit. Receipt: `e2e/onboarding/artifacts/1793362892086-28341/results.json`.

## Shared session fixtures

The HTTP baseline at `eb3a28ba` exited 1 after its third server start timed out at 120 seconds. It did not write a fresh comparison report; old report files are not results for this run. Its earlier server starts reached cookie-write 409 responses with the old client that omitted the declaration. Treat the startup failure as ENVIRONMENT, and the absent declarations as HARNESS. No product verdict follows from this incomplete run. Server, shared and database sources stayed unchanged.

| Client | Old setup | New setup | Assertion changes |
| --- | --- | --- | --- |
| `e2e/principal-fixture.ts` | No shared session-owner capture. | Capture owner from existing successful sign-in/session fixtures. Keep it by session token across cookie-jar changes and credential revocation. Never resolve identity at write time. | None. |
| `e2e/auth/client.ts` | Cookie writes omitted the declaration. | Stamp the session's captured user for non-read same-origin cookie writes. Bearer requests stay independent. | None. |
| `e2e/authz-sockets/client.ts` | HTTP writes and socket handshakes omitted the declaration. | Capture the existing `sessionUser` result; stamp HTTP writes and the socket query. Anonymous sockets declare `anonymous`. | None. |
| `e2e/offline-ids/harness.ts` | Cookie writes omitted the declaration. | Capture the existing admin/member fixture ID and stamp each write. | None. |
| `e2e/user-removal/http.ts` | Cookie writes omitted the declaration. | Capture successful auth/session observations and stamp writes. No refresh occurs during a queued write. | None. |
| `e2e/user-removal/presence.ts` | Presence handshake omitted the declaration. | Send the target actor's captured ID in the socket query. | None. |

These shared setup changes follow the coordinator's missing-declaration retarget authorization. The socket, offline and removal clients use the same retired setup as the observed HTTP client. Their first full runs use this setup. Existing invalid-cookie and bearer controls keep their authentication path.

The shared fixture set typechecked with `tsrs` at product `edb45b81`: exit 0. Command: `./node_modules/.bin/tsrs -p artifacts/expected-principal-gates-034a42ef/gate-fixture-tsconfig.json --noEmit`. The config includes all six fixture modules explicitly.

## EP-87 product verification

Product `edb45b81`, tested at `32fbe631`: the unchanged full onboarding gate passed 92/92, exit 0. Both I3 local-sign-out checks and all eleven former cascades passed. Cleanup passed and `data/` was absent. Receipt: `e2e/onboarding/artifacts/1793365596090-41518/results.json`.

The runner passed its no-container preflight. A comments gate started before this runner opened its stack. The onboarding runner was then paused while its services were idle, and resumed after the foreign services cleared. The slot coordinator held all later launches. This scheduling collision is part of the run evidence; no assertion or product source changed.
