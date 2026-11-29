# Schema audit, part 1

Range: `6b410ecfbd85e1f9cacecb729775f2c77f6330a6` to `9c964432528c6d4c8f29e6c135337d405d5c7f1b`.

Classes: `none` = no modeled effect; `covers` = existing model covers the step.

| File | Diff | Change | Class | Reason |
| --- | --- | --- | --- | --- |
| `db/migrate.ts` | changed-ast | Schema and package surface: `runMigrations` | none | Independent tables, indexes, constraints, dependencies or docs; transfer order and bound literals stay unchanged. |
| `db/migrations/066_entra_sync_runs.sql` | added | Schema and package surface | none | Independent tables, indexes, constraints, dependencies or docs; transfer order and bound literals stay unchanged. |
| `db/migrations/067_entra_sync_last_ok.sql` | added | Schema and package surface | none | Independent tables, indexes, constraints, dependencies or docs; transfer order and bound literals stay unchanged. |
| `db/migrations/068_entra_sync_generation.sql` | added | Schema and package surface | none | Independent tables, indexes, constraints, dependencies or docs; transfer order and bound literals stay unchanged. |
| `db/migrations/069_assistant_agent_runtime.sql` | added | Schema and package surface | none | Independent tables, indexes, constraints, dependencies or docs; transfer order and bound literals stay unchanged. |
| `db/migrations/070_task_reminders.sql` | added | Schema and package surface | none | Independent tables, indexes, constraints, dependencies or docs; transfer order and bound literals stay unchanged. |
| `db/migrations/071_more_languages.sql` | added | Schema and package surface | none | Independent tables, indexes, constraints, dependencies or docs; transfer order and bound literals stay unchanged. |
| `db/migrations/072_instance_language.sql` | added | Schema and package surface | none | Independent tables, indexes, constraints, dependencies or docs; transfer order and bound literals stay unchanged. |
| `db/migrations/073_admin_activity_indexes.sql` | added | Schema and package surface | none | Independent tables, indexes, constraints, dependencies or docs; transfer order and bound literals stay unchanged. |
| `db/migrations/074_account_email_proofs.sql` | added | Schema and package surface | none | Independent tables, indexes, constraints, dependencies or docs; transfer order and bound literals stay unchanged. |
| `db/migrations/077_sotai_notify_names.sql` | added | Schema and package surface | none | Independent tables, indexes, constraints, dependencies or docs; transfer order and bound literals stay unchanged. |
| `db/migrations/078_html_artifacts.sql` | added | Schema and package surface | none | Independent tables, indexes, constraints, dependencies or docs; transfer order and bound literals stay unchanged. |
| `db/migrations/079_page_version_ownership.sql` | added | Schema and package surface | none | Independent tables, indexes, constraints, dependencies or docs; transfer order and bound literals stay unchanged. |
| `db/migrations/080_remove_ukrainian.sql` | added | Schema and package surface | none | Independent tables, indexes, constraints, dependencies or docs; transfer order and bound literals stay unchanged. |
| `db/migrations/081_entra_delegated_upload.sql` | added | Delegated credential kind | covers | Init: admits the third real credential kind. The model abstracts credential validity, not its string enum; capacity and locks unchanged. |
| `docs/design/content-ingest-mcp-transfer.md` | non-ts | Product/tool rename | none | Brand and tool-name edits; no invariant, limit, deadline or lock contract change. |
| `e2e/content-ingest-mcp/CONTRACT.md` | non-ts | Product rename | none | Brand text only; normative transfer obligations remain unchanged. |
| `package-lock.json` | non-ts | Locked dependency graph | none | Reviewed package/version delta; added telemetry and UI/tool packages. Third-party internals are outside this bounded source model. |
| `package.json` | non-ts | Scripts and dependencies | none | Transfer runtime versions pg, Better Auth, MCP SDK and Zod remain pinned by the same lock entries; telemetry/UI/test additions do not alter the protocol. |
