/**
 * `.agent/**` read contract, share links, export and copy. A share link that names a `.agent` page opens that
 * page (the link is the permission); a link on a parent page, with its children, never carries a `.agent` page
 * along, and a link on a `.agent` page opens only that page. Exporting or copying the space root as anyone below
 * an administrator leaves the `.agent` pages out. Real PostgreSQL and the real HTTP routes:
 * `DATABASE_URL=… npx vitest run server/agentHiddenShare.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { ADMINS, useAgentWorld } from './agentHidden.fixture.js';
import { createShareLink } from './shares.js';
import * as storage from './fixture.js';

describe('.agent read contract: share links, export, copy (real PG)', () => {
  const w = useAgentWorld();

  const anonymous = async (url: string) => {
    const res = await w.app.inject({ method: 'GET', url });

    return { status: res.statusCode, text: res.body, json: () => res.json() };
  };

  const shareOf = async (pageId: string) => (await createShareLink(pageId, w.users.spaceAdmin.id, 'view', 'http://sotai.test')).url.split('/share/')[1];

  /** A second space whose `.agent.md` page is the parent of the `.agent` folder, and whose rules page has a child page. */
  async function parentSpace() {
    const stamp = Date.now();
    const space = (await storage.createSpace(`Agent Parent ${stamp}`, w.users.spaceAdmin.id)).slug;
    await storage.setMembership(space, w.users.spaceAdmin.id, 'admin');
    await storage.setMembership(space, w.users.editor.id, 'editor');
    const { textPage } = await import('./content/fixture.js');

    const ids = {
      parent: await textPage(space, '.agent.md', `# Agent parent ${stamp}\n\nThe page of the folder below it.\n`),
      rules: await textPage(space, '.agent/rules.md', `# Parent rules ${stamp}\n\nrulesbody${stamp}\n`),
      child: await textPage(space, '.agent/rules/child.md', `# Rules child ${stamp}\n\nchildbody${stamp}\n`),
    };

    return { space, stamp, ids };
  }

  it('a link that names the .agent page opens it for anyone holding the link, and the node API accepts the link', async () => {
    const token = await shareOf(w.ids.rules);
    const shared = await anonymous(`/api/share/${token}`);
    expect(shared.status, shared.text.slice(0, 200)).toBe(200);
    expect(shared.text).toContain(w.body);
    expect((await anonymous(`/share/${token}.md`)).text).toContain(w.body);
    expect((await w.app.inject({ method: 'GET', url: `/api/nodes/${w.ids.rules}?share=${token}` })).statusCode).toBe(200);
    // The link grants this page only: the page below it is still hidden.
    expect((await anonymous(`/api/share/${token}?page=${w.ids.deep}`)).status).toBe(404);
  });

  it('a link on a parent page with its children does not carry the .agent pages: not in the markdown, not in the children, not by id', async () => {
    const { space, stamp, ids } = await parentSpace();

    try {
      const token = await shareOf(ids.parent);
      const markdown = await anonymous(`/share/${token}.md`);
      expect(markdown.status).toBe(200);
      expect(markdown.text).toContain(`Agent parent ${stamp}`); // the control: the link works
      expect(markdown.text).not.toContain(`rulesbody${stamp}`);
      expect(markdown.text).not.toContain(`childbody${stamp}`);
      const payload = await anonymous(`/api/share/${token}`);
      expect(payload.status).toBe(200);
      expect(payload.text).not.toContain(ids.rules);
      expect(payload.text).not.toContain(`rulesbody${stamp}`);

      for (const id of [ids.rules, ids.child]) expect((await anonymous(`/api/share/${token}?page=${id}`)).status, id).toBe(404);
    } finally {
      await import('./db/testSchema.js').then((m) => m.deleteTestSpace(space));
    }
  });

  it('a link on a .agent page that has child pages opens that page only, not its children', async () => {
    const { space, stamp, ids } = await parentSpace();

    try {
      const token = await shareOf(ids.rules);
      const markdown = await anonymous(`/share/${token}.md`);
      expect(markdown.text).toContain(`rulesbody${stamp}`);
      expect(markdown.text).not.toContain(`childbody${stamp}`);
      expect((await anonymous(`/api/share/${token}?page=${ids.child}`)).status).toBe(404);
      expect((await anonymous(`/api/share/${token}`)).text).not.toContain(`childbody${stamp}`);
    } finally {
      await import('./db/testSchema.js').then((m) => m.deleteTestSpace(space));
    }
  });

  // The only page whose children are the `.agent` pages is `.agent.md`, the page of the folder below it.
  describe('export and copy of the page that has the .agent folder as its children', () => {
    it.each(ADMINS)('control: %s gets the .agent pages in the export', async (who) => {
      const { space, stamp, ids } = await parentSpace();

      try {
        const res = await w.call(who, 'GET', `/api/pages/${ids.parent}/export.md?children=1`);
        expect(res.status, res.text.slice(0, 200)).toBe(200);
        expect(res.text).toContain(`rulesbody${stamp}`);
      } finally {
        await import('./db/testSchema.js').then((m) => m.deleteTestSpace(space));
      }
    });

    it('an editor and an administrator\'s token get the page and none of the .agent pages below it', async () => {
      const { space, stamp, ids } = await parentSpace();

      try {
        for (const who of ['editor', 'spaceAdminToken'] as const) {
          const res = await w.call(who, 'GET', `/api/pages/${ids.parent}/export.md?children=1`);
          expect(res.status, who).toBe(200);
          expect(res.text, who).toContain(`Agent parent ${stamp}`);
          expect(res.text, who).not.toContain(`rulesbody${stamp}`);
          expect(res.text, who).not.toContain(`childbody${stamp}`);
        }
      } finally {
        await import('./db/testSchema.js').then((m) => m.deleteTestSpace(space));
      }
    });

    it('an editor copying that page with its children copies the page and no .agent page', async () => {
      const { space, stamp, ids } = await parentSpace();

      try {
        const res = await w.call('editor', 'POST', `/api/pages/${ids.parent}/copy`, { toSpace: space, toParentPath: 'copied-by-editor', includeChildren: true });
        expect(res.status, res.text.slice(0, 200)).toBe(201);
        const tree = (await w.call('spaceAdmin', 'GET', `/api/spaces/${space}/tree`)).json().tree as Array<{ path: string; children: unknown[] }>;
        const paths: string[] = [];
        const walk = (nodes: Array<{ path: string; children: unknown[] }>) => nodes.forEach((n) => { paths.push(n.path); walk(n.children as typeof nodes); });
        walk(tree);
        const copied = paths.filter((path) => path.startsWith('copied-by-editor'));
        expect(copied.some((path) => path.endsWith('.md')), 'the control: the page itself was copied').toBe(true);
        expect(copied.filter((path) => path.includes('rules') || path.includes('child'))).toEqual([]);
      } finally {
        await import('./db/testSchema.js').then((m) => m.deleteTestSpace(space));
      }
    });

    it('an editor may not copy anything into .agent', async () => {
      const res = await w.call('editor', 'POST', `/api/pages/${w.ids.guide}/copy`, { toSpace: w.space, toParentPath: '.agent', includeChildren: false });
      expect(res.status).toBe(403);
    });
  });
});
