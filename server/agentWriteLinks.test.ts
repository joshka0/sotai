/**
 * `.agent/**` write contract, revoking a share link. A link names its page, so revoking it is a change to that page:
 * only an administrator acting as themselves may revoke a link on a `.agent` page or on the owner page `.agent.md`.
 * Anyone else gets 404 (the link is as good as absent to them) and the link keeps working. Ordinary links behave as
 * before. Real PostgreSQL and the real HTTP routes: `DATABASE_URL=… npx vitest run server/agentWriteLinks.test.ts`.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { textPage } from './content/fixture.js';
import { deleteTestSpace } from './db/testSchema.js';
import { useAgentWorld, type Who } from './agentHidden.fixture.js';
import * as storage from './fixture.js';

const REFUSED: Who[] = ['editor', 'viewer', 'spaceAdminToken', 'editorToken', 'instanceAdminToken'];

describe('.agent write contract: revoking a share link (real PG)', () => {
  const w = useAgentWorld();
  const spaces: string[] = [];
  const anonymous = (url: string) => w.app.inject({ method: 'GET', url });
  const linkOn = async (pageId: string) => (await w.call('spaceAdmin', 'POST', `/api/nodes/${pageId}/share-links`, {})).json().token as string;
  const revoke = (who: Who, link: string) => w.call(who, 'DELETE', `/api/share-links/${link}`);

  /** A space whose `.agent.md` owns `.agent/rules.md` and `.agent/rules/child.md`; the editor and the viewer are members. */
  async function ownerSpace() {
    const stamp = Date.now() + Math.floor(Math.random() * 1000);
    const space = (await storage.createSpace(`Agent Links ${stamp}`, w.users.spaceAdmin.id)).slug;
    spaces.push(space);
    await storage.setMembership(space, w.users.spaceAdmin.id, 'admin');
    await storage.setMembership(space, w.users.editor.id, 'editor');
    await storage.setMembership(space, w.users.viewer.id, 'viewer');

    const ids = {
      owner: await textPage(space, '.agent.md', `# Links owner ${stamp}\n\nownerbody${stamp}\n`),
      rules: await textPage(space, '.agent/rules.md', `# Links rules ${stamp}\n\nrulesbody${stamp}\n`),
      child: await textPage(space, '.agent/rules/child.md', `# Links child ${stamp}\n\nchildbody${stamp}\n`),
      ordinary: await textPage(space, 'ordinary.md', `# Links ordinary ${stamp}\n\nordinarybody${stamp}\n`),
    };

    return { space, ids, stamp };
  }

  afterAll(async () => { for (const s of spaces) await deleteTestSpace(s).catch(() => undefined); });

  describe('a link on a page under .agent', () => {
    it.each(REFUSED)('%s: revoking it answers 404, like a link that does not exist, and the link keeps working', async (who) => {
      const link = await linkOn(w.ids.deep);
      const before = await w.snapshot();
      const res = await revoke(who, link);
      const absent = await revoke(who, 'no-such-link-0000');
      expect(res.status, `${who}: ${res.text.slice(0, 120)}`).toBe(404);
      expect(res.text, 'the answer must not tell a hidden link from a missing one').toBe(absent.text);
      expect(await w.snapshot(), 'nothing changed').toBe(before);
      const shared = await anonymous(`/share/${link}.md`);
      expect(shared.statusCode, `the link still works after ${who} tried`).toBe(200);
      expect(shared.body).toContain(`${w.body}deep`);
      expect((await anonymous(`/api/share/${link}`)).statusCode).toBe(200);
    });

    it('the space admin revokes it, and the link stops working', async () => {
      const link = await linkOn(w.ids.deep);
      expect((await anonymous(`/share/${link}.md`)).statusCode).toBe(200);
      const res = await revoke('spaceAdmin', link);
      expect(res.status, res.text.slice(0, 120)).toBe(200);
      expect((await anonymous(`/share/${link}.md`)).statusCode).toBe(404);
      expect((await anonymous(`/api/share/${link}`)).statusCode).toBe(404);
    });

    it('a refused attempt does not hide the link from its creator: the space admin still lists and then revokes it', async () => {
      const link = await linkOn(w.ids.rules);
      expect((await revoke('editor', link)).status).toBe(404);
      const listed = await w.call('spaceAdmin', 'GET', `/api/pages/${w.ids.rules}/shares`);
      expect(listed.text, 'the admin still sees the link').toContain(link.slice(0, 8));
      expect((await revoke('spaceAdmin', link)).status).toBe(200);
      expect((await anonymous(`/share/${link}.md`)).statusCode).toBe(404);
    });
  });

  describe('a link on the owner page .agent.md', () => {
    // The owner page is ordinary content to read (agentWriteOwner.test.ts), so its links are ordinary links: a person
    // who does not hold Share is refused with 403, and a Manage holder acting through a token may revoke, as on any page.
    // What the contract adds is that the link never carries the .agent pages below it.
    it.each(['editor', 'viewer', 'editorToken'] as const)('%s: is refused as on any ordinary page (403), and the link keeps working with no .agent child in it', async (who) => {
      const { ids, stamp } = await ownerSpace();
      const link = await linkOn(ids.owner);
      const res = await revoke(who, link);
      expect(res.status, `${who}: ${res.text.slice(0, 120)}`).toBe(403);
      const shared = await anonymous(`/share/${link}.md`);
      expect(shared.statusCode, `the link still works after ${who} tried`).toBe(200);
      expect(shared.body).toContain(`ownerbody${stamp}`);

      for (const marker of [`rulesbody${stamp}`, `childbody${stamp}`, ids.rules, ids.child]) {
        expect(shared.body, 'a parent link carries no .agent child').not.toContain(marker);
      }

      const api = await anonymous(`/api/share/${link}`);
      expect(api.statusCode).toBe(200);

      for (const marker of [`rulesbody${stamp}`, `childbody${stamp}`, ids.rules, ids.child]) expect(api.body).not.toContain(marker);
      expect((await anonymous(`/api/share/${link}?page=${ids.rules}`)).statusCode).toBe(404);
      expect((await anonymous(`/api/share/${link}?page=${ids.child}`)).statusCode).toBe(404);
    });

    it('a space admin token revokes it, as on an ordinary page', async () => {
      const { ids } = await ownerSpace();
      const link = await linkOn(ids.owner);
      expect((await revoke('spaceAdminToken', link)).status).toBe(200);
      expect((await anonymous(`/share/${link}.md`)).statusCode).toBe(404);
    });

    it('the space admin revokes it, and the link stops working', async () => {
      const { ids } = await ownerSpace();
      const link = await linkOn(ids.owner);
      const res = await revoke('spaceAdmin', link);
      expect(res.status, res.text.slice(0, 120)).toBe(200);
      expect((await anonymous(`/share/${link}.md`)).statusCode).toBe(404);
    });
  });

  describe('controls: ordinary links behave as before', () => {
    it('the creator revokes a link to an ordinary page, and the link stops working', async () => {
      const { ids, stamp } = await ownerSpace();
      const link = await linkOn(ids.ordinary);
      const served = await anonymous(`/share/${link}.md`);
      expect(served.statusCode).toBe(200);
      expect(served.body).toContain(`ordinarybody${stamp}`);
      const res = await revoke('spaceAdmin', link);
      expect(res.status, res.text.slice(0, 120)).toBe(200);
      expect((await anonymous(`/share/${link}.md`)).statusCode).toBe(404);
    });

    it('a space admin token revokes an ordinary link, and an editor who does not hold Share is refused with 403', async () => {
      const { ids } = await ownerSpace();
      const kept = await linkOn(ids.ordinary);
      const refused = await revoke('editor', kept);
      expect(refused.status, refused.text.slice(0, 120)).toBe(403);
      expect((await anonymous(`/share/${kept}.md`)).statusCode, 'the refused revoke changed nothing').toBe(200);
      const res = await revoke('spaceAdminToken', kept);
      expect(res.status, res.text.slice(0, 120)).toBe(200);
      expect((await anonymous(`/share/${kept}.md`)).statusCode).toBe(404);
    });

    it('the link of a deleted page: it no longer serves, and revoking it answers 404 to everyone', async () => {
      const { ids } = await ownerSpace();
      const link = await linkOn(ids.ordinary);
      expect((await w.call('spaceAdmin', 'DELETE', `/api/pages/${ids.ordinary}`)).status).toBe(200);
      expect((await anonymous(`/share/${link}.md`)).statusCode).toBe(404);

      for (const who of ['editor', 'spaceAdminToken', 'spaceAdmin'] as const) {
        const res = await revoke(who, link);
        expect(res.status, `${who}: ${res.text.slice(0, 120)}`).toBe(404);
      }
    });

    it('revoking a link that never existed answers 404', async () => {
      expect((await revoke('spaceAdmin', 'no-such-link-0000')).status).toBe(404);
    });
  });
});
