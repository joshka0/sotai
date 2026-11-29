# Source review after target merge

The target merge preserves the formal models, configuration constants, invariant definitions, temporal properties and mutant expectations.
The changes below retain the modeled steps. Extra protocol or email-proof decisions remain outside these bounded models.
The separate viewer-refusal Quint and email-trust Bend evidence remains owned by those features.

| Guard | Decision | Covered files changed by target merge |
| --- | --- | --- |
| assistant-runtime | Source reviewed; binding blocked | 3 |
| entra-sync | Rebind | 6 |
| expected-principal-writes | Rebind | 12 |
| mcp-transfer | Rebind | 40 |
| page-index | Source reviewed; binding held | 2 |
| page-write-order | Source reviewed; binding held | 7 |
| pdf-ocr | Source reviewed; binding held | 2 |
| session-teardown | Source reviewed; binding held | 60 |
| user-removal-fence | Source reviewed; binding held | 9 |

## Preserved source steps

- `server/authorization/store.ts:241` still checks the kernel before append. Added token metadata stays inside the same transaction and authorization queue.
- `server/assistant/tools.ts:43` adds share_node to MCP-only tools. It cannot add an assistant-run tool path or bypass the run-write gate.
- `server/auth/http.ts:81` still runs sign-in in authTransaction. Email-proof refresh starts only after that transaction commits.
- `server/auth/microsoftSignIn.ts:27` keeps oid/sub account selection and verified ID-token handling. It moves from betterAuth.ts and adds captured tenant metadata.
- `server/entraSync/apply.ts:63` keeps S.transaction, assertGeneration, then applyInside. Proof publication is inside that existing transaction.
- `server/entraSync/run.ts:57` still starts the generation before directory planning; each apply passes that same generation and still awaits deletion cleanup.
- `server/auth/graphEmailProofs.ts:74` and `:83` fence extra proof/tenant transactions with assertGeneration. They change proof metadata, not EntraPlan users, account keys, local/sync disable causes or the held-plan digest.
- `server/auth/emailProofs.ts:58` and `:84` serialize account-proof writes and require a live admitted owner. Migration074 cascades proof deletion through both user and account foreign keys.
- `server/auth/personalDataAdapter.ts:67` keeps base account/session creation inside lockOwners. Pinned-admission capture stays inside that fence.
- `server/content/collabUpgrade.ts` keeps origin admission before identity resolution and socket admission before upgrade. New checkpoint/refusal dispatch follows admission; it is not the expected-principal state machine.
- `web/src/app/offline/flushDirtyDoc.ts:136` still awaits persistence destruction before finally destroying the headless document. The finalizer moves from syncEngine.ts.
- `web/src/app/collabOffline.ts:425` tracks the whole close-copy actor promise before doc.destroy. Pending work and errors remain inside the existing closure join.
- `web/src/app/offline/closingCopy.ts:58` joins actor completion, stop and reopened-copy release. The actor's byte-copy repair ordering is outside the teardown model's opaque close operation.
- `web/src/app/offline/flushActor.ts:117` joins the fiber; `:118` propagates its captured first storage error. The enclosing closure still waits for that result.
- `web/src/app/offline/retirementRecovery.ts:171` still awaits stored-document sync. Refusal adds an awaited dirty-record write and rejects; it never acknowledges the stored key. The existing unconfirmed/uncertain sync outcome covers that outer promise.
- `web/src/app/offline/dirtyDocs.ts:56` still joins every tracked write. Extra refusal metadata uses the same trackWrite owner and does not skip that join.
- `web/src/app/offline/ydocPersistence.ts` adds storage-unavailable notifications; load-before-close, retained recovery snapshots and destruction ownership stay unchanged.
- `server/index.ts:183` adds audit cleanup startup. `server/shutdown.ts:99` joins its stop. AuditRetention deletes audit_log rows, not page bodies, index generations, OCR state or transfer reservations.
- Activity screens use the existing captured request stamp and child lifetime/sequence gates. Locale, CSS, badge text, tests and npm gate scripts do not change formal steps.
- Added sharing/email-proof files do not add an advisory namespace. Transfer reservation, upload and assembly transactions remain unchanged.

## Resource corrections

Assistant-runtime retains every configuration and all checks. MC and Lifecycle use a 5 GiB heap; other configurations keep 3 GiB. One processor, one worker and SerialGC preserve the transition graph and full temporal checking.
Page-index retains every configuration and all checks. It uses 3 GiB, one processor, one worker and SerialGC, with -lncheck final. This runs the same temporal obligations once over the complete graph instead of repeated partial-graph checks.
Every full guard has an external 19-minute timeout. A timeout is a failure, not a catch or pass.

## Receipt status

See [the current receipt](target-merge-main-receipt.md) and [the machine-readable results](target-merge-main-results.json). Only full passing guards advance their sync marker. The other markers remain held. No product source changes in this review.

## Assistant runtime block

The exact full guard at `da4cfc66` exits 124 after the external 1140-second limit. Eighteen positive instances pass. MC remains incomplete at its last progress report; Lifecycle and all 39 mutants are not reached. The assistant sync marker retains its previous verified source. This is a runtime-budget block, not a completed model check.
