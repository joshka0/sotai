# Source review: assistant runtime at 32386683

Reviewed source: `32386683` (main). Previous sync: `c19eac7b80ae60e75fa91cd647c15106d2a362a9`.
Audit date: 2026-11-17. Independent source audit for JOS-53.

## Governing records

Read the whole `.claude/skills/verify-assistant-runtime/SKILL.md`, ADR 0016,
ADR 0030, and newest committed review `source-review-agent-runtime.md`.
Read all five root model modules: AssistantRuntime, RuntimeSwitch, ToolWrites,
StopDrain and RunGrant. The prior review defines the grant hook boundary:
DisableCommit precedes Revoke; calls in that interval are outside its guarantee.
COMMIT completion may follow abort, but must precede terminal.

The skill requires every covered diff to be reviewed before sync. This report
changes no property, action, bound, constant, mutant, configuration or sync marker.
It is source-order evidence, not a model-check or native acceptance receipt.
The brief forbids TLC, tests, commits, pushes, delegation and worktrees; none ran.
Only this report is written. Fleet memory could not be read: its bridge refused
the connection. That does not replace the repository records above.

## Inventory and method

The exact coverage paths come from the skill's coverage block, including the
recursive Bedrock directory. `git diff --name-only c19eac7b 32386683 -- <coverage>`
returns **63 files**, 1,361 insertions and 492 deletions. Review used the full
covered diff and a second diff with whitespace and blank-line changes ignored.
A whitespace-only classification means source comparison, not a parsed AST check.
No AST-equivalence claim relies on a parser.

The inventory below includes documents, tests, new files and removed code.
The function table then separates named function changes, including formatting.
Nested route/callback changes are recorded under their owning function. Boundary
comments and declarations are also inventoried; they have no executable effect.
Files outside the coverage list not named in this report remain unaudited.
Files outside the coverage list were read only to follow the listed extractions
and their write/admission dependencies. This is not an audit of other repo changes.

| Covered file | Classification and source-order effect |
| --- | --- |
| `docs/design/agent-runtime.md` | No executable change: product/protocol names and HKDF label updated to match implementation. |
| `docs/design/assistant-bedrock.md` | No executable change: product and tool names updated. |
| `server/assistant/admission.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/agentConfig.ts` | No executable change: comments, fixture/tool spelling and blank lines; production source order unchanged. |
| `server/assistant/agentEvents.ts` | No executable change: comments, fixture/tool spelling and blank lines; production source order unchanged. |
| `server/assistant/agentRuntime.ts` | No modeled effect: service URL path becomes `/api/sotai/runs`; admission, signal, grant closure and adapter return order stay fixed. |
| `server/assistant/bedrock/budget.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/bedrock/environment.test.ts` | No executable change: comments, fixture/tool spelling and blank lines; production source order unchanged. |
| `server/assistant/bedrock/environment.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/bedrock/failures.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/bedrock/stream.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/bedrock/turn.test.ts` | No executable change: comments, fixture/tool spelling and blank lines; production source order unchanged. |
| `server/assistant/bedrock/turn.ts` | No executable change: comments, fixture/tool spelling and blank lines; production source order unchanged. |
| `server/assistant/cursorRuntime.ts` | No executable change: comments, fixture/tool spelling and blank lines; production source order unchanged. |
| `server/assistant/cursorTools.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/grantedRuns.ts` | No executable change: comments, fixture/tool spelling and blank lines; production source order unchanged. |
| `server/assistant/publicRoutes.ts` | No executable change: comments, fixture/tool spelling and blank lines; production source order unchanged. |
| `server/assistant/routes.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/runDrain.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/runState.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/runStore.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/runTerminal.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/runs.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/runtime.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/runtimeErrors.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/runtimePolicy.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/runtimeRoutes.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/settingsRoutes.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/sharedKeys.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/store.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/assistant/tools.ts` | No modeled effect: renamed MCP builder/client and tool names; sharing and public task exclusions narrow discovery. Guarded call and RunWrites scope stay fixed. |
| `server/auth/accounts.ts` | No executable change: comments, fixture/tool spelling and blank lines; production source order unchanged. |
| `server/auth/identity.ts` | No modeled effect: expected-principal checks, credential binding, OAuth registration lock and delegated recheck affect ordinary credentials. Shaped run grants still cannot fall through to ordinary identity. |
| `server/auth/personalData.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/auth/runGrant.ts` | No modeled effect: HKDF label renamed; event signing added with separate type and audience. Run claim verification still requires subject, run and scopes. Crypto and expiry remain assumptions. |
| `server/auth/store.ts` | No executable change: comments, fixture/tool spelling and blank lines; production source order unchanged. |
| `server/authorization/removeUser.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/authorization/routes.ts` | No modeled effect: sharing/personal-space policy and audit presentation. Existing disable after-COMMIT cleanup is retained. |
| `server/authorization/stateLoad.ts` | Already covered: read/load extracted from store; authorization replay is not assistant runtime policy cache. Bootstrap/load completion remains an IO assumption. |
| `server/authorization/store.ts` | Already covered: active transaction lifetime, credential admission and extracted reads preserve guarded COMMIT, publication and after-COMMIT cleanup. Deferred jobs explicitly leave SQL/credential scope too. |
| `server/authorization/syncUsers.ts` | No executable change: comments, fixture/tool spelling and blank lines; production source order unchanged. |
| `server/collab.ts` | Already covered: staged table edits/replacement and board staging retain CommitStart → CommitComplete → RoomPublish. Socket extraction and scalar-field move are binding gaps listed below; data markers are renamed. |
| `server/content/boardPersist.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/content/debouncedWriter.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/content/derivedWrites.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/content/docBodySave.ts` | No executable change: comments, fixture/tool spelling and blank lines; production source order unchanged. |
| `server/content/newTextPages.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/content/pageContent.ts` | No modeled effect: version author and artifact SHA fields added in existing transaction; restore presentation includes artifacts. Write ownership, COMMIT and snapshot publication order are unchanged. |
| `server/content/pageOrderIcon.ts` | No modeled effect: frontmatter helper renames and artifact kind admitted to existing index-only transaction. |
| `server/content/roomMerge.ts` | No modeled effect: frontmatter helper rename; snapshot merge and ownership unchanged. |
| `server/content/roomSaveOwner.ts` | Already covered: explicit flush recognizes any active transaction and consumes generation afterWriteCommit. RunWrites refusal still precedes this branch. |
| `server/content/roomWriteMode.ts` | Already covered: extracted staging predicate includes SQL/credential requests. `inRunWrites()` remains sufficient, so an assistant edit cannot use the shared save owner. |
| `server/content/tablePersist.ts` | Already covered: staged table writer accepts patches or replacement callback; private merged document is committed before room publication. |
| `server/db/afterWriteCommit.ts` | Already covered: routes callback registration to authorization or SQL owner; neither path runs it before COMMIT. |
| `server/db/personalTransaction.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/db/pool.ts` | Already covered: SQL context/admission and read transactions added. Explicit and one-statement writes still issue COMMIT through commitRunWrite; READ ONLY work cannot write application rows. |
| `server/db/runWrites.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/db/transactionContext.ts` | Already covered: work → inactive context → awaited guarded COMMIT → callbacks; failure clears active and suppresses callbacks. Additional pre-COMMIT awaits fit working/Rollback. |
| `server/indexV2/indexRun.ts` | No executable change: blank lines only; existing source actions unchanged. |
| `server/mcp/assetTransfer.ts` | No modeled effect: tool names and help text renamed together; tools remain excluded from assistant discovery. |
| `server/mcpRoutes.ts` | No modeled effect: ordinary identity gains expected-principal check; run grants still resolve first and capture the guarded OpenRun. MCP builder rename only. |
| `server/storage.ts` | No modeled effect: personal spaces, artifact metadata and product names change data decisions, not runtime order. Copy SQL extraction is a binding gap; unused withDocFileLock is deleted, not moved. |
| `shared/assistantRuntime.ts` | No executable change beyond comments/spacing; runtime union and policy schema unchanged. |

## Changed functions

S = same executable source (spacing/comments only); N = no modeled effect;
C = already covered by the named existing actions. Removed/moved functions name
their destination or removal. A row may also include an adjacent changed declaration.

| File and source line | Function or declaration | Class and mapping |
| --- | --- | --- |
| `docs/design/agent-runtime.md:1` | Module declarations / document / fixture callbacks | No executable change: product/protocol names and HKDF label updated to match implementation. |
| `docs/design/assistant-bedrock.md:1` | Module declarations / document / fixture callbacks | No executable change: product and tool names updated. |
| `server/assistant/admission.ts:31` | `admitRuntime` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/admission.ts:57` | `newConversationRuntime` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/agentConfig.ts:21` | `agentServiceUrl` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/agentConfig.ts:28` | `agentServiceAudience` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/agentEvents.ts:36` | `ndjsonLines` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/agentEvents.ts:55` | `parseAgentEvent` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/agentRuntime.ts:37` | `statusFailure` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/agentRuntime.ts:44` | `postRun` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/agentRuntime.ts:61` | `toolOutput` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/agentRuntime.ts:73` | `applyStep` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/agentRuntime.ts:92` | `readEvents` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/agentRuntime.ts:123` | `runAgentAssistant` | N: Endpoint name only; AdapterReturns/ManagerAbort unchanged. |
| `server/assistant/bedrock/budget.ts:31` | `reserveRequest` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/bedrock/budget.ts:43` | `settle` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/bedrock/budget.ts:55` | `addToolCalls` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/bedrock/environment.test.ts:18` | `configFile` | N: Fixture spelling/formatting; not production source or a new runtime action. |
| `server/assistant/bedrock/environment.test.ts:30` | `withProcessEnv` | N: Fixture spelling/formatting; not production source or a new runtime action. |
| `server/assistant/bedrock/environment.test.ts:43` | `destination` | N: Fixture spelling/formatting; not production source or a new runtime action. |
| `server/assistant/bedrock/environment.ts:34` | `bedrockEnvironment` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/bedrock/environment.ts:63` | `configuredEndpoint` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/bedrock/environment.ts:86` | `bedrockClient` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/bedrock/failures.ts:27` | `byStatus` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/bedrock/failures.ts:38` | `classifyBedrockError` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/bedrock/stream.ts:46` | `blockIndex` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/bedrock/stream.ts:61` | `accept` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/bedrock/stream.ts:106` | `metadata` | S: Formatting only inside ResponseAssembler; stream state order unchanged. |
| `server/assistant/bedrock/stream.ts:112` | `start` | S: Formatting only inside ResponseAssembler; stream state order unchanged. |
| `server/assistant/bedrock/stream.ts:119` | `delta` | S: Formatting only inside ResponseAssembler; stream state order unchanged. |
| `server/assistant/bedrock/stream.ts:153` | `finish` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/bedrock/turn.test.ts:49` | `toolResponse` | N: Fixture spelling/formatting; not production source or a new runtime action. |
| `server/assistant/bedrock/turn.ts:36` | `checkpoint` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/bedrock/turn.ts:43` | `toolCalls` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/bedrock/turn.ts:69` | `assistantContent` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/bedrock/turn.ts:85` | `streamResponse` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/bedrock/turn.ts:131` | `runTools` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/bedrock/turn.ts:149` | `runBedrockAssistant` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/cursorRuntime.ts:52` | `modelSelection` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/cursorRuntime.ts:59` | `cursorRuntimeAvailable` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/cursorRuntime.ts:67` | `loadCursorSdk` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/cursorRuntime.ts:73` | `configureSdk` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/cursorRuntime.ts:93` | `verifyCursorApiKey` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/cursorRuntime.ts:101` | `listCursorModels` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/cursorRuntime.ts:111` | `resumeOrCreateAgent` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/cursorRuntime.ts:135` | `runCursorAssistant` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/cursorRuntime.ts:272` | `cursorSteps` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/cursorTools.ts:15` | `buildAssistantTools` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/grantedRuns.ts:46` | `openGrantedRun` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/grantedRuns.ts:60` | `revokeUserRuns` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/grantedRuns.ts:74` | `resolveGrantedRun` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/grantedRuns.ts:97` | `callTool` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/grantedRuns.ts:121` | `buildGrantedRunMcpServer` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/publicRoutes.ts:76` | `positiveIntEnv` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/publicRoutes.ts:93` | `requireAssistantSite` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/publicRoutes.ts:103` | `requirePublicVisitor` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/publicRoutes.ts:116` | `guestTokenMatches` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/publicRoutes.ts:125` | `findGuestConversation` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/publicRoutes.ts:135` | `guestOwnsRun` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/publicRoutes.ts:146` | `runStartThrottled` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/publicRoutes.ts:167` | `publicPageIdOrNull` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/publicRoutes.ts:178` | `registerPublicAssistantRoutes` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/routes.ts:58` | `resolveConversationForMessage` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/routes.ts:123` | `streamRunEvents` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/routes.ts:200` | `registerAssistantRoutes` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runDrain.ts:15` | `hasActiveRunOutside` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runDrain.ts:24` | `within` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runDrain.ts:49` | `settleRunsOutside` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runState.ts:82` | `emit` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runState.ts:91` | `pingAll` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runStore.ts:80` | `dbFinishRun` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runStore.ts:110` | `dbEndRunWithoutContent` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runStore.ts:141` | `recoverAfterRestart` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runStore.ts:171` | `loadTerminalFromDb` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runTerminal.ts:21` | `endSteps` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runTerminal.ts:48` | `finishDone` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runTerminal.ts:83` | `finishCancelled` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runTerminal.ts:115` | `finishError` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runTerminal.ts:144` | `settle` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runs.ts:99` | `startRun` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runs.ts:118` | `prepareRun` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runs.ts:217` | `setStep` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runs.ts:230` | `recordStep` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runs.ts:240` | `maybePersist` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runs.ts:251` | `executeRun` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runs.ts:326` | `discardRun` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runs.ts:357` | `peek` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runs.ts:370` | `subscribe` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runs.ts:390` | `stop` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runs.ts:410` | `getActiveRunForUser` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runs.ts:418` | `getActiveRunForConversation` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runtime.ts:63` | `runtimeDeadlines` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runtime.ts:69` | `executeAssistantRuntime` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runtimeErrors.ts:35` | `raceAbort` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runtimePolicy.ts:32` | `toPolicy` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runtimePolicy.ts:43` | `adopt` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runtimePolicy.ts:53` | `currentPolicy` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runtimePolicy.ts:68` | `requireRuntimeOn` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runtimePolicy.ts:83` | `assertCursorRuntime` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runtimePolicy.ts:100` | `savePolicy` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runtimeRoutes.ts:22` | `requireRuntimeAdmin` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/runtimeRoutes.ts:28` | `registerAssistantRuntimeRoutes` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/settingsRoutes.ts:31` | `buildSettingsResponse` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/settingsRoutes.ts:64` | `requireSpaceKeyAdmin` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/settingsRoutes.ts:74` | `registerAssistantSettingsRoutes` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/sharedKeys.ts:42` | `toKeyRow` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/sharedKeys.ts:63` | `getInstanceKeyInfo` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/sharedKeys.ts:75` | `getDecryptedInstanceKey` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/sharedKeys.ts:109` | `getPersonalKeysAllowed` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/sharedKeys.ts:129` | `getSpaceKeyInfo` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/sharedKeys.ts:142` | `getDecryptedSpaceKey` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/sharedKeys.ts:191` | `buildInstanceKeyInfo` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/sharedKeys.ts:207` | `verifySharedKeyBody` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/store.ts:47` | `getSettings` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/store.ts:56` | `getDecryptedCursorKey` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/store.ts:88` | `getModel` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/store.ts:147` | `insertConversation` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/store.ts:166` | `insertPublicConversation` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/store.ts:181` | `findPublicConversation` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/store.ts:194` | `findConversation` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/store.ts:200` | `findLatestConversation` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/store.ts:207` | `listConversations` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/store.ts:243` | `insertMessage` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/store.ts:256` | `listMessages` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/store.ts:266` | `findMessageById` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/tools.ts:76` | `truncate` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/tools.ts:108` | `buildReportUnansweredTool` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/tools.ts:170` | `buildReadSkillTool` | S: Formatting/comments only; source step unchanged. |
| `server/assistant/tools.ts:195` | `openAssistantTools` | N: Discovery names/exclusions; ToolStep and guarded call scope unchanged. |
| `server/auth/accounts.ts:48` | `updateAccount` | S: Formatting/comments only; source step unchanged. |
| `server/auth/accounts.ts:57` | `setPassword` | S: Formatting/comments only; source step unchanged. |
| `server/auth/accounts.ts:67` | `bootstrapOpen` | S: Formatting/comments only; source step unchanged. |
| `server/auth/accounts.ts:87` | `signUpWithInvitation` | S: Formatting/comments only; source step unchanged. |
| `server/auth/identity.ts:81` | `header` | S: Formatting/comments only; source step unchanged. |
| `server/auth/identity.ts:88` | `bearerToken` | S: Formatting/comments only; source step unchanged. |
| `server/auth/identity.ts:99` | `runGrantBearer` | S: Formatting/comments only; source step unchanged. |
| `server/auth/identity.ts:109` | `sessionIdentity` | S: Formatting/comments only; source step unchanged. |
| `server/auth/identity.ts:127` | `mcpOAuthIdentity` | N: Ordinary credential admission/revalidation; grant Lookup/ReadUser/ToolCall route remains separate. |
| `server/auth/identity.ts:165` | `entraDelegatedIdentity` | N: Ordinary credential admission/revalidation; grant Lookup/ReadUser/ToolCall route remains separate. |
| `server/auth/identity.ts:187` | `personalTokenIdentity` | N: Ordinary credential admission/revalidation; grant Lookup/ReadUser/ToolCall route remains separate. |
| `server/auth/identity.ts:198` | `credentialIdentity` | N: Ordinary credential admission/revalidation; grant Lookup/ReadUser/ToolCall route remains separate. |
| `server/auth/identity.ts:218` | `resolveIdentity` | N: Ordinary credential admission/revalidation; grant Lookup/ReadUser/ToolCall route remains separate. |
| `server/auth/identity.ts:236` | `credentialStillValid` | N: Ordinary credential admission/revalidation; grant Lookup/ReadUser/ToolCall route remains separate. |
| `server/auth/identity.ts:278` | `stillActive` | N: Ordinary credential admission/revalidation; grant Lookup/ReadUser/ToolCall route remains separate. |
| `server/auth/identity.ts:293` | `credentialHolds` | N: Ordinary credential admission/revalidation; grant Lookup/ReadUser/ToolCall route remains separate. |
| `server/auth/identity.ts:314` | `isCrossOriginCookieWrite` | S: Formatting/comments only; source step unchanged. |
| `server/auth/identity.ts:336` | `requireIdentity` | N: Ordinary credential admission/revalidation; grant Lookup/ReadUser/ToolCall route remains separate. |
| `server/auth/identity.ts:361` | `optionalIdentity` | N: Ordinary credential admission/revalidation; grant Lookup/ReadUser/ToolCall route remains separate. |
| `server/auth/personalData.ts:16` | `withPersonalDataWrite` | S: Formatting/comments only; source step unchanged. |
| `server/auth/personalData.ts:28` | `fencedWrite` | S: Formatting/comments only; source step unchanged. |
| `server/auth/personalData.ts:44` | `withConversationWrite` | S: Formatting/comments only; source step unchanged. |
| `server/auth/runGrant.ts:39` | `grantKey` | N: Renamed HKDF domain or new event token; crypto/protocol outside grant order model. |
| `server/auth/runGrant.ts:51` | `runGrantJwks` | S: Formatting/comments only; source step unchanged. |
| `server/auth/runGrant.ts:68` | `signRunGrant` | S: Formatting/comments only; source step unchanged. |
| `server/auth/runGrant.ts:87` | `signSotaiEvents` | N: Renamed HKDF domain or new event token; crypto/protocol outside grant order model. |
| `server/auth/runGrant.ts:110` | `verifyRunGrant` | S: Formatting/comments only; source step unchanged. |
| `server/auth/store.ts:1` | Module declarations / document / fixture callbacks | S: spacing/comments; constants unchanged. |
| `server/authorization/removeUser.ts:32` | `removeUserWrites` | S: Formatting/comments only; source step unchanged. |
| `server/authorization/removeUser.ts:79` | `deletePersonalData` | S: Formatting/comments only; source step unchanged. |
| `server/authorization/routes.ts:45` | `spaceSummary` | S: Formatting/comments only; source step unchanged. |
| `server/authorization/routes.ts:61` | `grantPeople` | N: Sharing, personal spaces and audit output; disable cleanup hook unchanged. |
| `server/authorization/routes.ts:75` | `auditPeople` | N: Sharing, personal spaces and audit output; disable cleanup hook unchanged. |
| `server/authorization/routes.ts:117` | `registerAuthorizationRoutes` | N: Sharing, personal spaces and audit output; disable cleanup hook unchanged. |
| `server/authorization/stateLoad.ts:8` | `read` | N: Extracted read/load; authorization state replay and IO, not runtime policy adoption. |
| `server/authorization/stateLoad.ts:45` | `load` | N: Extracted read/load; authorization state replay and IO, not runtime policy adoption. |
| `server/authorization/store.ts:35` | `activeContext` | C: Active context / admission / extraction; guarded CommitStart and after-COMMIT hook order preserved. |
| `server/authorization/store.ts:49` (base) | `read` | C: Active context / admission / extraction; guarded CommitStart and after-COMMIT hook order preserved. |
| `server/authorization/store.ts:54` | `missing` | S: Formatting/comments only; source step unchanged. |
| `server/authorization/store.ts:78` (base) | `load` | C: Active context / admission / extraction; guarded CommitStart and after-COMMIT hook order preserved. |
| `server/authorization/store.ts:81` | `refresh` | C: Active context / admission / extraction; guarded CommitStart and after-COMMIT hook order preserved. |
| `server/authorization/store.ts:92` | `current` | C: Active context / admission / extraction; guarded CommitStart and after-COMMIT hook order preserved. |
| `server/authorization/store.ts:99` | `currentForAdmission` | C: Active context / admission / extraction; guarded CommitStart and after-COMMIT hook order preserved. |
| `server/authorization/store.ts:108` | `transactionClient` | C: Active context / admission / extraction; guarded CommitStart and after-COMMIT hook order preserved. |
| `server/authorization/store.ts:110` | `transactionDb` | C: Active context / admission / extraction; guarded CommitStart and after-COMMIT hook order preserved. |
| `server/authorization/store.ts:112` | `noteContentCommit` | C: Active context / admission / extraction; guarded CommitStart and after-COMMIT hook order preserved. |
| `server/authorization/store.ts:114` | `noteSpaceChange` | C: Active context / admission / extraction; guarded CommitStart and after-COMMIT hook order preserved. |
| `server/authorization/store.ts:122` | `transaction` | C: Active context / admission / extraction; guarded CommitStart and after-COMMIT hook order preserved. |
| `server/authorization/store.ts:174` | `withoutTransactionClient` | C: Active context / admission / extraction; guarded CommitStart and after-COMMIT hook order preserved. |
| `server/authorization/store.ts:177` | `afterCommit` | C: Active context / admission / extraction; guarded CommitStart and after-COMMIT hook order preserved. |
| `server/authorization/store.ts:180` | `bind` | C: Active context / admission / extraction; guarded CommitStart and after-COMMIT hook order preserved. |
| `server/authorization/store.ts:187` | `setMetadata` | C: Active context / admission / extraction; guarded CommitStart and after-COMMIT hook order preserved. |
| `server/authorization/store.ts:200` | `retireBinding` | C: Active context / admission / extraction; guarded CommitStart and after-COMMIT hook order preserved. |
| `server/authorization/store.ts:238` | `apply` | C: Active context / admission / extraction; guarded CommitStart and after-COMMIT hook order preserved. |
| `server/authorization/store.ts:270` | `saveNode` | C: Active context / admission / extraction; guarded CommitStart and after-COMMIT hook order preserved. |
| `server/authorization/syncUsers.ts:27` | `bindEntraAccount` | S: Formatting/comments only; source step unchanged. |
| `server/authorization/syncUsers.ts:41` | `provisionUser` | S: Formatting/comments only; source step unchanged. |
| `server/authorization/syncUsers.ts:52` | `convertUser` | S: Formatting/comments only; source step unchanged. |
| `server/authorization/syncUsers.ts:74` | `joinUser` | S: Formatting/comments only; source step unchanged. |
| `server/authorization/syncUsers.ts:89` | `ensureUser` | S: Formatting/comments only; source step unchanged. |
| `server/authorization/syncUsers.ts:111` | `updateProfile` | S: Formatting/comments only; source step unchanged. |
| `server/authorization/syncUsers.ts:124` | `isSyncedUser` | S: Formatting/comments only; source step unchanged. |
| `server/collab.ts:217` | `persistDoc` | S: Formatting/comments only; source step unchanged. |
| `server/collab.ts:420` | `buildColumnMap` | S: Formatting/comments only; source step unchanged. |
| `server/collab.ts:780` | `seedTableYDoc` | S: Formatting/comments only; source step unchanged. |
| `server/collab.ts:1049` | `applyTableReplace` | S: Formatting/comments only; source step unchanged. |
| `server/collab.ts:1086` | `replaceTableInRoom` | C: Private staged replacement replaces live mutation/flush; CommitStart → RoomPublish. |
| `server/collab.ts:1101` | `getLiveTable` | S: Formatting/comments only; source step unchanged. |
| `server/collab.ts:1143` | `editTableDoc` | C: All callers now use existing staged writer; assistant already did. |
| `server/collab.ts:1162` | `isBoardEntry` | S: Formatting/comments only; source step unchanged. |
| `server/collab.ts:1271` | `elementContent` | S: Formatting/comments only; source step unchanged. |
| `server/collab.ts:1383` | `boardSceneFromYDoc` | S: Formatting/comments only; source step unchanged. |
| `server/collab.ts:1479` | `isLiveBoard` | S: Formatting/comments only; source step unchanged. |
| `server/collab.ts:1500` | `boardSnapshotForSvg` | S: Formatting/comments only; source step unchanged. |
| `server/collab.ts:1539` | `editBoardScene` | C: Staging predicate expands; assistant inRunWrites branch retained. |
| `server/collab.ts:1678` | `editDocBodyWith` | S: Formatting/comments only; source step unchanged. |
| `server/collab.ts:1828` | `movePage` | S: Formatting/comments only; source step unchanged. |
| `server/collab.ts:1836` | `attachToServer` | N: Upgrade callback extracted to collabUpgrade.ts; socket policy outside runtime projection, binding gap. |
| `server/collab.ts:1883` (base) | `replyWithOwnStateVector` | N: Moved to collabUpgrade.ts:69; binding gap. |
| `server/collab.ts:1912` (base) | `makeSilentViewer` | N: Removed helper; policy now in installCollabDispatch, collabUpgrade.ts:117; binding gap. |
| `server/collab.ts:1935` (base) | `makeReadOnly` | N: Removed helper; read-only admission now in installCollabDispatch; binding gap. |
| `server/collab.ts:1947` (base) | `rejectUpgrade` | N: Moved to collabUpgrade.ts:172; binding gap. |
| `server/content/boardPersist.ts:18` | `writeBoardSceneCommitted` | S: Formatting/comments only; source step unchanged. |
| `server/content/debouncedWriter.ts:13` | `createDebouncedWriter` | S: Formatting/comments only; source step unchanged. |
| `server/content/derivedWrites.ts:23` | `updateTableDoc` | S: Formatting/comments only; source step unchanged. |
| `server/content/derivedWrites.ts:78` | `restoreFormWhole` | S: Formatting/comments only; source step unchanged. |
| `server/content/derivedWrites.ts:89` | `restoreBaseWhole` | S: Formatting/comments only; source step unchanged. |
| `server/content/docBodySave.ts:18` | `editDocBody` | S: Formatting/comments only; source step unchanged. |
| `server/content/newTextPages.ts:26` | `indexNewTextPages` | S: Formatting/comments only; source step unchanged. |
| `server/content/pageContent.ts:90` | `readPageContentRow` | S: Formatting/comments only; source step unchanged. |
| `server/content/pageContent.ts:152` | `writePageContent` | S: Formatting/comments only; source step unchanged. |
| `server/content/pageContent.ts:238` | `markPageDeleted` | S: Formatting/comments only; source step unchanged. |
| `server/content/pageContent.ts:255` | `insertVersion` | N: Author/artifact columns stay inside current content transaction. |
| `server/content/pageContent.ts:283` | `restoreContentRow` | N: Artifact columns/presentation; existing guarded transaction. |
| `server/content/pageOrderIcon.ts:20` | `readableKeys` | N: Frontmatter rename/artifact admission; existing write transaction. |
| `server/content/pageOrderIcon.ts:29` | `setDocIconCover` | S: Formatting/comments only; source step unchanged. |
| `server/content/pageOrderIcon.ts:43` | `setDocOrder` | S: Formatting/comments only; source step unchanged. |
| `server/content/pageOrderIcon.ts:61` | `setBoardOrder` | S: Formatting/comments only; source step unchanged. |
| `server/content/pageOrderIcon.ts:79` | `setBoardIcon` | S: Formatting/comments only; source step unchanged. |
| `server/content/pageOrderIcon.ts:91` | `setSchemaFields` | N: Frontmatter rename/artifact admission; existing write transaction. |
| `server/content/pageOrderIcon.ts:139` | `setIndexOnlyField` | S: Formatting/comments only; source step unchanged. |
| `server/content/pageOrderIcon.ts:149` | `setBinaryPageOrder` | N: Frontmatter rename/artifact admission; existing write transaction. |
| `server/content/pageOrderIcon.ts:154` | `setBinaryPageIcon` | N: Frontmatter rename/artifact admission; existing write transaction. |
| `server/content/roomMerge.ts:13` | `mergeRoomIntoRow` | N: Frontmatter helper rename only. |
| `server/content/roomSaveOwner.ts:62` | `createRoomSave` | S: Formatting/comments only; source step unchanged. |
| `server/content/roomSaveOwner.ts:183` | `structuredPersistOk` | S: Formatting/comments only; source step unchanged. |
| `server/content/roomSaveOwner.ts:223` | `closeRoom` | S: Formatting/comments only; source step unchanged. |
| `server/content/roomSaveOwner.ts:294` | `flushExplicit` | C: RunWrites refusal unchanged; SQL owner consumes only after COMMIT. |
| `server/content/roomWriteMode.ts:9` | `shouldStageRoomWrite` | C: Extracted assistant staging condition, expanded for SQL/credential callers. |
| `server/content/tablePersist.ts:61` | `tableWriteRefusal` | S: Formatting/comments only; source step unchanged. |
| `server/content/tablePersist.ts:94` | `persistTableDoc` | S: Formatting/comments only; source step unchanged. |
| `server/content/tablePersist.ts:189` | `readTableWithPending` | S: Formatting/comments only; source step unchanged. |
| `server/content/tablePersist.ts:226` | `writeTableInTransaction` | C: CommitStart, CommitComplete, RoomPublish; replacement callback uses the same staged path. |
| `server/db/afterWriteCommit.ts:4` | `afterWriteCommit` | C: Callback registration selects outer owner; RoomPublish remains after CommitComplete. |
| `server/db/personalTransaction.ts:8` | `personalTransactionClient` | S: Formatting/comments only; source step unchanged. |
| `server/db/pool.ts:18` | `activeTransactionClient` | C: Adds live SQL context; direct queries join its guarded transaction. |
| `server/db/pool.ts:44` | `closeHandedOutClients` | S: Formatting/comments only; source step unchanged. |
| `server/db/pool.ts:50` | `connectionOptions` | S: Formatting/comments only; source step unchanged. |
| `server/db/pool.ts:56` | `getPool` | S: Formatting/comments only; source step unchanged. |
| `server/db/pool.ts:97` | `newListenClient` | S: Formatting/comments only; source step unchanged. |
| `server/db/pool.ts:109` | `readOnlyStatement` | C: READ ONLY classification also handles read credentials; cannot commit application writes. |
| `server/db/pool.ts:116` | `commitSqlWrite` | C: COMMIT uses synchronous abort check/start in commitRunWrite; rejects non-COMMIT result. |
| `server/db/pool.ts:127` | `toolQuery` | C: Outer tracking retained through rollback; inner guarded COMMIT and after-COMMIT callbacks. |
| `server/db/pool.ts:156` | `query` | C: Existing RunWrites outer tracking retained; active SQL client joins guarded owner. |
| `server/db/pool.ts:175` | `withSavepoint` | S: Formatting/comments only; source step unchanged. |
| `server/db/pool.ts:194` | `queryOne` | S: Formatting/comments only; source step unchanged. |
| `server/db/pool.ts:212` | `withTransaction` | C: Delegates to runTransaction with readOnly=false. |
| `server/db/pool.ts:216` | `withReadTransaction` | C: READ ONLY branch; no durable application-row writes. |
| `server/db/pool.ts:220` | `runTransaction` | C: Bounds/admission, work, guarded COMMIT, callbacks; extra awaits precede CommitStart. |
| `server/db/pool.ts:245` | `redact` | S: Formatting/comments only; source step unchanged. |
| `server/db/runWrites.ts:70` | `toolStatementBounds` | S: Formatting/comments only; source step unchanged. |
| `server/db/runWrites.ts:82` | `commitRunWrite` | S: Formatting/comments only; source step unchanged. |
| `server/db/transactionContext.ts:8` | `sqlTransactionClient` | C: Only exposes client during active work; no released-client fallback. |
| `server/db/transactionContext.ts:14` | `inSqlTransaction` | C: Work then awaited commit then callbacks; abort may occur before CommitStart and cause rollback. |
| `server/db/transactionContext.ts:28` | `afterSqlCommit` | C: Registers only while active; callback follows confirmed COMMIT. |
| `server/db/transactionContext.ts:35` | `outsideSqlTransaction` | C: Deferred-job boundary; used with outsideRunWrites. |
| `server/indexV2/indexRun.ts:41` | `timeout` | S: Formatting/comments only; source step unchanged. |
| `server/indexV2/indexRun.ts:245` | `withIndexRun` | S: Formatting/comments only; source step unchanged. |
| `server/indexV2/indexRun.ts:263` | `stopIndexRuns` | S: Formatting/comments only; source step unchanged. |
| `server/mcp/assetTransfer.ts:40` | `refusal` | N: Transfer tool identifiers/help renamed; excluded from assistant tools. |
| `server/mcp/assetTransfer.ts:51` | `registerAssetTransfer` | N: Transfer tool identifiers/help renamed; excluded from assistant tools. |
| `server/mcpRoutes.ts:47` | `tokenCaller` | N: Ordinary credential precondition/builder rename; run-grant resolver remains first. |
| `server/mcpRoutes.ts:59` | `resolveMcpCaller` | N: Ordinary credential precondition/builder rename; run-grant resolver remains first. |
| `server/mcpRoutes.ts:96` | `registerMcpRoutes` | S: Formatting/comments only; source step unchanged. |
| `server/storage.ts:129` | `isUnderTemplates` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:140` (base) | `readFolioKeys` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:142` | `readSotaiKeys` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:152` (base) | `currentFolioKeys` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:154` | `currentSotaiKeys` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:215` | `withTablePageFields` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:423` | `spaceExists` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:440` | `rowToSpaceInfo` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:631` | `relPathStem` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:797` | `createPage` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:949` | `insertSpaceRow` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:998` | `noteSpaceNameChange` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:1020` | `createSpace` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:1036` | `createPersonalSpace` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:1048` | `personalSpaceOwners` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:1048` (base) | `withDocFileLock` | N: Deleted unused in-memory queue; no destination; content row lock remains. |
| `server/storage.ts:1054` | `spaceKinds` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:1060` | `isPersonalSpace` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:1079` | `writeDocBody` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:1109` | `rewriteTableFormFrontmatter` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:1134` | `writeDocBodyIfChanged` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:1206` | `composeTableFile` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:1220` | `writeTableDoc` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:1288` | `writeFormDoc` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:1325` | `healFormTablePath` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:1415` | `rewritePageText` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `server/storage.ts:1464` | `copyPage` | C: Copy read/insert extracted to copiedContent.ts; same caller transaction, binding gap. |
| `server/storage.ts:1598` | `renamePageSlug` | N: Data schema/kind or product helper rename; no new assistant lifecycle step. |
| `shared/assistantRuntime.ts:1` | Module declarations / document / fixture callbacks | No executable change beyond comments/spacing; runtime union and policy schema unchanged. |

## Binding gaps and order analysis

| Destination outside coverage | Covered origin | Effect and property boundary |
| --- | --- | --- |
| `server/content/collabUpgrade.ts:69`, `:117`, `:172`, `:177` | `server/collab.ts` socket helpers and attachToServer callback | Upgrade, resync and viewer dispatch moved. Dispatch is further changed for control frames and socket principal admission. No assistant ToolStart/COMMIT action moves here. Add destination coverage if the existing collab binding is to follow its implementation. Socket authorization itself is outside these five models. |
| `server/content/copiedContent.ts:16`, `:28` | `server/storage.ts` copyPage SELECT/INSERT | Copy row lock and INSERT move into helpers; artifact flag check/columns are added. Both still use the caller's active transaction. `NoWriteStartsAfterAbort` and `NoWriteCommitsAfterTerminal` depend on the outer guarded COMMIT, not helper names. Add coverage for this extracted writer. |
| `shared/tableColumns.ts` | `server/collab.ts` COLUMN_SCALAR_FIELDS | Shared field declaration moved. No runtime order; record it so coverage does not silently lose the formerly covered declaration. |

`authorization/stateLoad.ts`, `db/transactionContext.ts`, `db/afterWriteCommit.ts`
and `content/roomWriteMode.ts` are new relative to sync, but **already in the
current coverage block**. They are not outside-coverage gaps.
`storage.withDocFileLock` has no remaining definition or call found by repository
search: deletion is not an extraction.

New direct dependencies `auth/writeAdmission.ts` and `auth/writeCredential.ts`
are also outside coverage. They are additions, not moved implementations.
The audit followed their source: admission may await/reject before COMMIT;
credential context does not replace RunWrites. For a durable binding of the
new admission premises, include these dependencies when the parent updates
coverage. Expected-principal, OAuth registration and delegated-token policy are
ordinary-credential concerns, not newly modeled grant revocation properties.

### Transaction order

`pool.ts:116` commitSqlWrite calls commitRunWrite synchronously around
client.query('COMMIT'). `pool.ts:127` toolQuery retains outer tracking while
SQL work, commit, callbacks and rollback finish. `pool.ts:220` runTransaction
uses the same guard. `transactionContext.ts:14` inSqlTransaction marks its
context inactive before awaiting commit and runs callbacks only after it.
The extra credential-admission await is in the existing working phase.
Stop there causes the unchanged COMMIT guard to refuse: ToolWrites.Rollback.
A COMMIT sent first may still complete after Stop: CommitComplete already
permits that. The execution/removal drains still wait before terminal.
No extra action is required for these schedules.

READ ONLY transactions pass readOnly=true to tracking. They cannot change
durable application rows. NOTIFY remains outside this projection as before.
An active SQL transaction does not erase the inherited RunWrites scope.
Deferred jobs leave both contexts through withoutTransactionClient; this
extends the existing independent-job boundary, not tool-write permission.

### Room order

`collab.ts:1086` replacement and `:1143` table edits now always use the staged
writer. `tablePersist.ts:226` accepts a callback but applies it only to a
private merged document. `pageContent.ts:211` registers publication on an
outer authorization commit or publishes after its own transaction returns.
`roomSaveOwner.ts:294` still refuses a RunWrites explicit flush before its
new SQL-owner branch. `roomWriteMode.ts:9` keeps inRunWrites as a sufficient
staging condition. These paths retain RoomSaveScoped and RoomPublishAfterCommit;
there is no newly reachable RoomRetryStart for uncommitted assistant edits.
Nested unsupported transaction entry rejects; it does not escape to autocommit.

### Runtime and grants

Admission snapshot/drain, revision registration, frozen provider selection,
progress closure, terminal storage and shutdown are executable-source unchanged.
Grant call budget is still 64. Close marks retained OpenRun revoked before
registry deletion; callTool still checks revocation/abort before increment and
invocation, without yielding. Disable cleanup still enters endAllSessions and
revokeUserRuns synchronously before its first await, including conversion of a
disabled user. The prior Lookup/ReadStatus/ReadUser/ToolCall, Revoke,
AdapterReturns/ManagerAbort and Terminal mapping therefore still applies.
Event tokens add no accepted run-grant path: verifiedClaimsSchema still requires
sub/run/scp; signature sharing alone cannot provide those claims.

## Result

All 63 covered file changes are inventoried above. No reviewed delta requires
a new modeled order, and no product counterexample to a configured runtime
property was identified by this source audit. This is not a passing execution
claim. The existing abstraction limits remain: pairwise provider exclusion,
separate runtime/write/grant projections, storage completion and nonthrowing
subscriber assumptions, no native timing or cross-process proof.

Binding maintenance remains: follow the extracted copy writer and socket
implementation, and consider the new credential-admission dependencies listed
above. Do not call this head synchronized from this review alone. The parent
must resolve coverage and obtain the complete positive/mutant gate receipts
under the skill's procedure before advancing sync. All properties, mutants,
bounds and the c19eac7b sync marker remain untouched.
