/**
 * `.agent/**` read contract, page routes. A page under the space-root `.agent` folder is readable only by someone
 * who administers the space (an instance admin, or Manage on the space) acting as themselves. Every page read
 * route answers 404 to everyone else (as for a page that is not there), whatever the page's own grants say, and
 * an administrator's API token does not count as an administrator. Real PostgreSQL and the real HTTP routes:
 * `DATABASE_URL=… npx vitest run server/agentHiddenPages.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { ADMINS, NOT_ADMINS, useAgentWorld } from './agentHidden.fixture.js';

const READ_ROUTES: Array<[string, (id: string) => string]> = [
  ['page', (id) => `/api/pages/${id}`],
  ['meta', (id) => `/api/pages/${id}/meta`],
  ['history', (id) => `/api/pages/${id}/history`],
  ['revision', (id) => `/api/pages/${id}/history/1`],
  ['embed', (id) => `/api/pages/${id}/embed`],
  ['subtree', (id) => `/api/pages/${id}/subtree`],
  ['my-role', (id) => `/api/pages/${id}/my-role`],
  ['backlinks', (id) => `/api/pages/${id}/backlinks`],
  ['graph', (id) => `/api/pages/${id}/graph`],
  ['comment threads', (id) => `/api/pages/${id}/comment-threads`],
  ['properties', (id) => `/api/pages/${id}/properties`],
  ['markdown export', (id) => `/api/pages/${id}/export.md`],
  ['yaml export', (id) => `/api/pages/${id}/export.yaml`],
];

describe('.agent read contract: page routes (real PG)', () => {
  const w = useAgentWorld();

  describe.each(READ_ROUTES)('%s', (_name, route) => {
    it.each(ADMINS)('is open to %s', async (who) => {
      const res = await w.call(who, 'GET', route(w.ids.rules));
      expect(res.status, res.text.slice(0, 200)).toBe(200);
    });

    it.each(NOT_ADMINS)('answers %s as for a page that is not there, and says nothing of the page', async (who) => {
      const res = await w.call(who, 'GET', route(w.ids.rules));
      expect(res.status).toBe(404);
      expect(res.text).not.toContain(w.body);
      expect(res.text).not.toContain(w.title);
    });
  });

  it('resolve by path: an administrator finds the page; everyone else gets 404, also for a page of the folder below it', async () => {
    for (const who of ADMINS) {
      const res = await w.call(who, 'GET', `/api/resolve?space=${w.space}&path=${encodeURIComponent('.agent/rules.md')}`);
      expect(res.status, who).toBe(200);
      expect(res.json().id).toBe(w.ids.rules);
    }

    for (const who of NOT_ADMINS) {
      for (const path of ['.agent/rules.md', '.agent/sub/deep.md', '.agent/rules']) {
        const res = await w.call(who, 'GET', `/api/resolve?space=${w.space}&path=${encodeURIComponent(path)}`);
        expect(res.status, `${who} ${path}`).toBe(404);
        expect(res.text).not.toContain(w.ids.rules);
      }
    }
  });

  it('a page of the folder below .agent is hidden the same way', async () => {
    expect((await w.call('spaceAdmin', 'GET', `/api/pages/${w.ids.deep}`)).status).toBe(200);

    for (const who of NOT_ADMINS) expect((await w.call(who, 'GET', `/api/pages/${w.ids.deep}`)).status, who).toBe(404);
  });

  it('commenting: an administrator may start a thread on the page; no one else can, and no thread is left behind', async () => {
    for (const who of NOT_ADMINS) {
      const res = await w.call(who, 'POST', `/api/pages/${w.ids.rules}/comment-threads`, { body: 'peeking' });
      expect(res.status, who).toBe(404);
    }

    const posted = await w.call('spaceAdmin', 'POST', `/api/pages/${w.ids.rules}/comment-threads`, { body: 'admin note' });
    expect(posted.status, posted.text.slice(0, 200)).toBe(201);
    const listed = await w.call('instanceAdmin', 'GET', `/api/pages/${w.ids.rules}/comment-threads`);
    expect(listed.text).toContain('admin note');
    expect(listed.text).not.toContain('peeking');
  });

  it('writes: nobody below administrator can edit the page, whatever their role in the space', async () => {
    for (const who of ['editor', 'spaceAdminToken'] as const) {
      const res = await w.call(who, 'PUT', `/api/pages/${w.ids.rules}`, { markdown: '# Rewritten\n\nBy someone who may not.\n' });
      expect([403, 404], who).toContain(res.status);
    }

    expect((await w.call('spaceAdmin', 'GET', `/api/pages/${w.ids.rules}`)).text).toContain(w.body);
  });

  describe('the deeper-path negative control: notes/.agent/x.md is an ordinary page', () => {
    it.each(['editor', 'viewer', 'spaceAdminToken'] as const)('%s reads it on every route', async (who) => {
      for (const [name, route] of READ_ROUTES.filter(([n]) => !['markdown export', 'yaml export'].includes(n))) {
        const res = await w.call(who, 'GET', route(w.ids.deeper));
        expect(res.status, `${who} ${name}`).toBe(200);
      }

      const resolved = await w.call(who, 'GET', `/api/resolve?space=${w.space}&path=${encodeURIComponent('notes/.agent/x.md')}`);
      expect(resolved.status).toBe(200);
    });
  });

  it('the control that the routes work: an editor reads the guide page that links to the rules', async () => {
    for (const [name, route] of READ_ROUTES.filter(([n]) => !['markdown export', 'yaml export'].includes(n))) {
      expect((await w.call('editor', 'GET', route(w.ids.guide))).status, name).toBe(200);
    }
  });
});
