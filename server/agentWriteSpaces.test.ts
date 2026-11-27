/**
 * `.agent/**` write contract, space deletion, deletion by node id, and invitations. A space administrator deletes a
 * whole space, with or without `.agent` content. Anyone else cannot, and learns nothing about `.agent` from the
 * refusal. A non-administrator who deletes a `.agent` page or folder by node id gets 404. A person invited with a grant
 * on a `.agent` node signs in, and the grant gives no read. Real PostgreSQL and the real HTTP routes:
 * `DATABASE_URL=… npx vitest run server/agentWriteSpaces.test.ts`.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { sessionHeadersFor } from './auth/testSessions.js';
import * as authStore from './auth/store.js';
import { runWithSignupState } from './auth/signupState.js';
import { admit } from './authorization/admission.js';
import * as authz from './authorization/store.js';
import { textPage } from './content/fixture.js';
import { deleteTestSpace } from './db/testSchema.js';
import { claimInviteForEmail } from './invites.js';
import { useAgentWorld, type Who } from './agentHidden.fixture.js';
import * as storage from './fixture.js';

describe('.agent write contract: spaces, node deletion, invitations (real PG)', () => {
  const w = useAgentWorld();
  const spaces: string[] = [];
  afterAll(async () => {
    for (const s of spaces) await deleteTestSpace(s).catch(() => undefined);
  });

  /** A space with the given pages; the space admin manages it, the editor and the viewer are members. */
  async function spaceWith(label: string, files: string[]) {
    const stamp = Date.now() + Math.floor(Math.random() * 1000);
    const space = (await storage.createSpace(`Agent ${label} ${stamp}`, w.users.spaceAdmin.id)).slug;
    spaces.push(space);
    await storage.setMembership(space, w.users.spaceAdmin.id, 'admin');
    await storage.setMembership(space, w.users.editor.id, 'editor');
    await storage.setMembership(space, w.users.viewer.id, 'viewer');
    const ids: Record<string, string> = {};

    for (const f of files) ids[f] = await textPage(space, f, `# ${f} ${stamp}\n\nbody of ${f}\n`);

    return { space, ids };
  }

  const WITH_AGENT = {
    'rules plus the owner page': ['.agent.md', '.agent/rules.md', '.agent/rules/child.md', 'ordinary.md'],
    'rules only': ['.agent/rules.md', 'ordinary.md'],
    'no .agent at all': ['ordinary.md', 'notes/a.md'],
  };

  describe('deleting a whole space', () => {
    it.each(Object.entries(WITH_AGENT))('the space admin deletes a space (%s): the space and its pages are gone', async (label, files) => {
      const { space, ids } = await spaceWith(label, files);
      const res = await w.call('spaceAdmin', 'DELETE', `/api/nodes/${space}`);
      expect(res.status, res.text.slice(0, 160)).toBe(200);
      expect((await w.call('spaceAdmin', 'GET', `/api/nodes/${space}`)).status).toBe(404);

      for (const id of Object.values(ids)) expect((await w.call('spaceAdmin', 'GET', `/api/pages/${id}`)).status, 'a page of the deleted space').toBe(404);
    });

    // The answer to a person who holds Delete on pages but not Manage on the space is 403 "forbidden". It was exactly
    // that at 9bc7d181, before any .agent write rule, and must not depend on what the space holds.
    it.each(['editor', 'viewer'] as const)(
      '%s, who does not manage the space, is refused the same way with or without .agent inside, and nothing is deleted',
      async (who) => {
        const answers: string[] = [];

        for (const [label, files] of Object.entries(WITH_AGENT)) {
          const { space, ids } = await spaceWith(label, files);
          const res = await w.call(who, 'DELETE', `/api/nodes/${space}`);
          answers.push(`${res.status} ${res.text}`);

          for (const id of Object.values(ids))
            expect((await w.call('spaceAdmin', 'GET', `/api/pages/${id}`)).status, `${who} deleted nothing (${label})`).toBe(200);
        }

        expect(answers, 'one answer for all three spaces: a refusal must not reveal that .agent exists').toEqual(Array(3).fill(answers[2]));
        expect(answers[2]).toBe('403 {"error":"forbidden"}');
      },
    );
  });

  describe('deleting by node id', () => {
    const NON_ADMINS: Who[] = ['editor', 'viewer', 'grantee', 'spaceAdminToken', 'editorToken', 'instanceAdminToken'];
    it.each(NON_ADMINS)('%s: DELETE /api/nodes on a .agent page or folder answers 404, not 403, and nothing changes', async (who) => {
      const { agent, sub } = await w.folderIds();
      const before = await w.snapshot();
      const absent = await w.call(who, 'DELETE', '/api/nodes/00000000-0000-4000-8000-000000000000');

      for (const [what, id] of [
        ['rules page', w.ids.rules],
        ['deep page', w.ids.deep],
        ['.agent folder', agent],
        ['.agent/sub folder', sub],
      ]) {
        const res = await w.call(who, 'DELETE', `/api/nodes/${id}`);
        expect(res.status, `${who} ${what}: ${res.text.slice(0, 120)}`).toBe(404);
        expect(res.text, `${who} ${what}: the same body as for a node that does not exist`).toBe(absent.text);
      }

      expect(await w.snapshot()).toBe(before);
    });

    it('controls: an editor deletes an ordinary page by node id, and the space admin deletes a .agent page and a .agent folder', async () => {
      const ordinary = await w.put(`notes/disposable-${Date.now()}.md`, '# Disposable\n');
      expect((await w.call('editor', 'DELETE', `/api/nodes/${ordinary}`)).status).toBe(200);
      const page = await w.put(`.agent/disposable-${Date.now()}.md`, '# Disposable agent page\n');
      expect((await w.call('spaceAdmin', 'DELETE', `/api/nodes/${page}`)).status).toBe(200);
      expect((await w.call('spaceAdmin', 'GET', `/api/pages/${page}`)).status).toBe(404);
      const stamp = Date.now();
      await w.put(`.agent/disposable-dir-${stamp}/inner.md`, '# Inner\n');
      const folder = await w.idOf(`.agent/disposable-dir-${stamp}`);
      expect((await w.call('spaceAdmin', 'DELETE', `/api/nodes/${folder}`)).status).toBe(200);
      expect((await w.call('spaceAdmin', 'GET', `/api/nodes/${folder}`)).status).toBe(404);
    });
  });

  describe('a person invited by an administrator with a grant on a .agent node', () => {
    it('signs in, reads what the ordinary grant opens, and gets nothing of .agent from the .agent grant', async () => {
      const stamp = Date.now();
      // The inviter is an instance admin (the invite route needs it) who also manages the space (a grant needs it).
      const inviter = await storage.createUser({ email: `inviter-${stamp}@agent-hidden.local`, name: 'Inviter', isAdmin: true, username: `inviter${stamp}` });
      await storage.setMembership(w.space, inviter.id, 'admin');
      const email = `invitee-${stamp}@agent-hidden.local`;

      const created = await w.app.inject({
        method: 'POST',
        url: '/api/invites',
        payload: {
          email,
          grants: [
            { node: w.ids.guide, role: 'viewer' },
            { node: w.ids.rules, role: 'viewer' },
          ],
        },
        headers: await sessionHeadersFor(inviter.id),
      });

      expect(created.statusCode, created.body.slice(0, 200)).toBe(201);
      const token = (created.json().url as string).split('/invite/')[1];

      // What the accept route does after Better Auth creates the user row: claim the invitation, then admit the user.
      const claimed = await claimInviteForEmail(token, email);
      expect(claimed, 'the invitation is claimable').toBeDefined();
      const row = await authStore.createUser({ email, name: 'Invitee', isAdmin: false, username: `invitee${stamp}` });
      const grant = { via: 'invite' as const, email, inviteId: claimed!.id, isAdmin: false, inviter: claimed!.inviter, grants: claimed!.grants };
      await expect(authz.transaction(() => runWithSignupState({ grant }, () => admit({ id: row.id, email })))).resolves.toBe(row.id);

      const cookie = await sessionHeadersFor(row.id);

      const get = async (url: string) => {
        const r = await w.app.inject({ method: 'GET', url, headers: { ...cookie } });

        return { status: r.statusCode, text: r.body };
      };

      // The invitee exists as a user: the ordinary grant opens the guide page.
      const guide = await get(`/api/pages/${w.ids.guide}`);
      expect(guide.status, guide.text.slice(0, 160)).toBe(200);

      // The grant on the .agent node was written (the admin sees it), and it opens nothing.
      const grants = await w.call('spaceAdmin', 'GET', `/api/nodes/${w.ids.rules}/grants`);
      expect(grants.text, 'the invitation grant is on the .agent node').toContain(row.id);

      for (const url of [
        `/api/pages/${w.ids.rules}`,
        `/api/nodes/${w.ids.rules}`,
        `/api/nodes/${w.ids.rules}/grants`,
        `/api/pages/${w.ids.deep}`,
        `/api/pages/${w.ids.rules}/history`,
      ]) {
        const res = await get(url);
        expect(res.status, url).toBe(404);
        expect(res.text, url).not.toContain(w.body);
      }

      const tree = await get(`/api/spaces/${w.space}/tree`);
      expect(tree.text, 'the tree shows no .agent node').not.toContain('.agent');
      const found = await get(`/api/search?q=${encodeURIComponent(w.body)}`);
      expect(found.text, 'search finds no .agent text').not.toContain(w.ids.rules);
      expect(found.text, 'nor its body, tag or property').not.toContain(`${w.body}deep`);
      // Nor can the invitee write there.
      expect(
        (await w.app.inject({ method: 'PUT', url: `/api/pages/${w.ids.rules}`, headers: { ...cookie }, payload: { markdown: '# Taken over\n' } })).statusCode,
      ).toBeGreaterThanOrEqual(400);
      expect((await w.call('spaceAdmin', 'GET', `/api/pages/${w.ids.rules}`)).text).toContain(w.body);
    });
  });
});
