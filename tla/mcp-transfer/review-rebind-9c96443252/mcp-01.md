# Mcp audit, part 1

Range: `6b410ecfbd85e1f9cacecb729775f2c77f6330a6` to `9c964432528c6d4c8f29e6c135337d405d5c7f1b`.

Classes: `none` = no modeled effect; `covers` = existing model covers the step.

| File | Diff | Change | Class | Reason |
| --- | --- | --- | --- | --- |
| `server/mcp.ts` | changed-ast | Tool registration: `buildSotaiMcpServer`, `-buildFolioMcpServer` | covers | Transfer registration retains caller binding. New read tools stutter; share_node reaches the existing authority queue. |
| `server/mcp/assetTransfer.ts` | changed-ast | External tool names: `ASSET_TRANSFER_TOOL_NAMES`, `handle` | covers | Same five transfer operations and limits, under sotai_* names; no former alias is registered. |
| `server/mcp/authorization.ts` | changed-ast | Guest role projection: `membershipsOf`, `mcpFormulaReader` | covers | CurrentAuthority: guest is omitted from spaceMemberships; token page authorization still comes from current kernel facts. |
| `server/mcp/baseReads.ts` | changed-ast | Tool surface: `registerBaseReads` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/baseWrites.ts` | changed-ast | Tool surface: `registerBaseWrites` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/boardScene.ts` | changed-ast | Tool surface: `sceneFromRawInput` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/boardWrites.ts` | changed-ast | Tool surface: `registerBoardWrites` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/diagrams.ts` | added | Tool surface: `outputSchema`, `registerDiagrams` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/forms.ts` | changed-ast | Tool surface: `registerForms` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/graph.ts` | changed-ast | Tool surface: `registerGraph` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/links.ts` | changed-ast | Tool surface: `registerLinks` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/metadata.ts` | changed-ast | Tool surface: `MCP_WRITE_TOOL_NAMES`, `mcpInstructions` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/pageReads.ts` | changed-ast | Tool surface: `registerPageReads` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/pageWrites.ts` | changed-ast | Tool surface: `registerPageWrites` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/propertyReads.ts` | changed-ast | Tool surface: `registerPropertyReads` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/propertyWrites.ts` | changed-ast | Tool surface: `registerPropertyWrites` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/search.ts` | changed-ast | Tool surface: `registerSearch` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/sharing.ts` | added | Share command shell: `registerSharing` | covers | Revoke / Valid: share_node invokes the queued kernel writer; it cannot race a transfer publication outside admission. |
| `server/mcp/tableColumns.ts` | changed-ast | Tool surface: `registerTableColumns` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/tableReads.ts` | changed-ast | Tool surface: `registerTableReads` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/tableRows.ts` | changed-ast | Tool surface: `registerTableRows` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/tableSchemas.ts` | changed-ast | Tool surface: `mcpColumnShape`, `mcpFormFieldSchema` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/tableViews.ts` | changed-ast | Tool surface: `registerTableViews` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/tagWrites.ts` | changed-ast | Tool surface: `registerTagWrites` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcp/taskReads.ts` | added | Tool surface: `DATE`, `calendarDate` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcpOutputSchemas.ts` | changed-ast | Tool surface: `tagNodeOutput`, `outputSchemas` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
| `server/mcpRoutes.ts` | changed-ast | Identity and run grants: `McpCaller`, `tokenCaller` | covers | Decode.Receive / Valid: body bound remains. PAT/OAuth/Entra bind revalidation; run-grant handles exclude all transfer tools. |
| `server/mcpTableOutputSchemas.ts` | added | Tool surface: `columnOutput`, `cellValueOutput` | none | Tool naming, read projections or schema extraction; no staging, permit, capacity or publication transition changes. |
