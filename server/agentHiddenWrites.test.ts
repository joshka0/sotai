/**
 * `.agent/**` contract, notifications and moves. A comment on a `.agent` page that mentions someone notifies only
 * people who administer the space; moving a page into `.agent` hides it from everyone below an administrator,
 * moving it out shows it again, and an editor can neither move a page into the folder nor rename or move one in
 * it. The deeper `notes/.agent/` is not special. Real PostgreSQL and the real HTTP routes:
 * `DATABASE_URL=… npx vitest run server/agentHiddenWrites.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { useAgentWorld } from './agentHidden.fixture.js';
import * as storage from './fixture.js';

describe('.agent contract: notifications, rename and move (real PG)', () => {
  const w = useAgentWorld();
  const handle = (who: 'editor' | 'viewer' | 'spaceAdmin') => `@${w.users[who].username}`;
  const notices = async (who: 'editor' | 'viewer' | 'spaceAdmin') => (await w.call(who, 'GET', '/api/notifications')).text;

  it('a mention in a comment on a .agent page reaches another administrator and nobody below that, while the same mention on an ordinary page reaches the editor', async () => {
    const second = await storage.createUser({ email: `second-admin-${Date.now()}@agent-hidden.local`, name: 'Second admin', isAdmin: false, username: `secondadmin${Date.now()}` });
    await storage.setMembership(w.space, second.id, 'admin');
    const mention = `${handle('editor')} ${handle('viewer')} @${second.username} please look`;

    const posted = await w.call('spaceAdmin', 'POST', `/api/pages/${w.ids.rules}/comment-threads`, { body: `Rules question ${mention}` });
    expect(posted.status, posted.text.slice(0, 200)).toBe(201);
    const ordinary = await w.call('spaceAdmin', 'POST', `/api/pages/${w.ids.guide}/comment-threads`, { body: `Guide question ${mention}` });
    expect(ordinary.status).toBe(201);

    const secondFeed = (await w.app.inject({ method: 'GET', url: '/api/notifications', headers: await (await import('./auth/testSessions.js')).sessionHeadersFor(second.id) })).body;
    expect(secondFeed, 'the other administrator hears of the comment on the rules page').toContain(w.ids.rules);

    for (const who of ['editor', 'viewer'] as const) {
      const feed = await notices(who);
      expect(feed, `${who} hears of the ordinary page`).toContain(w.ids.guide);
      expect(feed, `${who} must not hear of the rules page`).not.toContain(w.ids.rules);
      expect(feed, who).not.toContain('Rules question');
    }
  });

  it('an editor cannot rename, move, duplicate or re-slug a .agent page: 404, nothing changes', async () => {
    for (const [url, payload] of [
      [`/api/pages/${w.ids.rules}/rename`, { title: 'Hijacked' }],
      [`/api/pages/${w.ids.rules}/move`, { toParentPath: '' }],
      [`/api/pages/${w.ids.rules}/duplicate`, {}],
      [`/api/pages/${w.ids.rules}/slug`, { slug: 'hijacked' }],
    ] as const) {
      const res = await w.call('editor', 'POST', url, payload as Record<string, unknown>);
      expect(res.status, url).toBe(404);
    }

    const page = (await w.call('spaceAdmin', 'GET', `/api/pages/${w.ids.rules}`)).json();
    expect(page.path).toBe('.agent/rules.md');
    expect(page.title).toContain(w.title);
  });

  it('an editor cannot move a page into .agent (403), but may move one into notes/.agent', async () => {
    const mine = await w.put('editor-page.md', '# Editor page\n\nMine.\n');
    expect((await w.call('editor', 'POST', `/api/pages/${mine}/move`, { toParentPath: '.agent' })).status).toBe(403);
    expect((await w.call('editor', 'POST', `/api/pages/${mine}/move`, { toParentPath: '.agent/sub' })).status).toBe(403);
    expect((await w.call('editor', 'GET', `/api/pages/${mine}`)).json().path).toBe('editor-page.md');
    const moved = await w.call('editor', 'POST', `/api/pages/${mine}/move`, { toParentPath: 'notes/.agent' });
    expect(moved.status, moved.text.slice(0, 200)).toBe(200);
    expect((await w.call('editor', 'GET', `/api/pages/${mine}`)).json().path).toBe('notes/.agent/editor-page.md');
  });

  it('an administrator moves a page into .agent: the editor loses it at once; moved out again, the editor reads it again', async () => {
    const id = await w.put('moving-page.md', '# Moving page\n\nTravels.\n');
    expect((await w.call('editor', 'GET', `/api/pages/${id}`)).status).toBe(200);

    const into = await w.call('spaceAdmin', 'POST', `/api/pages/${id}/move`, { toParentPath: '.agent' });
    expect(into.status, into.text.slice(0, 200)).toBe(200);
    expect((await w.call('spaceAdmin', 'GET', `/api/pages/${id}`)).json().path).toBe('.agent/moving-page.md');

    for (const who of ['editor', 'viewer', 'spaceAdminToken'] as const) {
      expect((await w.call(who, 'GET', `/api/pages/${id}`)).status, who).toBe(404);
      expect((await w.call(who, 'GET', `/api/search?q=${encodeURIComponent('Moving page')}&space=${w.space}`)).text, who).not.toContain(id);
    }

    const out = await w.call('spaceAdmin', 'POST', `/api/pages/${id}/move`, { toParentPath: '' });
    expect(out.status, out.text.slice(0, 200)).toBe(200);
    expect((await w.call('editor', 'GET', `/api/pages/${id}`)).status).toBe(200);
  });

  it('an editor may not create a page in .agent (403), as for move and copy', async () => {
    const refused = await w.call('editor', 'POST', '/api/pages', { space: w.space, parentPath: '.agent', title: 'Sneaky rules', kind: 'doc' });
    expect(refused.status, refused.text.slice(0, 200)).toBe(403);
  });

  it('a page an administrator creates in .agent is hidden from the editor', async () => {
    const made = await w.call('spaceAdmin', 'POST', '/api/pages', { space: w.space, parentPath: '.agent', title: 'Admin rules', kind: 'doc' });
    expect(made.status, made.text.slice(0, 200)).toBe(201);
    expect((await w.call('editor', 'GET', `/api/pages/${made.json().id}`)).status).toBe(404);
    expect((await w.call('spaceAdmin', 'GET', `/api/pages/${made.json().id}`)).status).toBe(200);
  });
});
