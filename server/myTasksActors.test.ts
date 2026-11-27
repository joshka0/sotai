/**
 * sotai_list_my_tasks for the three callers that the /mcp gate (e2e/my-tasks) cannot
 * bring over HTTP: the assistant's own tool handle, a public-site actor and a
 * disabled user. Real PostgreSQL and the real tool server; the assistant cases
 * go through openAssistantTools, the handle that a granted /mcp run calls.
 * `DATABASE_URL=… npx vitest run server/myTasksActors.test.ts`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { User } from '../shared/contracts.js';
import { openAssistantTools } from './assistant/tools.js';
import { RunWrites } from './db/runWrites.js';
import { deleteTestSpace, setUpTestSchema } from './db/testSchema.js';
import { setting, textPage } from './content/fixture.js';
import * as storage from './fixture.js';
import { connectedClient, resultJson } from './mcpCases/common0.js';
import { PROPERTY_TYPES_FILE } from './propertyTypes.js';

const run = (user: User, publicSpace?: string) =>
  openAssistantTools(user, 'ask', { runId: 'r', conversationId: 'c', space: null, pageId: null, publicSpace: publicSpace ?? null, signal: new AbortController().signal, writes: new RunWrites() });

describe('sotai_list_my_tasks: assistant, public-site and disabled callers (real PG)', () => {
  let teardown: () => Promise<void>;
  const stamp = Date.now();
  let ivy: User;
  let rita: User;
  let space: string;
  let adminOnlyTask: string;
  let ritaTask: string;

  beforeAll(async () => {
    teardown = await setUpTestSchema();
    // Ivy administers the instance and holds no role in the space: her role reads every page, no grant names her.
    ivy = await storage.createUser({ email: `ivy-${stamp}@example.com`, name: 'Ivy Tanaka', isAdmin: true, username: `ivy${stamp}` });
    rita = await storage.createUser({ email: `rita-${stamp}@example.com`, name: 'Rita Sousa', isAdmin: false, username: `rita${stamp}` });
    const owner = await storage.createUser({ email: `owner-${stamp}@example.com`, name: 'Omar Haddad', isAdmin: false });
    space = (await storage.createSpace(`Release ${stamp}`, owner.id)).slug;
    await storage.setMembership(space, rita.id, 'viewer');
    await setting(space, PROPERTY_TYPES_FILE, JSON.stringify({ types: { assignee: 'person' } }));
    adminOnlyTask = await textPage(space, 'tasks/audit-vendors.md', `---\nassignee: "@ivy${stamp}"\ndue: "2027-03-10"\n---\n# Audit vendors\n\nAudit vendors task.\n`);
    ritaTask = await textPage(space, 'tasks/prepare-notes.md', `---\nassignee: "@rita${stamp}"\ndue: "2027-03-11"\n---\n# Prepare notes\n\nPrepare notes task.\n`);
  });
  afterAll(async () => {
    await deleteTestSpace(space);
    await teardown();
  });

  it('an Ask run offers sotai_list_my_tasks, as a read tool; a public-site run does not offer it', async () => {
    const own = await run(rita);
    const visitor = await run(rita, space);

    try {
      expect(own.definitions.map((tool) => tool.name)).toContain('sotai_list_my_tasks');
      expect(visitor.definitions.map((tool) => tool.name)).not.toContain('sotai_list_my_tasks');
      // Control: the public run still offers its ordinary read tools.
      expect(visitor.definitions.map((tool) => tool.name)).toContain('sotai_read_page');
    } finally {
      await own.close();
      await visitor.close();
    }
  });

  it('a public-site actor that calls the tool anyway gets "not available on a public site" and no data', async () => {
    const { client, close } = await connectedClient({ user: rita, scopes: ['read'], tokenId: 'assistant-public', assistant: true, publicSpace: space });

    try {
      const result = await client.callTool({ name: 'sotai_list_my_tasks', arguments: {} });
      expect(result.isError).toBe(true);
      expect(resultJson(result)).toBe('not available on a public site');
      expect(result.structuredContent).toBeUndefined();
    } finally {
      await close();
    }
  });

  it('an assistant run does not list a task that only the person\'s admin role can read, the same as sotai_search_pages; a grant lists it', async () => {
    const tools = await run(ivy);

    try {
      const listed = JSON.parse((await tools.call('sotai_list_my_tasks', {})).text) as { tasks: Array<{ id: string }>; total: number };
      expect(listed.tasks.map((task) => task.id)).not.toContain(adminOnlyTask);
      expect(listed.total).toBe(0);
      const search = await tools.call('sotai_search_pages', { query: 'Audit vendors' });
      expect(search.text).not.toContain(adminOnlyTask);
    } finally {
      await tools.close();
    }

    // Control: the same page with a grant that names Ivy is hers to the assistant too.
    await storage.setAccess((await storage.findUserByEmail(`owner-${stamp}@example.com`))!, (await storage.getEntry(adminOnlyTask))!, 'restricted', [{ userId: ivy.id, role: 'viewer' }]);
    const granted = await run(ivy);

    try {
      const listed = JSON.parse((await granted.call('sotai_list_my_tasks', {})).text) as { tasks: Array<{ id: string }> };
      expect(listed.tasks.map((task) => task.id)).toEqual([adminOnlyTask]);
    } finally {
      await granted.close();
    }
  });

  it('a disabled user gets an empty answer, not their tasks', async () => {
    const active = await connectedClient({ user: (await storage.findUserById(rita.id))!, scopes: ['read'], tokenId: 'rita-token' });

    try {
      // Control: the active user lists the task.
      expect((await active.client.callTool({ name: 'sotai_list_my_tasks', arguments: {} })).structuredContent).toMatchObject({ tasks: [{ id: ritaTask }], total: 1, truncated: false });
    } finally {
      await active.close();
    }

    await storage.updateUser(rita.id, { disabled: true });
    const disabled = (await storage.findUserById(rita.id))!;
    expect(disabled.disabled).toBe(true);
    const { client, close } = await connectedClient({ user: disabled, scopes: ['read'], tokenId: 'rita-token' });

    try {
      const result = await client.callTool({ name: 'sotai_list_my_tasks', arguments: {} });
      expect(result.isError).not.toBe(true);
      expect(result.structuredContent).toEqual({ tasks: [], total: 0, truncated: false });
    } finally {
      await close();
    }
  });
});
