/**
 * `.agent/**` write contract, existing nodes. Only someone who administers the space may change, move, delete,
 * rename, re-slug, share, grant, revoke, restrict, unrestrict or publish a node under `.agent`. Anyone else
 * addressing such a node by id gets 404 (an id does not reveal it exists) and nothing changes, by the page routes
 * and by the node routes, for pages, the folder and a subfolder. A token never counts as an administrator.
 * Real PostgreSQL and the real HTTP routes: `DATABASE_URL=… npx vitest run server/agentWriteExisting.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { useAgentWorld, type Who } from './agentHidden.fixture.js';

const REFUSED: Who[] = ['editor', 'viewer', 'grantee', 'spaceAdminToken', 'editorToken'];

describe('.agent write contract: existing nodes by id (real PG)', () => {
  const w = useAgentWorld();

  type Try = [string, string, string, Record<string, unknown>?];

  /** Every command on a page node, by id. */
  const pageTries = (id: string): Try[] => [
    ['edit the text', 'PUT', `/api/pages/${id}`, { markdown: '# Rewritten\n\nBy someone who may not.\n' }],
    ['delete by page route', 'DELETE', `/api/pages/${id}`],
    ['delete by node route', 'DELETE', `/api/nodes/${id}`],
    ['move out by page route', 'POST', `/api/pages/${id}/move`, { toParentPath: '' }],
    ['move out by node route', 'POST', `/api/nodes/${id}/move`, { destination: w.space }],
    ['rename', 'POST', `/api/pages/${id}/rename`, { title: 'Hijacked' }],
    ['change the slug', 'POST', `/api/pages/${id}/slug`, { slug: 'hijacked' }],
    ['grant', 'PUT', `/api/nodes/${id}/grants/user/${w.users.viewer.id}`, { role: 'editor' }],
    ['revoke', 'DELETE', `/api/nodes/${id}/grants/user/${w.users.grantee.id}`],
    ['restrict', 'PUT', `/api/nodes/${id}/restriction`],
    ['unrestrict', 'DELETE', `/api/nodes/${id}/restriction`],
    ['publish', 'PUT', `/api/nodes/${id}/publication`],
    ['unpublish', 'DELETE', `/api/nodes/${id}/publication`],
    ['share link', 'POST', `/api/nodes/${id}/share-links`, {}],
  ];

  /** Every command on a folder node, by the node routes, and the page routes handed a folder id. */
  const folderTries = (id: string): Try[] => [
    ['delete by node route', 'DELETE', `/api/nodes/${id}`],
    ['move by node route', 'POST', `/api/nodes/${id}/move`, { destination: w.space }],
    ['grant', 'PUT', `/api/nodes/${id}/grants/user/${w.users.viewer.id}`, { role: 'editor' }],
    ['revoke', 'DELETE', `/api/nodes/${id}/grants/user/${w.users.grantee.id}`],
    ['restrict', 'PUT', `/api/nodes/${id}/restriction`],
    ['unrestrict', 'DELETE', `/api/nodes/${id}/restriction`],
    ['publish', 'PUT', `/api/nodes/${id}/publication`],
    ['share link', 'POST', `/api/nodes/${id}/share-links`, {}],
  ];

  const folderPageRouteTries = (id: string): Try[] => [
    ['delete by page route', 'DELETE', `/api/pages/${id}`],
    ['move by page route', 'POST', `/api/pages/${id}/move`, { toParentPath: '' }],
    ['rename by page route', 'POST', `/api/pages/${id}/rename`, { title: 'Hijacked' }],
  ];

  it.each(REFUSED)('%s: every command on a .agent page, in .agent or below it, is 404 and changes nothing', async (who) => {
    const before = await w.snapshot();

    for (const id of [w.ids.rules, w.ids.deep]) {
      for (const [name, method, url, payload] of pageTries(id)) {
        const res = await w.call(who, method as 'GET', url, payload);
        expect(res.status, `${who} ${name} ${url}: ${res.text.slice(0, 100)}`).toBe(404);
      }
    }

    expect(await w.snapshot()).toBe(before);
  });

  it.each(REFUSED)('%s: every command on the .agent folder and on a subfolder is 404, by node routes and by page routes, and changes nothing', async (who) => {
    const before = await w.snapshot();
    const f = await w.folderIds();

    for (const id of [f.agent, f.sub]) {
      for (const [name, method, url, payload] of folderTries(id)) {
        const res = await w.call(who, method as 'GET', url, payload);
        expect(res.status, `${who} ${name} ${url}`).toBe(404);
      }

      for (const [name, method, url, payload] of folderPageRouteTries(id)) {
        const res = await w.call(who, method as 'GET', url, payload);
        expect([400, 404], `${who} ${name} ${url}`).toContain(res.status);
      }
    }

    expect(await w.snapshot()).toBe(before);
  });

  describe('a share link an administrator made on a .agent page', () => {
    it.each(['editor', 'viewer', 'spaceAdminToken', 'editorToken'] as const)('cannot be revoked by %s, and keeps working', async (who) => {
      const link = (await w.call('spaceAdmin', 'POST', `/api/nodes/${w.ids.deep}/share-links`, {})).json().token as string;
      const res = await w.call(who, 'DELETE', `/api/share-links/${link}`);
      expect(res.status, who).toBeGreaterThanOrEqual(400);
      const shared = await w.app.inject({ method: 'GET', url: `/share/${link}.md` });
      expect(shared.statusCode, `the link still works after ${who} tried`).toBe(200);
      expect(shared.body).toContain(`${w.body}deep`);
    });
  });

  it('the instance admin without a role in the space gains no write power over .agent: refused, nothing changes', async () => {
    const before = await w.snapshot();

    for (const id of [w.ids.rules, w.ids.deep]) {
      for (const [name, method, url, payload] of pageTries(id)) {
        const res = await w.call('instanceAdmin', method as 'GET', url, payload);
        expect(res.status, `instanceAdmin ${name}`).toBeGreaterThanOrEqual(400);
        expect(res.status, `instanceAdmin ${name}`).toBeLessThan(500);
      }
    }

    expect(await w.snapshot()).toBe(before);
  });

  describe('the space admin may do all of it (the positive control)', () => {
    const ok = async (who: Who, method: string, url: string, payload: Record<string, unknown> | undefined, status: number | number[]) => {
      const res = await w.call(who, method as 'GET', url, payload);
      expect([status].flat(), `${method} ${url}: ${res.text.slice(0, 120)}`).toContain(res.status);

      return res;
    };

    it('rename, re-slug, move out and back, grant and revoke, restrict and unrestrict, publish and unpublish, share, edit', async () => {
      const id = await w.put('.agent/admin-ops.md', '# Admin ops\n\nBefore.\n');
      await ok('spaceAdmin', 'POST', `/api/pages/${id}/rename`, { title: 'Admin ops renamed' }, 200);
      await ok('spaceAdmin', 'POST', `/api/pages/${id}/slug`, { slug: 'admin-ops-slug' }, 200);
      await ok('spaceAdmin', 'PUT', `/api/pages/${id}`, { markdown: '# Admin ops renamed\n\nAfter.\n' }, 200);
      await ok('spaceAdmin', 'PUT', `/api/nodes/${id}/grants/user/${w.users.viewer.id}`, { role: 'viewer' }, 200);
      await ok('spaceAdmin', 'DELETE', `/api/nodes/${id}/grants/user/${w.users.viewer.id}`, undefined, 200);
      await ok('spaceAdmin', 'PUT', `/api/nodes/${id}/restriction`, undefined, 200);
      await ok('spaceAdmin', 'DELETE', `/api/nodes/${id}/restriction`, undefined, 200);
      await ok('spaceAdmin', 'PUT', `/api/nodes/${id}/publication`, undefined, 200);
      await ok('spaceAdmin', 'DELETE', `/api/nodes/${id}/publication`, undefined, 200);
      await ok('spaceAdmin', 'POST', `/api/nodes/${id}/share-links`, {}, 201);
      await ok('spaceAdmin', 'POST', `/api/pages/${id}/move`, { toParentPath: 'notes' }, 200);
      await ok('spaceAdmin', 'POST', `/api/pages/${id}/move`, { toParentPath: '.agent' }, 200);
      const page = (await ok('spaceAdmin', 'GET', `/api/pages/${id}`, undefined, 200)).json();
      expect(page.path).toBe('.agent/admin-ops-slug.md');
      expect(page.markdown).toContain('After.');
    });

    it('delete a page and a whole subfolder, by both routes', async () => {
      const gone = await w.put('.agent/admin-gone.md', '# Gone\n');
      await ok('spaceAdmin', 'DELETE', `/api/pages/${gone}`, undefined, 200);
      await ok('spaceAdmin', 'GET', `/api/pages/${gone}`, undefined, 404);
      await w.put('.agent/doomed/one.md', '# One\n');
      const folder = await w.idOf('.agent/doomed');
      await ok('spaceAdmin', 'DELETE', `/api/nodes/${folder}`, undefined, 200);
      expect(await w.snapshot()).not.toContain('.agent/doomed');
    });
  });
});
