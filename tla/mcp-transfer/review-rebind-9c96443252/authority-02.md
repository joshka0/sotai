# Authority audit, part 2

Range: `6b410ecfbd85e1f9cacecb729775f2c77f6330a6` to `9c964432528c6d4c8f29e6c135337d405d5c7f1b`.

Classes: `none` = no modeled effect; `covers` = existing model covers the step.

| File | Diff | Change | Class | Reason |
| --- | --- | --- | --- | --- |
| `server/entraSync/apply.ts` | added | Authority and admission: `Applied`, `changed` | covers | CurrentAuthority / RemovalFence; current facts and write credentials stay inside serialized admission. See authority analysis in the report. |
| `server/entraSync/directory.ts` | added | Entra sync shell: `USER_FIELDS`, `OBJECT_ID` | none | Graph/planning/status/scheduling uses no MCP state; runStore lock 590165 is disjoint from 590162/590163. Writers are analyzed separately. |
| `server/entraSync/graphClient.ts` | added | Entra sync shell: `MAX_TRIES`, `REQUEST_TIMEOUT_MS` | none | Graph/planning/status/scheduling uses no MCP state; runStore lock 590165 is disjoint from 590162/590163. Writers are analyzed separately. |
| `server/entraSync/known.ts` | added | Entra sync shell: `loadKnown`, `read` | none | Graph/planning/status/scheduling uses no MCP state; runStore lock 590165 is disjoint from 590162/590163. Writers are analyzed separately. |
| `server/entraSync/plan.ts` | added | Entra sync shell: `Kind`, `Item` | none | Graph/planning/status/scheduling uses no MCP state; runStore lock 590165 is disjoint from 590162/590163. Writers are analyzed separately. |
| `server/entraSync/routes.ts` | added | Entra sync shell: `requireEntraAdmin`, `registerEntraSyncRoutes` | none | Graph/planning/status/scheduling uses no MCP state; runStore lock 590165 is disjoint from 590162/590163. Writers are analyzed separately. |
| `server/entraSync/run.ts` | added | Authority and admission: `RunOptions`, `RunResult` | covers | CurrentAuthority / RemovalFence; current facts and write credentials stay inside serialized admission. See authority analysis in the report. |
| `server/entraSync/runStore.ts` | added | Entra sync shell: `KEEP_RUNS`, `SYNC_LOCK_NAMESPACE` | none | Graph/planning/status/scheduling uses no MCP state; runStore lock 590165 is disjoint from 590162/590163. Writers are analyzed separately. |
| `server/entraSync/schedule.ts` | added | Entra sync shell: `startEntraSync` | none | Graph/planning/status/scheduling uses no MCP state; runStore lock 590165 is disjoint from 590162/590163. Writers are analyzed separately. |
| `server/entraSync/signinGroups.ts` | added | Authority and admission: `SIGNIN_GROUPS_BUDGET_MS`, `FirstSignIn` | covers | CurrentAuthority / RemovalFence; current facts and write credentials stay inside serialized admission. See authority analysis in the report. |
