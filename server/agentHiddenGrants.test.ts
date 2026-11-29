/**
 * `.agent/**` read contract, grants and the node API. A page grant does not open a `.agent` page (it opens an
 * ordinary restricted page), the kernel node routes answer 404 for a `.agent` node below an administrator, and the
 * assistant's own loading of the rules a grant allows (ADR 0016) is unchanged. Real PostgreSQL and the real HTTP
 * routes: `DATABASE_URL=… npx vitest run server/agentHiddenGrants.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { authorizeAssistantNavigation } from './assistant/access.js';
import { buildAgentContext } from './assistant/agentContext.js';
import { ADMINS, NOT_ADMINS, useAgentWorld } from './agentHidden.fixture.js';
import * as storage from './fixture.js';

describe('.agent read contract: grants, node API, assistant rules (real PG)', () => {
  const w = useAgentWorld();

  it('a page grant opens an ordinary restricted page but not a .agent page: the grantee reads the one and gets 404 on the other', async () => {
    const ordinary = await w.put('private-note.md', '# Private note\n\nOnly for the grantee.\n');
    await storage.setAccess(w.users.spaceAdmin, (await storage.getEntry(ordinary))!, 'restricted', [{ userId: w.users.grantee.id, role: 'viewer' }]);

    expect((await w.call('grantee', 'GET', `/api/pages/${ordinary}`)).status).toBe(200);
    expect((await w.call('grantee', 'GET', `/api/pages/${w.ids.rules}`)).status).toBe(404);
    expect((await w.call('grantee', 'GET', `/api/nodes/${ordinary}`)).status).toBe(200);
    expect((await w.call('grantee', 'GET', `/api/nodes/${w.ids.rules}`)).status).toBe(404);
  });

  describe('the node API', () => {
    it.each(ADMINS)('%s reads the .agent page node and its grants', async (who) => {
      const node = await w.call(who, 'GET', `/api/nodes/${w.ids.rules}`);
      expect(node.status, node.text.slice(0, 200)).toBe(200);
      expect((await w.call(who, 'GET', `/api/nodes/${w.ids.rules}/grants`)).status).toBe(200);
    });

    it.each(NOT_ADMINS)('%s gets 404 for the .agent page node, its grants, and the pages below it', async (who) => {
      for (const id of [w.ids.rules, w.ids.deep]) {
        for (const suffix of ['', '/grants']) {
          const res = await w.call(who, 'GET', `/api/nodes/${id}${suffix}`);
          expect(res.status, `${who} ${suffix}`).toBe(404);
          expect(res.text, `${who} ${suffix}`).not.toContain('Zebrafinch');
        }
      }
    });

    it('the .agent folder node is hidden the same way', async () => {
      const tree = (await w.call('spaceAdmin', 'GET', `/api/spaces/${w.space}/tree`)).json().tree[0].children as Array<{ id: string; path: string; kind: string }>;
      const folder = tree.find((node) => node.path === '.agent' && node.kind === 'folder');
      expect(folder, 'the control: the administrator sees the folder').toBeDefined();
      expect((await w.call('spaceAdmin', 'GET', `/api/nodes/${folder!.id}`)).status).toBe(200);

      for (const who of NOT_ADMINS) expect((await w.call(who, 'GET', `/api/nodes/${folder!.id}`)).status, who).toBe(404);
    });

    it('the node list: an administrator is told the .agent pages, nobody else is; ordinary pages and the deeper path stay listed', async () => {
      const list = async (who: Parameters<typeof w.call>[0], type: string) => {
        const res = await w.call(who, 'GET', `/api/nodes?type=${type}&within=${w.space}`);

        return res.status === 200 ? (res.json().ids as string[]) : [];
      };

      for (const who of ADMINS) expect(await list(who, 'page'), who).toEqual(expect.arrayContaining([w.ids.rules, w.ids.deep, w.ids.guide]));

      for (const who of ['editor', 'viewer', 'spaceAdminToken', 'editorToken'] as const) {
        const ids = await list(who, 'page');
        expect(ids, who).toEqual(expect.arrayContaining([w.ids.guide, w.ids.deeper]));
        expect(ids, who).not.toContain(w.ids.rules);
        expect(ids, who).not.toContain(w.ids.deep);
      }

      for (const who of ['grantee', 'instanceAdminToken'] as const) expect(await list(who, 'page'), who).not.toContain(w.ids.rules);
      const agentFolder = (await w.call('spaceAdmin', 'GET', `/api/spaces/${w.space}/tree`)).json().tree[0].children.find((n: { path: string }) => n.path === '.agent').id as string;

      for (const who of ADMINS) expect(await list(who, 'folder'), who).toContain(agentFolder);

      for (const who of ['editor', 'viewer', 'spaceAdminToken'] as const) expect(await list(who, 'folder'), who).not.toContain(agentFolder);
    });
  });

  describe("the assistant's own loading of the rules (ADR 0016) is unchanged", () => {
    it('an editor with a grant on a rules page: the assistant loads it into its context, while the editor cannot open it', async () => {
      const marker = `grantedrule${Date.now()}`;
      const granted = await w.put('.agent/granted.md', `# Granted rule\n\nAnswer politely. ${marker}\n`);
      await storage.setAccess(w.users.spaceAdmin, (await storage.getEntry(granted))!, 'restricted', [{ userId: w.users.editor.id, role: 'viewer' }]);

      const context = await buildAgentContext(w.users.editor, w.space, 'http://sotai.test');
      expect(context.blob).toContain(marker);
      expect(context.pagesUsed).toBeGreaterThanOrEqual(1);
      // The rules are meant for every member: the unrestricted rules page loads for the editor's assistant too.
      expect(context.blob).toContain(`${w.body}deep`);
      // The restricted rules page the editor holds no grant on is not loaded.
      expect(context.blob).not.toContain('Always answer in haiku');
      // The editor cannot open the same page.
      expect((await w.call('editor', 'GET', `/api/pages/${granted}`)).status).toBe(404);
      // A run about that page is still allowed for the editor's assistant (the grant is the assistant's permission).
      await expect(authorizeAssistantNavigation(w.users.editor, { space: w.space, pageId: granted })).resolves.toEqual({ space: w.space, pageId: granted });
      await expect(authorizeAssistantNavigation(w.users.editor, { space: w.space, pageId: w.ids.rules })).rejects.toMatchObject({ status: 404 });
    });
  });
});
