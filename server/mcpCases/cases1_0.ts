/**
 * Round 26 (DATA TABLES) — end-to-end smoke test for the eight new
 * sotai_table_* MCP tools (spec §9), plus sotai_create_page's/sotai_update_page's
 * table-aware extensions. There is no pre-existing MCP test harness in this
 * codebase (server/mcp.ts had zero test files before this round) — this
 * establishes one using the SDK's own InMemoryTransport (a linked
 * Client<->Server pair within one process, no HTTP/stdio involved), which
 * exercises the REAL tool registration (names, zod input schemas, JSON-RPC
 * envelope) rather than calling buildSotaiMcpServer's handler closures
 * directly. Everything below routes through server/tables/service.ts
 * underneath (already covered in depth by server/tables/service.test.ts) —
 * this file's job is proving the MCP WIRING (role checks, write-scope gate,
 * schema validation, tool naming) is correct, not re-testing service.ts's
 * own logic.
 */
import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { FOLIO_SERVER_VERSION, type McpActor } from "../mcp.js";
import type { User } from "../../shared/contracts.js";
import { connectedClient } from './common0.js';


export function cases1_0():void {

  it('reports the product version from package.json on initialize, not a hard-coded one', async () => {
    const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };
    expect(FOLIO_SERVER_VERSION).toBe(pkg.version);

    const actor: McpActor = { user: { id: 'nobody' } as User, scopes: ['read'], tokenId: 'test-identity-token' };
    const { client, close } = await connectedClient(actor);

    try {
      expect(client.getServerVersion()).toMatchObject({ name: 'sotai', version: pkg.version });
    } finally {
      await close();
    }
  });
}
