import { productName } from './theme/index.js';

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { publicUrlOrOrigin } from "./publicUrl.js";
import { registerSharing } from './mcp/sharing.js';
import { mcpInstructions, type McpActor } from './mcp/metadata.js';


/**
 * The product version, as the `serverInfo.version` every MCP client sees on
 * `initialize`. Read once from the repository's package.json, resolved
 * relative to THIS file (server/ -> ..) rather than process.cwd(), the same
 * way serverText.ts finds its bundles; the Docker image copies package.json
 * next to server/. A failed read must never take the server down at startup,
 * so it falls back to a neutral version.
 */
export const FOLIO_SERVER_VERSION: string = (() => {
  try {
    const pkgPath = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'package.json');
    const version = (JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: unknown }).version;

    return typeof version === 'string' && version ? version : '0.0.0';
  } catch {
    return '0.0.0';
  }
})();


/** Built fresh per HTTP request by index.ts's /mcp mount, closing directly over that request's already-resolved actor (see the module doc comment for why not one shared instance). */
export function buildSotaiMcpServer(actor: McpActor, options: { origin?: string } = {}): McpServer {

  const server = new McpServer({ name: 'sotai', title: productName(), version: FOLIO_SERVER_VERSION }, { instructions: mcpInstructions(productName()) });

  const hasWriteScope = actor.scopes.includes('write');

  /** PUBLIC_URL when set, else the request's own origin; '' (relative links) only when neither is known. */
  const pageUrl = (space: string, id: string): string => `${publicUrlOrOrigin(options.origin ?? '')}/s/${encodeURIComponent(space)}/p/${encodeURIComponent(id)}`;
  registerPageReads(server, actor, hasWriteScope, pageUrl, options);
  registerBoardWrites(server, actor, hasWriteScope, pageUrl, options);
  registerSearch(server, actor, hasWriteScope, pageUrl, options);
  registerPageWrites(server, actor, hasWriteScope, pageUrl, options);
  registerLinks(server, actor, hasWriteScope, pageUrl, options);
  registerGraph(server, actor, hasWriteScope, pageUrl, options);
  registerDiagrams(server);
  registerBaseReads(server, actor, hasWriteScope, pageUrl, options);
  registerPropertyReads(server, actor, hasWriteScope, pageUrl, options);
  registerTaskReads(server, actor, hasWriteScope, pageUrl, options);
  registerTableReads(server, actor, hasWriteScope, pageUrl, options);
  registerTableRows(server, actor, hasWriteScope, pageUrl, options);
  registerTableColumns(server, actor, hasWriteScope, pageUrl, options);
  registerTableViews(server, actor, hasWriteScope, pageUrl, options);
  registerForms(server, actor, hasWriteScope, pageUrl, options);
  registerTagWrites(server, actor, hasWriteScope, pageUrl, options);
  registerPropertyWrites(server, actor, hasWriteScope, pageUrl, options);
  registerBaseWrites(server, actor, hasWriteScope, pageUrl, options);
  registerAssetTransfer(server, actor, hasWriteScope);
  registerSharing(server, actor);

  return server;
}

import { registerPageReads } from './mcp/pageReads.js';
import { registerBoardWrites } from './mcp/boardWrites.js';
import { registerSearch } from './mcp/search.js';
import { registerPageWrites } from './mcp/pageWrites.js';
import { registerLinks } from './mcp/links.js';
import { registerGraph } from './mcp/graph.js';
import { registerDiagrams } from './mcp/diagrams.js';
import { registerBaseReads } from './mcp/baseReads.js';
import { registerPropertyReads } from './mcp/propertyReads.js';
import { registerTaskReads } from './mcp/taskReads.js';
import { registerTableReads } from './mcp/tableReads.js';
import { registerTableRows } from './mcp/tableRows.js';
import { registerTableColumns } from './mcp/tableColumns.js';
import { registerTableViews } from './mcp/tableViews.js';
import { registerForms } from './mcp/forms.js';
import { registerTagWrites } from './mcp/tagWrites.js';
import { registerPropertyWrites } from './mcp/propertyWrites.js';
import { registerBaseWrites } from './mcp/baseWrites.js';
import { registerAssetTransfer } from './mcp/assetTransfer.js';

export { MCP_WRITE_TOOL_NAMES, FOLIO_MCP_INSTRUCTIONS, type McpActor } from './mcp/metadata.js';
