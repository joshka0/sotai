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
import { afterAll, beforeAll } from "vitest";
import { setUpTestSchema, deleteTestSpace } from "../db/testSchema.js";
import * as storage from "../fixture.js";
import * as authStore from "../fixture.js";
import { type McpActor } from "../mcp.js";
import type { User } from "../../shared/contracts.js";

  export let teardownSchema: () => Promise<void>;

  export let editorUser: User;

  export let viewerUser: User;

  export let spaceSlug: string;


  export const editorActor = (): McpActor => ({ user: editorUser, scopes: ['read', 'write'], tokenId: 'test-editor-token' });

  // Write-scoped token, but the underlying user only has 'viewer' ROLE in the space —
  // isolates the ROLE gate from the separate SCOPE gate (covered by its own test below).
  export const viewerActor = (): McpActor => ({ user: viewerUser, scopes: ['read', 'write'], tokenId: 'test-viewer-token' });


export function fixture3():void {


  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    const stamp = Date.now();
    editorUser = await authStore.createUser({ email: `mcp-editor-${stamp}@test.local`, name: 'Editor', isAdmin: false });
    viewerUser = await authStore.createUser({ email: `mcp-viewer-${stamp}@test.local`, name: 'Viewer', isAdmin: false });
    const space = await storage.createSpace(`MCP Tables ${stamp}`, null);
    spaceSlug = space.slug;
    await authStore.setMembership(spaceSlug, editorUser.id, 'editor');
    await authStore.setMembership(spaceSlug, viewerUser.id, 'viewer');
  });

  afterAll(async () => {
    await deleteTestSpace(spaceSlug);
    await teardownSchema();
  });
}
