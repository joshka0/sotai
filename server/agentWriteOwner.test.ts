/**
 * `.agent/**` write contract, the page that owns the folder. `.agent.md` at the space root is the parent of the
 * `.agent` folder: deleting, moving, renaming or editing its text would carry `.agent` along, so a non-administrator
 * gets 403 and nothing changes. An administrator may do all of it. The page is ordinary content to read. A whole
 * space with `.agent` inside is deleted by its administrator. Real PostgreSQL and the real HTTP routes:
 * `DATABASE_URL=… npx vitest run server/agentWriteOwner.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { textPage } from './content/fixture.js';
import { deleteTestSpace } from './db/testSchema.js';
import { useAgentWorld, type Who } from './agentHidden.fixture.js';
import * as storage from './fixture.js';

const REFUSED: Who[] = ['editor', 'spaceAdminToken', 'editorToken'];

describe('.agent write contract: the page that owns the folder (real PG)', () => {
  const w = useAgentWorld();
  const spaces: string[] = [];

  /** A space whose `.agent.md` is the parent of `.agent/rules.md` and of the page `.agent/rules/child.md`. */
  async function ownerSpace() {
    const stamp = Date.now() + Math.floor(Math.random() * 1000);
    const space = (await storage.createSpace(`Agent Owner ${stamp}`, w.users.spaceAdmin.id)).slug;
    spaces.push(space);
    await storage.setMembership(space, w.users.spaceAdmin.id, 'admin');
    await storage.setMembership(space, w.users.editor.id, 'editor');
    await storage.setMembership(space, w.users.viewer.id, 'viewer');

    const ids = {
      owner: await textPage(space, '.agent.md', `# Agent owner ${stamp}\n\nThe page of the folder below it.\n`),
      rules: await textPage(space, '.agent/rules.md', `# Owner rules ${stamp}\n\nrulesbody${stamp}\n`),
      child: await textPage(space, '.agent/rules/child.md', `# Owner child ${stamp}\n\nchildbody${stamp}\n`),
      ordinary: await textPage(space, 'ordinary.md', `# Ordinary ${stamp}\n`),
    };

    return { space, ids, stamp };
  }

  const snapshot = async (space: string, ids: string[]) =>
    JSON.stringify(await Promise.all(ids.map(async (id) => (await w.call('spaceAdmin', 'GET', `/api/pages/${id}`)).text.replace(/"updatedAt":"[^"]*"/g, ''))));

  it.each(REFUSED)('%s: cannot delete, move, rename, re-slug or edit the text of the owner page (403), and nothing changes', async (who) => {
    const { space, ids } = await ownerSpace();
    const watched = [ids.owner, ids.rules, ids.child];
    const before = await snapshot(space, watched);

    for (const [name, method, url, payload] of [
      ['delete by page route', 'DELETE', `/api/pages/${ids.owner}`],
      ['delete by node route', 'DELETE', `/api/nodes/${ids.owner}`],
      ['move by page route', 'POST', `/api/pages/${ids.owner}/move`, { toParentPath: 'archive' }],
      ['move by node route', 'POST', `/api/nodes/${ids.owner}/move`, { destination: space }],
      ['rename', 'POST', `/api/pages/${ids.owner}/rename`, { title: 'Hijacked' }],
      ['re-slug', 'POST', `/api/pages/${ids.owner}/slug`, { slug: 'hijacked' }],
      ['edit the text', 'PUT', `/api/pages/${ids.owner}`, { markdown: '# Rewritten\n\nBy someone who may not.\n' }],
    ] as Array<[string, string, string, Record<string, unknown>?]>) {
      const res = await w.call(who, method as 'GET', url, payload);
      expect(res.status, `${who} ${name}: ${res.text.slice(0, 120)}`).toBe(403);
    }

    expect(await snapshot(space, watched)).toBe(before);
    expect((await w.call('spaceAdmin', 'GET', `/api/pages/${ids.rules}`)).status, 'the rules page is still there').toBe(200);
  });

  it('the owner page is ordinary to read: an editor and a viewer open it, and its history and meta', async () => {
    const { ids } = await ownerSpace();

    for (const who of ['editor', 'viewer'] as const) {
      for (const route of ['', '/meta', '/history']) expect((await w.call(who, 'GET', `/api/pages/${ids.owner}${route}`)).status, `${who} ${route}`).toBe(200);
    }
  });

  it('a viewer cannot change the owner page either (refused, nothing changes)', async () => {
    const { space, ids } = await ownerSpace();
    const before = await snapshot(space, [ids.owner]);
    expect((await w.call('viewer', 'DELETE', `/api/pages/${ids.owner}`)).status).toBe(403);
    expect((await w.call('viewer', 'POST', `/api/pages/${ids.owner}/rename`, { title: 'Hijacked' })).status).toBe(403);
    expect(await snapshot(space, [ids.owner])).toBe(before);
  });

  it('the space admin renames, edits, moves and deletes the owner page (the positive control)', async () => {
    const { space, ids, stamp } = await ownerSpace();

    const ok = async (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: Record<string, unknown>) => {
      const res = await w.call('spaceAdmin', method, url, payload);
      expect(res.status, `${method} ${url}: ${res.text.slice(0, 120)}`).toBe(200);
    };

    await ok('POST', `/api/pages/${ids.owner}/rename`, { title: `Agent owner renamed ${stamp}` });
    await ok('PUT', `/api/pages/${ids.owner}`, { markdown: `# Agent owner renamed ${stamp}\n\nEdited by the admin.\n` });
    await ok('POST', `/api/pages/${ids.owner}/move`, { toParentPath: 'archive' });
    await ok('DELETE', `/api/pages/${ids.owner}`);
  });

  it('ordinary pages are unchanged: an editor renames, edits, moves and deletes an ordinary page', async () => {
    const { ids } = await ownerSpace();

    for (const [method, url, payload] of [
      ['POST', `/api/pages/${ids.ordinary}/rename`, { title: 'Renamed by the editor' }],
      ['PUT', `/api/pages/${ids.ordinary}`, { markdown: '# Renamed by the editor\n\nEdited.\n' }],
      ['POST', `/api/pages/${ids.ordinary}/move`, { toParentPath: 'notes' }],
      ['DELETE', `/api/pages/${ids.ordinary}`, undefined],
    ] as Array<['POST' | 'PUT' | 'DELETE', string, Record<string, unknown>?]>) {
      expect((await w.call('editor', method, url, payload)).status, `${method} ${url}`).toBe(200);
    }
  });

  it('the space admin deletes a whole space with .agent inside; an editor cannot', async () => {
    const { space, ids } = await ownerSpace();
    const refused = await w.call('editor', 'DELETE', `/api/nodes/${space}`);
    expect(refused.status).toBeGreaterThanOrEqual(400);
    expect((await w.call('spaceAdmin', 'GET', `/api/pages/${ids.rules}`)).status).toBe(200);
    expect((await w.call('spaceAdmin', 'DELETE', `/api/nodes/${space}`)).status).toBe(200);
    expect((await w.call('spaceAdmin', 'GET', `/api/pages/${ids.rules}`)).status).toBe(404);
    spaces.splice(spaces.indexOf(space), 1);
  });

  it('cleanup of the spaces made here', async () => {
    for (const space of spaces) await deleteTestSpace(space);
  });
});
