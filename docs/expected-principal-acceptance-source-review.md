# Expected-principal independent source review

## Admission checkpoint

Reviewed product: `9d1fbf03cc7756a01f9a6320b36ed88fba69a82b`.
Contract: ADR 0021 and EP-01–46 at `9dff8710`.
This review is separate from executable acceptance. It does not approve release.

| Model boundary | Source evidence | Atomicity and limit |
|---|---|---|
| Capture | `web/src/app/principalFetch.ts:8` | Capture precedes the first network await. Request bodies, signals and caller headers survive. |
| Credential resolution | `server/auth/identity.ts:124` | An explicit bearer selects its own path. Invalid bearer cannot fall back to the cookie. |
| HTTP admission | `server/auth/identity.ts:136` | One resolved identity passes active checks and comparison before attachment or handler execution. |
| Credential side effects | `server/auth/identity.ts:97` and `:115` | OAuth and PAT checks compare before token usage or authorization-agent allocation. |
| Auth mutation | `server/auth/http.ts:56` | The guard runs before Better Auth's transaction and handler. |
| Collab admission | `server/content/collabUpgrade.ts:181` | Comparison precedes room seeding and application WebSocket setup. Metadata lookup precedes comparison. |
| Events admission | `server/notifications/socket.ts:146` | Comparison precedes notification registration. A refusal gets only the typed close. |
| Shared decision | `shared/expectedPrincipal.ts:28` | Only this function decides missing, invalid and mismatch. Socket adapters reject ambiguous extraction. |
| First auth and replacement | `web/src/app/api-auth.ts:18` | Observation precedes the auth query result. A child cannot mount before that result. |
| Retirement | `web/src/app/expectedPrincipal.ts:25` | The gate closes before listener callbacks. Later auth cannot reopen it. |
| Refusal observation | `web/src/app/principalFetch.ts:15` | A recognized cloned 409 body retires before throwing. A lost body cannot manufacture a known refusal. |
| React projection | `web/src/app/auth/PrincipalBoundary.tsx:9` | React projects the closed gate separately. It removes children and clears queries. Reload requires a click. |
| Reconnect | `web/src/app/PrincipalWebsocketProvider.ts:13` | Frozen parameters retain capture. Retirement stops the socket and later connect calls. |
| Events reconnect | `web/src/app/notifications/socket.ts:49` | The URL is captured outside the reconnect closure. A typed close retires without a refresh callback. |
| Peer delivery | `web/src/app/PrincipalWebsocketProvider.ts:19` | `disableBc: true` removes direct Yjs edit and awareness delivery. |
| Offline entry | `web/src/app/offline/createPage.ts:58` | The active gate is checked before online or offline work. Local creation checks again after registry load. |
| Offline callback | `web/src/app/offline/ydocPersistence.ts:182` | Copy and seed check the gate after their awaited read. Admitted retention is separate from new action admission. |
| Discard follow-up | `web/src/app/sidebar/useLocalPageDiscard.ts:20` | After discard returns, each cleanup step checks the gate. |

## Existing protocols

The comparison occurs before a write enters its handler or queue.
A matching marker supplies no permission, credential validity or removal protection.
The existing user-removal and page-write-order models retain those separate duties.
A refused request must not enter either model as an admitted write.
Astra owns their source reviews and rebinds. Sol runs the resulting gates unchanged.

## Limits

The model abstracts storage, permissions, transaction queues and server acknowledgement.
Its source hashes detect drift; they do not prove TypeScript control flow.
The generated policy tests exercise actual TypeScript, not a second policy implementation.
Client fixtures establish transport ordering. The registered browser cases remain NOT RUN.

EP-47–65 at `f036dca3` extend ownership and Origin after this checkpoint.
The admission checkpoint cannot establish those new requirements.
The final acceptance receipt must name their separate source and checks.

## Ownership and Origin checkpoint

Reviewed product: `d27cb73e4912fb7ffc4eada52b73ace236c8ab23`.
Contract: EP-47–65 at `f036dca3`. The admission model keeps every earlier property and mutant.

| Boundary | Source | Review result |
|---|---|---|
| Metadata | `web/src/app/offline/db.ts:17` | Version 2 adds owned envelopes. Existing stores are read-only and their stamps are ignored. |
| Eligibility | `web/src/app/offline/ownership.ts:11` | Only a valid stamp equal to the admitted document owner is eligible. No login default adopts a record. |
| Namespace | `web/src/app/offline/ownership.ts:15` and `ydocPersistence.ts:24` | JSON tuples encode complete owner and page strings. The new prefix isolates old Yjs databases. |
| Local pages | `web/src/app/offline/localPages.ts:154` | Creation captures before registry loading. Update preserves the stamp after the patch. Lists expose only owned pages. |
| Dirty documents | `web/src/app/offline/dirtyDocs.ts:70` | Mark, clean and remap use owner/page keys. Explicit owners also preserve admitted retention after retirement. |
| Queued create | `web/src/app/offline/syncEngine.ts:103` | The record owner reaches persisted-state reads and the explicit create declaration. Retirement stops later attempts. |
| Remap | `web/src/app/offline/syncEngine.ts:130` | Copy, dirty-ID swap and open-session handoff retain the captured owner. The recovery source survives until later cleanup. |
| Headless flush | `web/src/app/offline/syncEngine.ts:184` | The record stamp reaches provider options and persistence. Acknowledgement clears the same owner's data. |
| Transport | `web/src/app/principalFetch.ts:9` | An explicit record declaration must equal the document's captured principal before fetch. |
| Retained reads | `web/src/app/offline/ydocPersistence.ts:169` | A retired document can inspect its original owner. It cannot select a replacement owner. |
| Discovery | `web/src/app/offline/retainedWork.ts:29` | Discovery reads database names. It never opens or deletes a legacy editor database. |
| Notice | `web/src/app/header/RetainedOfflineNotice.tsx:4` | The view receives counts. Foreign titles, content and actions have no row to render. |
| Origin guard | `server/auth/socketPrincipal.ts:11` | Exactly one raw Origin must equal the configured public origin. Alternatives do not supply authority. |
| Endpoint order | `server/content/collabUpgrade.ts:162`, `server/notifications/socket.ts:145` | Origin refusal precedes identity lookup and principal comparison. A same-origin mismatch keeps the typed close. |

The ownership model abstracts keys as tuples. Generated runtime checks test the actual encoder and memory store.
The Origin binding reads call order. Real socket tests count identity calls and inspect HTTP refusal.
Browser cases cover actual IndexedDB upgrades, legacy stores and retained recovery. They remain NOT RUN until a slot.

## Historical product RED

EP-43 revoked-session queued create returns 201 and allocates a page after revocation completes.
The scheduler calls the real comparison and changes the session before the real authorization transaction.
`server/routes.ts:325` queues creation. `actorFrom` reads the actor without a credential recheck.
These paths are unchanged between `f655d92d` and `9d1fbf03`.
Astra independently confirms this is a pre-existing product defect. No test or product workaround is applied.
Removal returns the established opaque 404 and allocates nothing. Its original fixture expectation of 401 was wrong.

## Common transaction and pending socket checkpoint

Reviewed product: `c48b9dd55fb1a0d2bdda9a180dd0369b07c91eed`.
Contracts: EP-66–78 `4112cbe5`, EP-79–81 `c745d46a`, EP-82–83 `f3e69b1d`, EP-84–85 `03b3e549`.
This extends the admission, ownership and Origin reviews above. It does not replace their limits.

| Boundary | Source | Atomicity and limit |
|---|---|---|
| Request capture | `server/index.ts:87`, `auth/writeCredential.ts:25` | The global route wrapper enters context around the actual handler after parsing. It copies headers. Resolution can bind only the same credential and principal. |
| Raw validity | `server/auth/identity.ts:154` | Session token and owner, PAT ID and scope, or OAuth connection, owner and scope stay bound. Expiry and revocation are fresh reads. |
| Queue admission | `server/authorization/store.ts:125` | Queue and advisory lock precede current-state reload and `admitCredentialWrite(client)`. The callback cannot allocate before that await returns. |
| Write client | `server/auth/writeAdmission.ts:7` | The check uses the write client for fresh kernel facts. Its raw validity queries inherit the active transaction. The cutoff is admission, not commit. |
| Plain transaction | `server/db/pool.ts:157` | A new transaction checks before the callback. Nested work shares the active client; successive work enters a new transaction. |
| Standalone SQL | `server/db/pool.ts:109` | Authenticated standalone statements enter the common transaction owner. Read classification selects PostgreSQL READ ONLY, including read-only tokens using WITH. Arbitrary SQL parsing is not formally proved. |
| Outer publication | `server/content/pageContent.ts:129`, `db/afterWriteCommit.ts:4` | A joined transaction registers snapshots and notices with the outer owner. A callback return is not a commit. |
| Dirty generation | `server/content/roomSaveOwner.ts:235` | Joined explicit flush consumes its observed generation only after outer commit. Rollback keeps pending accepted work. |
| Live structured edits | `server/content/roomWriteMode.ts:9`, `server/collab.ts:1215`, `:1618` | Authenticated requests stage board/table edits through the committed-content owner before changing live Yjs state. |
| Pending watch | `server/auth/socketAdmission.ts:15` | A session watcher is installed before the common transaction check. Resolution remains a separate earlier await. |
| Seed and cancellation | `server/auth/socketAdmission.ts:20` | The empty transaction admits the credential before preparation. Revocation during preparation sets `ended` and destroys the raw socket. A later result cannot activate it. |
| Activation overlap | `server/auth/socketAdmission.ts:25` | Activation is synchronous and outside credential context. Live registration occurs before `finally` removes the pending watch. The model treats that no-await interval as one step. |
| Accepted durability | `server/content/collabUpgrade.ts:185` | The activated application socket creates persistence outside request credential context. Already accepted edits do not become new writes from a revoked session. The runtime test holds the content row during revocation. |
| Confirmed commit | `server/db/pool.ts:72` | A COMMIT response with command ROLLBACK throws before SQL publication callbacks. Authorization transactions also confirm the command. |
| Expired scope | `server/authorization/store.ts:147`, `:156`, `db/transactionContext.ts:16` | Context expires before commit callbacks and client release, including failure. Deferred work retains the request credential but cannot retain completed admission. |

The new credential model has distinct credential and principal identities. It separates queue, admission, allocation and completion. An admitted transaction can finish after revocation. A later transaction must recheck. One monotone validity loss abstracts revocation, expiry or scope loss; scope regain is outside the bound.

The socket preparation model checks both revocation orders and the registration handoff. It checks that accepted persistence has no inherited credential dependency. It makes no fairness or eventual persistence proof. The existing page-write-order model remains responsible for its own durability protocol.

The independent completion suite also runs unchanged at `08351ee9`. All five cases fail for the intended pre-fix behavior: a swallowed SQL error reports HTTP 200, and all four deferred cases still expose the completed authorization client. The same five cases pass at `c48b9dd5`.

The historical removal assertion changes from 404 to 401 only after EP-66/78 moves credential admission before actor reconstruction. The page-allocation assertions remain unchanged. The old `9d1fbf03` removal 404 receipt remains valid for that source. Final runtime and existing-model results are recorded in the acceptance receipt.

## First-use OAuth registration

Contract: EP-86 at `7be7e55b`. The final product hash is recorded in the results receipt.
`server/auth/identity.ts:107` enters the existing registration transaction before allocating an agent.
`server/auth/oauthRegistration.ts:5` locks client, consent and access token in parent-to-child order on that transaction's client.
It reruns the existing verifier and compares original user, client, connection and access-token IDs.
The transaction uses the current scopes. Missing or replaced authority returns null and retains the MCP 401 challenge.
`resolveIdentity` binds request credentials only after this registration returns an accepted identity.

The credential model's OAuth branch requires a registration check inside the queue before allocation.
Its original-credential property represents the complete initiating credential; it does not infer equality of individual SQL columns.
The runtime case separately replaces the consent for the same user and client, so user equality alone cannot hide grant substitution.
The source adapter reads the registration-check-before-allocation call order. Hash coverage includes the helper and verifier.

At final product `3d85ebc1`, the unchanged queued revocation/removal tests both pass with zero page allocation.
The independent existing gates also pass unchanged. The historical EP-43 RED is closed; its original receipt remains.
