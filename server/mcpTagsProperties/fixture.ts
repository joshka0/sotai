import { textPage, binaryPage, setting } from '../content/fixture.js';
/**
 * MCP sotai_list_tags, sotai_rename_tag, sotai_set_page_properties, sotai_list_properties and sotai_save_base (16.10.2026), real PG + real files + git,
 * through the SDK's in-memory transport (so the tool registration, the zod input schema and the outputSchema are all
 * exercised: the client and the server each validate every successful answer against the tool's outputSchema).
 *
 * What is proven here is the wiring: role and scope gates, the page ACL (a closed page never shows in a count, a sample or
 * a preview; a page the caller cannot edit is skipped, never written), the 409 answers, and that each tool reaches the
 * same code as the web app's route. The rules themselves (tag rewriting, property write rules, the base parser) have
 * their own suites: tags.test.ts, properties*.test.ts, bases/bases.test.ts.
 */
import { execFile } from "node:child_process";
import { listPageVersions, readPageVersion } from '../content/history.js';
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


export const execFileAsync = promisify(execFile);


export type ToolResult = Awaited<ReturnType<Client['callTool']>>;


export async function connect(actor: McpActor): Promise<{ client: Client; close: () => Promise<void> }> {
  const server = buildSotaiMcpServer(actor);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);

  return { client, close: async () => client.close() };
}


export async function call(actor: McpActor, name: string, args: Record<string, unknown>): Promise<ToolResult> {
  const { client, close } = await connect(actor);

  try {
    return await client.callTool({ name, arguments: args });
  } finally {
    await close();
  }
}


export const text = (r: ToolResult): string => (r.content as Array<{ type: string; text?: string }>)[0]?.text ?? '';

/** The structured answer of a successful call (also proves the call succeeded and carries structuredContent). */
export function ok<T = Record<string, any>>(r: ToolResult): T {
  expect(r.isError, text(r)).toBeFalsy();
  expect(r.structuredContent).toBeTruthy();

  return r.structuredContent as T;
}


export interface TagNode {
  tag: string;
  name: string;
  pages: number;
  total: number;
  children: TagNode[];
}

export const flatten = (nodes: TagNode[]): TagNode[] => nodes.flatMap((n) => [n, ...flatten(n.children)]);

export const tagOf = (nodes: TagNode[], tag: string): TagNode | undefined => flatten(nodes).find((n) => n.tag === tag);

  export let teardownSchema: () => Promise<void>;

  export let owner: User;

  export let editor: User;

  export let viewer: User;

  export let granted: User;

  export let outsider: User;

  export let slug: string;


  export const ids: Record<string, string> = {};


  export const as = (user: User, scopes: Array<'read' | 'write'> = ['read', 'write']): McpActor => ({ user, scopes, tokenId: `test-${user.id}` });

  export const read = async (rel: string): Promise<string> => {
    const id = await storage.getEntryIdByExactPath(slug, rel);

    // A page reads its content row; a `.sotai` sidecar is a plain file.
    if (!id) throw new Error(`no page ${slug}/${rel}`);

    return storage.readCommittedBody(id);
  };

  export const expectCommittedVersion = async (rel: string): Promise<void> => {
    const id = await storage.getEntryIdByExactPath(slug, rel);

    if (!id) throw new Error(`no page ${slug}/${rel}`);
    const versions = await listPageVersions(id);

    if (versions.length === 0) throw new Error(`no version for ${rel}`);

    if ((await readPageVersion(id, versions[0]!.rev)) !== (await storage.readCommittedBody(id))) throw new Error(`version body differs for ${rel}`);
  };



export function registerMcpTagsPropertiesFixture(): void {


  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    const stamp = Date.now();
    const mk = (name: string, isAdmin = false) => authStore.createUser({ email: `mtp-${name}-${stamp}@example.com`, name, isAdmin });
    owner = await mk('Owner');
    editor = await mk('Editor');
    viewer = await mk('Viewer');
    granted = await mk('Granted');
    outsider = await mk('Outsider');
    slug = (await storage.createSpace(`MCP Tags ${stamp}`, owner.id)).slug;
    await authStore.setMembership(slug, owner.id, 'admin');
    await authStore.setMembership(slug, editor.id, 'editor');
    await authStore.setMembership(slug, viewer.id, 'viewer');
    await authStore.setMembership(slug, granted.id, 'editor');

    const put = async (rel: string, body: string): Promise<void> => {
      await textPage(slug,rel,body);
    };

    await put('a.md', '---\nstatus: published\nowner: ann\ndue: 2026-10-01\ntags: [work/alpha, shared]\n---\n# Alpha\n\nBody #work/beta and #shared here.\n');
    await put('b.md', '---\nlabels: [work/alpha]\nowner: bob\n---\n# Bee\n\nNo tags in the body.\n');
    await put('c.md', '---\nstatus: deprecated\nowner: ann\n---\n# Cee\n\nOnly a body tag #solo.\n');
    // Restricted to the owner, editable by `granted`: a tag, a key and a value nobody else may learn about.
    await put('secret.md', '---\nclearance: top\nowner: eve\ntags: [secretonly, work/alpha]\n---\n# Secret\n\n#work/alpha and #secretbody.\n');
    // Restricted: the editor may read it, not edit it.
    await put('readonly.md', '---\ntags: [work/alpha]\n---\n# Read only\n');
    await put('_templates/t.md', '---\ntags: [tplonly]\ntplkey: x\n---\n# Template\n');
    await binaryPage(slug,'a.pdf', Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'));
    await put('Tasks.base', 'filters:\n  and:\n    - file.ext == "md"\nviews:\n  - type: table\n    name: All\n    order: [file.name, owner]\n');
    await setting(slug,'properties.json', JSON.stringify({ v: 1, types: { due: 'date', declaredunused: 'checkbox' } }));

    for (const rel of ['a.md', 'b.md', 'c.md', 'secret.md', 'readonly.md', 'a.pdf', 'Tasks.base']) {
      const id = await storage.getEntryIdByExactPath(slug, rel);

      if (!id) throw new Error(`no page ${rel}`);
      ids[rel] = id;
    }

    ids.table = (await storage.createPage({ space: slug, parentPath: '', title: 'Plan', kind: 'table' })).id;
    await pageAccess.setAccess(owner, (await storage.getEntry(ids['secret.md']))!, 'restricted', [{ userId: granted.id, role: 'editor' }]);
    await pageAccess.setAccess(owner, (await storage.getEntry(ids['readonly.md']))!, 'restricted', [{ userId: editor.id, role: 'viewer' }]);
  });

  afterAll(async () => {
    await deleteTestSpace(slug);
    await teardownSchema();
  });
}

