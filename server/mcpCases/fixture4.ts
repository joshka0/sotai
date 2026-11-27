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
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { setUpTestSchema, deleteTestSpace } from "../db/testSchema.js";
import * as storage from "../fixture.js";
import * as authStore from "../fixture.js";
import * as pageAccess from "../fixture.js";
import { buildSotaiMcpServer, type McpActor } from "../mcp.js";
import type { User } from "../../shared/contracts.js";
import { resultText } from './common0.js';

  export let teardownSchema: () => Promise<void>;

  export let admin: User;

  export let editor: User;

  export let viewer: User;

  export let outsider: User;

  export let ownSpace: string;

  export let otherSpace: string;

  export const stamp = Date.now();

  export const marker = `zebrafish${stamp}`;

  export const originalPublicUrl = process.env.PUBLIC_URL;

  export let openDocId: string;

  export let privateDocId: string;

  export let restrictedDocId: string;

  export let agentDocId: string;

  export let tableId: string;


  export const actorFor = (user: User): McpActor => ({ user, scopes: ['read'], tokenId: `test-sf-${user.id}` });

  export const call = async (user: User, name: string, args: Record<string, unknown>, options?: { origin?: string }) => {
    const server = buildSotaiMcpServer(actorFor(user), options);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);

    try {
      return await client.callTool({ name, arguments: args });
    } finally {
      await client.close();
    }
  };


  export const parsed = (r: Awaited<ReturnType<typeof call>>) => JSON.parse(resultText(r)) as Record<string, any>;


export function fixture4():void {


  beforeAll(async () => {
    process.env.PUBLIC_URL = 'https://sotai.example.com';
    teardownSchema = await setUpTestSchema();
    const mk = (n: string) => authStore.createUser({ email: `sf-${n}-${stamp}@test.local`, name: n, isAdmin: false });
    [admin, editor, viewer, outsider] = await Promise.all([mk('admin'), mk('editor'), mk('viewer'), mk('outsider')]);
    ownSpace = (await storage.createSpace(`SF Own ${stamp}`, admin.id)).slug;
    otherSpace = (await storage.createSpace(`SF Other ${stamp}`, null)).slug;
    await authStore.setMembership(ownSpace, admin.id, 'admin');
    await authStore.setMembership(ownSpace, editor.id, 'editor');
    await authStore.setMembership(ownSpace, viewer.id, 'viewer');

    const doc = (space: string, parentPath: string, title: string, body: string) =>
      storage.createPage({ space, parentPath, title, kind: 'doc' }, { docBody: body });

    openDocId = (await doc(ownSpace, '', 'Open handbook', `# Open handbook\n\nThe ${marker} lives here.\n`)).id;
    privateDocId = (await doc(otherSpace, '', 'Hidden handbook', `# Hidden handbook\n\nThe ${marker} hides here.\n`)).id;
    restrictedDocId = (await doc(ownSpace, '', 'Restricted note', `# Restricted note\n\nThe ${marker} is restricted.\n`)).id;
    agentDocId = (await doc(ownSpace, '.agent', 'Agent rules', `# Agent rules\n\nThe ${marker} is a rule.\n`)).id;
    await pageAccess.setAccess(admin, await storage.requireEntry(agentDocId), 'restricted', []);
    await pageAccess.setAccess(admin, await storage.requireEntry(restrictedDocId), 'restricted', [{ userId: editor.id, role: 'editor' }]);
    const table = await storage.createPage({ space: ownSpace, parentPath: '', title: 'Fish table', kind: 'table', columns: [{ id: 'species', name: 'Species', type: 'text' }] as never });
    tableId = table.id;
  });

  afterAll(async () => {
    if (originalPublicUrl === undefined) delete process.env.PUBLIC_URL;
    else process.env.PUBLIC_URL = originalPublicUrl;
    await deleteTestSpace(ownSpace);
    await deleteTestSpace(otherSpace);
    await teardownSchema();
  });
}
