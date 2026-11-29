import { execFile } from "node:child_process";
import * as path from "node:path";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, expect } from "vitest";
import type { User } from "../../shared/contracts.js";
import * as authStore from "../fixture.js";
import { deleteTestSpace, setUpTestSchema } from "../db/testSchema.js";
import { buildSotaiMcpServer, type McpActor } from "../mcp.js";
import * as pageAccess from "../fixture.js";
import * as storage from "../fixture.js";
import * as tables from "../tables/service.js";


export const execFileAsync = promisify(execFile);


export type ToolResult = Awaited<ReturnType<Client['callTool']>>;


export async function call(actor: McpActor, name: string, args: Record<string, unknown>): Promise<ToolResult> {
  const server = buildSotaiMcpServer(actor);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);

  try {
    return await client.callTool({ name, arguments: args });
  } finally {
    await client.close();
  }
}


export const text = (r: ToolResult): string => (r.content as Array<{ type: string; text?: string }>)[0]?.text ?? '';

export function ok<T = Record<string, any>>(r: ToolResult): T {
  expect(r.isError, text(r)).toBeFalsy();
  expect(r.structuredContent).toBeTruthy();

  return r.structuredContent as T;
}

export function fails(r: ToolResult, fragment: string): void {
  expect(r.isError, `expected an error containing "${fragment}", got: ${text(r)}`).toBe(true);
  expect(text(r)).toContain(fragment);
}

  export let teardownSchema: () => Promise<void>;

  export let owner: User;

  export let editor: User;

  export let viewer: User;

  export let outsider: User;

  export let slug: string;


  export const ids: Record<string, string> = {};


  export const as = (user: User, scopes: Array<'read' | 'write'> = ['read', 'write']): McpActor => ({ user, scopes, tokenId: `test-${user.id}` });


export function registerFixture():void {


  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    const stamp = Date.now();
    const mk = (name: string) => authStore.createUser({ email: `mbl-${name}-${stamp}@example.com`, name, isAdmin: false });
    owner = await mk('Owner');
    editor = await mk('Editor');
    viewer = await mk('Viewer');
    outsider = await mk('Outsider');
    slug = (await storage.createSpace(`MCP Builders ${stamp}`, owner.id)).slug;
    await authStore.setMembership(slug, owner.id, 'admin');
    await authStore.setMembership(slug, editor.id, 'editor');
    await authStore.setMembership(slug, viewer.id, 'viewer');
    ids.nonTable = (await storage.createPage({space:slug,parentPath:'',title:'Note',kind:'doc'})).id;
    // An existing table to put forms on, and one the editor may only read.
    ids.requests = (
      await tables.createTable(storage.fixtureActor(), slug, 'events', 'Requests', [
        { id: 'title', name: 'Title', type: 'text' },
        { id: 'priority', name: 'Priority', type: 'select', options: [{ value: 'low', color: 'green' }, { value: 'high', color: 'red' }] },
        { id: 'qty', name: 'Qty', type: 'number' },
      ])
    ).id;
    ids.locked = (await tables.createTable(storage.fixtureActor(), slug, '', 'Locked', [{ id: 'name', name: 'Name', type: 'text' }])).id;
    await pageAccess.setAccess(owner, (await storage.getEntry(ids.locked))!, 'restricted', [{ userId: editor.id, role: 'viewer' }]);
  });

  afterAll(async () => {
    await deleteTestSpace(slug);
    await teardownSchema();
  });
}
