# Other audit, part 3

Range: `6b410ecfbd85e1f9cacecb729775f2c77f6330a6` to `9c964432528c6d4c8f29e6c135337d405d5c7f1b`.

Classes: `none` = no modeled effect; `covers` = existing model covers the step.

| File | Diff | Change | Class | Reason |
| --- | --- | --- | --- | --- |
| `server/searchRoutes.ts` | added | Content and service shell: `registerSearchRoutes` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/sentry.ts` | changed-ast | Content and service shell: `sentryConfig`, `FASTIFY_HANDLER_ERROR` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/serverText.ts` | changed-ast | Content and service shell: `resolveTextLanguage` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/shareLinkListRoutes.ts` | added | Content and service shell: `registerShareLinkListRoutes` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/shareRoutes.ts` | added | Content and service shell: `registerPageShareRoutes`, `registerPublicShareRoutes` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/shares.ts` | changed-ast | Content and service shell: `listRevocableShares`, `createShareLink` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/shutdown.ts` | changed-ast | Shutdown telemetry: `BackgroundWork`, `shutdown` | covers | Crash: flushTelemetry precedes the existing bounded shutdown; no new permit or durable finalizing state. |
| `server/sotaiDataMigration.ts` | added | Content and service shell: `STEP`, `BATCH` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/spaceAppearance.ts` | changed-ast | Content and service shell: `readSotaiText`, `readSiteSettings` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/spaceRoutes.ts` | added | Content and service shell: `buildAgentRulesInfo`, `registerSpaceRoutes` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/storage.ts` | changed-ast | Content and service shell: `PageIndexEntry`, `readSotaiKeys` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/tables/core.ts` | changed-ast | Content and service shell: `loadDoc`, `checkCellLengths` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/tables/formulas.ts` | added | Content and service shell: `MAX_SHEETS_PER_READ`, `FormulaReader` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/tables/routes.ts` | changed-ast | Content and service shell: `requestReader`, `registerTableRoutes` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/tables/rows.ts` | changed-ast | Content and service shell: `RowQueryParams`, `RowQueryResult` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/tables/service.ts` | changed-ast | Content and service shell | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/tables/transfer.ts` | changed-ast | Content and service shell: `ExportResult`, `exportTable` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/tagsRoutes.ts` | changed-ast | Content and service shell: `registerTagRoutes` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/taskReminders/config.ts` | added | Content and service shell: `DEFAULT_TIME_ZONE`, `DEFAULT_DONE_STATES` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/taskReminders/delivery.ts` | added | Content and service shell: `REQUEST_TIMEOUT_MS`, `TaskDueEvent` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/taskReminders/eligibility.ts` | added | Content and service shell: `TaskPage`, `PersonKeyCache` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/taskReminders/rules.ts` | added | Content and service shell: `REMINDER_HOUR`, `RETRY_CAP_MINUTES` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/taskReminders/scanner.ts` | added | Content and service shell: `SCAN_LOCK_NAMESPACE`, `scanDueTasks` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/taskReminders/schedule.ts` | added | Content and service shell: `SCAN_INTERVAL_MS`, `WORKER_INTERVAL_MS` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/taskReminders/worker.ts` | added | Content and service shell: `BATCH_LIMIT`, `CLAIM_SQL` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/tasks/assignments.ts` | changed-ast | Content and service shell: `personKeysOf`, `activeReaders` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/tasks/myTasks.pure.ts` | added | Content and service shell: `TaskFacts`, `MyTasksQuery` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/telemetry.ts` | added | Content and service shell: `Env`, `DEFAULT_TRACES_SAMPLE_RATE` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/trash/restoreRows.ts` | changed-ast | Content and service shell: `restoreRows` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/trash/restoreText.ts` | changed-ast | Content and service shell: `PAGE_EXTS` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/trash/service.ts` | changed-ast | Content and service shell: `TRASH_KINDS`, `LEAF_TRASH_KINDS` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
| `server/treeSignal.ts` | changed-ast | Content and service shell: `TREE_SIGNAL_CHANNEL` | none | Non-transfer content, presentation or service work; no transfer session/reservation/permit mutation. See subsystem analysis. |
