# Assistant audit, part 1

Range: `6b410ecfbd85e1f9cacecb729775f2c77f6330a6` to `9c964432528c6d4c8f29e6c135337d405d5c7f1b`.

Classes: `none` = no modeled effect; `covers` = existing model covers the step.

| File | Diff | Change | Class | Reason |
| --- | --- | --- | --- | --- |
| `server/assistant/admission.ts` | changed-ast | Assistant runtime: `admitRuntime`, `newConversationRuntime` | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/agentConfig.ts` | added | Assistant runtime: `AGENT_RUN_LIMITS`, `agentServiceUrl` | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/agentContext.ts` | changed-ast | Assistant runtime: `capAgentContext` | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/agentEvents.ts` | added | Assistant runtime: `MAX_EVENT_BYTES`, `protocol` | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/agentRuntime.ts` | added | Assistant runtime: `SERVICE_ERROR_REASON`, `statusFailure` | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/context.ts` | changed-ast | Assistant runtime: `loadSotaiContext`, `AssistantContext` | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/grantedRuns.ts` | added | Assistant runtime: `GrantedRun`, `OpenRun` | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/nativeCheck.mjs` | changed-ast | Assistant runtime: `sdkRun` | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/openuiPrompt.ts` | added | Assistant runtime: `interactiveAnswersEnabled`, `signatures` | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/prompts/sotai-context.md` | added | Assistant runtime | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/prompts/system.md` | non-ts | Assistant runtime | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/publicRoutes.ts` | changed-ast | Assistant runtime: `registerPublicAssistantRoutes` | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/routes.ts` | changed-ast | Assistant runtime: `resolveConversationForMessage` | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/runStore.ts` | changed-ast | Assistant runtime: `dbRecordRunUsage` | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/runtime.ts` | changed-ast | Assistant runtime: `RuntimeSelection`, `executeAssistantRuntime` | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/runtimeRoutes.ts` | changed-ast | Assistant runtime: `registerAssistantRuntimeRoutes` | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/settingsRoutes.ts` | changed-ast | Assistant runtime: `buildSettingsResponse`, `registerAssistantSettingsRoutes` | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/skills/folio-mcp/SKILL.md` | removed | Assistant runtime | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/skills/sotai-bases/SKILL.md` | added | Assistant runtime | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/skills/sotai-boards/SKILL.md` | added | Assistant runtime | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/skills/sotai-content/SKILL.md` | added | Assistant runtime | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/skills/sotai-forms/SKILL.md` | added | Assistant runtime | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/skills/sotai-mcp/SKILL.md` | added | Assistant runtime | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/skills/sotai-tables/SKILL.md` | added | Assistant runtime | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/store.ts` | changed-ast | Assistant runtime: `AssistantConversationRow`, `RawConversationRow` | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/tools.ts` | changed-ast | Assistant runtime: `MCP_ONLY_TOOL_NAMES`, `NOT_ON_PUBLIC_SITE_TOOL_NAMES` | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
| `server/assistant/workspace.ts` | changed-ast | Assistant runtime: `workspaceMarkdown`, `prepareAssistantWorkspace` | none | Assistant adapters, prompts and read/write tools; transfer tools remain excluded from the handle and run grants. |
