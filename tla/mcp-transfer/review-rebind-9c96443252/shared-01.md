# Shared audit, part 1

Range: `6b410ecfbd85e1f9cacecb729775f2c77f6330a6` to `9c964432528c6d4c8f29e6c135337d405d5c7f1b`.

Classes: `none` = no modeled effect; `covers` = existing model covers the step.

| File | Diff | Change | Class | Reason |
| --- | --- | --- | --- | --- |
| `shared/adminActivity.ts` | added | Shared contract and parser: `AdminActivityItem`, `AdminActivityResponse` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/archDiagram.pure.ts` | added | Shared contract and parser: `ARCH_LIMITS`, `ARCH_SIDES` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/assistant.ts` | added | Shared contract and parser: `AssistantRunMode`, `saveAssistantKeyBodySchema` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/assistantAnalytics.ts` | added | Shared contract and parser: `ASSISTANT_SURVEY_EVERY`, `AssistantFeedbackRating` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/assistantAnswerSegments.ts` | added | Shared contract and parser: `OPENUI_FENCE_LANG`, `AnswerSegment` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/assistantOpenui.ts` | added | Shared contract and parser: `OPENUI_LANG_CORE_VERSION`, `OPENUI_LIMITS` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/assistantRuntime.ts` | changed-ast | Shared contract and parser: `ASSISTANT_RUNTIMES`, `assistantRuntimePolicyBodySchema` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/authState.ts` | added | Shared contract and parser: `AuthState`, `AuthSignInOptions` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/azureIcons.ts` | added | SVG data table: `AZURE_ICONS` | none | Single exported object of string literals, no imports, calls or executable work; diagram display data only. |
| `shared/bases/boardTarget.ts` | added | Shared contract and parser: `noteKeyOf`, `singleFolderOf` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/bases/engine.ts` | changed-ast | Shared contract and parser: `runBase`, `-noteKeyOf` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/bases/fromSearch.ts` | changed-ast | Shared contract and parser: `KIND_STATEMENTS` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/bases/types.ts` | changed-ast | Shared contract and parser: `BaseQueryResponse` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/collabControl.pure.ts` | added | Shared contract and parser: `COLLAB_CONTROL`, `COLLAB_READ_ONLY` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/contracts.ts` | changed-ast | Contract split: `TrashKind`, `-SERVER_PORT` | none | 241 named declarations have identical ASTs in current modules; 12 changes concern artifacts, guests, languages and formulas, not transfer bounds. |
| `shared/diagramIcons.ts` | added | Shared contract and parser: `DRAWINGS`, `SVG_OPEN` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/entraSync.ts` | added | Shared contract and parser: `syncKinds`, `SyncKind` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/expectedPrincipal.ts` | added | Shared contract and parser: `EXPECTED_PRINCIPAL_HEADER`, `EXPECTED_PRINCIPAL_QUERY` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/forms/codec.ts` | changed-ast | Shared contract and parser: `parseFormFile`, `serializeFormFile` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/forms/fields.ts` | changed-ast | Shared contract and parser: `deriveFieldsFromColumns`, `normalizeLink` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/highlight.ts` | changed-ast | Shared contract and parser: `highlightClass`, `HighlightGroup` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/htmlArtifacts.ts` | added | Shared contract and parser: `HTML_ARTIFACT_MAX_BYTES`, `htmlArtifactSettingsSchema` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/integrationHealth.ts` | added | Shared contract and parser: `IntegrationCheckState`, `IntegrationCheck` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/legacyMarkers.pure.ts` | added | Shared contract and parser: `FRONTMATTER_KEY`, `COMMENT` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/localIcons.ts` | added | Shared contract and parser: `LOCAL_ICONS` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/managedShareLink.ts` | added | Shared contract and parser: `ManagedShareLink`, `ManagedShareLinksResponse` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/obsidianVault.ts` | added | Shared contract and parser: `SpaceFileInfo`, `SpaceFilesResponse` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/ofm/remark.ts` | changed-ast | Shared contract and parser: `readingWikilink`, `readingNodeFor` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/pageIndex.ts` | added | Shared contract and parser: `LinkSyntax`, `LinkKind` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/pageModel.ts` | added | Shared contract and parser: `pageKindSchema`, `PageKind` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/pageTimer.ts` | added | Shared contract and parser: `PAGE_TIMER_MAX_MS`, `PAGE_TIMER_MIN_MS` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/pageWrites.ts` | added | Shared contract and parser: `createPageBodySchema`, `CreatePageBody` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/ports.ts` | added | Shared contract and parser: `SERVER_PORT` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/propertyTypes.ts` | changed-ast | Shared contract and parser: `SpacePropertyTypesResponse` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/publicSites.ts` | added | Shared contract and parser: `PUBLIC_SITE_PATH_PREFIX`, `publicSubdomainSchema` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/sharing.pure.ts` | added | Shared contract and parser: `validSharePath` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/sharing.ts` | added | Shared contract and parser: `exactString`, `sharePersonSchema` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/spaceAccess.ts` | added | Shared contract and parser: `spaceVisibilitySchema`, `SpaceVisibility` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/spaceAppearance.ts` | added | Shared contract and parser: `APPEARANCE_DIR`, `SITE_ASSET_NAME_RE` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/status.ts` | changed-ast | Shared contract and parser: `statusClassNames`, `remarkStatusInText` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/tableColumns.ts` | added | Shared contract and parser: `tableColumnTypeSchema`, `tableColorSchema` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/tables/codec.ts` | changed-ast | Shared contract and parser: `BEGIN_MARKER`, `END_MARKER` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/tables/formula.ts` | added | Shared contract and parser: `READ_ERRORS`, `SheetSource` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/tables/formulaOrder.ts` | added | Shared contract and parser: `FORMULA_ERRORS`, `FormulaError` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/tables/index.ts` | changed-ast | Shared contract and parser | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/tables/query.ts` | changed-ast | Shared contract and parser: `compareForOrder`, `evaluateRule` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/tables/values.ts` | changed-ast | Shared contract and parser: `SAFE_LINK_RE`, `isSafeLinkUrl` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/tokensSharesExport.ts` | added | Shared contract and parser: `apiTokenScopeSchema`, `ApiTokenScope` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/uiLanguage.ts` | added | Shared contract and parser: `uiLanguageSchema`, `UiLanguage` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
| `shared/usersAndAccess.ts` | added | Shared contract and parser: `AccessMatrixUser`, `AccessMatrixSpace` | none | Pure schema, parsing, rendering or declaration move; no lock, staging or publication step. |
