/**
 * `.agent/**` read contract, lists and the link graph: the tree (no page and no folder), the page count, the
 * space graph and the graph and backlinks around a visible page that links to a hidden one, orphans, unresolved
 * links, tags, property types and bases. Only an administrator acting as themselves sees the pages in any of them
 * (a token of an administrator does not count). Real PostgreSQL and the real HTTP routes:
 * `DATABASE_URL=… npx vitest run server/agentHiddenLists.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { ADMINS, useAgentWorld, type Who } from './agentHidden.fixture.js';

/** The readers who have a role in the space and so get answers from its list routes. */
const MEMBERS: Who[] = ['editor', 'viewer', 'spaceAdminToken', 'editorToken'];

/** No role in the space: its routes answer 404 (an instance admin's token has no admin read either). */
const STRANGERS: Who[] = ['grantee', 'instanceAdminToken'];

describe('.agent read contract: lists and the link graph (real PG)', () => {
  const w = useAgentWorld();
  const get = (who: Who, url: string) => w.call(who, 'GET', url);

  it('tree: an administrator sees the folder and its pages; everyone else sees neither', async () => {
    for (const who of ADMINS) {
      const text = (await get(who, `/api/spaces/${w.space}/tree`)).text;
      expect(text, who).toContain('.agent/rules.md');
      expect(text, who).toContain(w.title);
    }

    for (const who of MEMBERS) {
      const res = await get(who, `/api/spaces/${w.space}/tree`);
      expect(res.status, who).toBe(200);
      expect(res.text, who).not.toContain('"path":".agent');
      expect(res.text, who).not.toContain(w.title);
      expect(res.text, who).toContain('notes/.agent/x.md'); // the deeper path is an ordinary folder
    }
  });

  it('page count and rules indicator: members see the count of pages they can open and that rules exist, never the folder', async () => {
    const count = async (who: Who) => (await get(who, '/api/spaces')).json().spaces.find((s: { slug: string }) => s.slug === w.space);
    const admin = await count('spaceAdmin');
    expect(admin.agentRules).toEqual({ used: true, pages: 2, path: '.agent' });

    for (const who of MEMBERS) {
      const space = await count(who);
      expect(space.pageCount, who).toBe(admin.pageCount - 2);
      expect(space.agentRules, who).toEqual({ used: true, pages: 2 }); // only the count: no path to open
    }
  });

  it('space graph: the pages and the edges to them are there for an administrator only', async () => {
    for (const who of ADMINS) {
      const graph = (await get(who, `/api/spaces/${w.space}/graph`)).json();
      expect(graph.nodes.map((n: { id: string }) => n.id), who).toEqual(expect.arrayContaining([w.ids.rules, w.ids.deep]));
      expect(JSON.stringify(graph.edges), who).toContain(w.ids.rules);
    }

    for (const who of MEMBERS) {
      const res = await get(who, `/api/spaces/${w.space}/graph`);
      expect(res.status, who).toBe(200);
      expect(res.text, who).not.toContain(w.ids.rules);
      expect(res.text, who).not.toContain(w.ids.deep);
      expect(res.text, who).not.toContain(w.title);
    }
  });

  it('a visible page that links to a hidden one: its graph and its backlinks show the hidden page to an administrator only, in both directions', async () => {
    // guide.md links to .agent/rules.md, and .agent/rules.md links back to guide.md.
    for (const who of ADMINS) {
      expect((await get(who, `/api/pages/${w.ids.guide}/graph`)).text, who).toContain(w.ids.rules);
      expect((await get(who, `/api/pages/${w.ids.guide}/backlinks`)).text, who).toContain(w.ids.rules);
    }

    for (const who of MEMBERS) {
      for (const route of ['graph', 'backlinks']) {
        const res = await get(who, `/api/pages/${w.ids.guide}/${route}`);
        expect(res.status, `${who} ${route}`).toBe(200);
        expect(res.text, `${who} ${route}`).not.toContain(w.ids.rules);
        expect(res.text, `${who} ${route}`).not.toContain('.agent/rules.md');
        expect(res.text, `${who} ${route}`).not.toContain(w.title);
      }
    }
  });

  it('orphans: a page of .agent is listed for no one', async () => {
    for (const who of [...ADMINS, ...MEMBERS]) {
      const res = await get(who, `/api/spaces/${w.space}/orphans`);
      expect(res.status, who).toBe(200);
      expect(res.text, who).not.toContain(w.ids.rules);
      expect(res.text, who).not.toContain(w.ids.deep);
    }
  });

  it('unresolved links: the broken link in a rules page is listed for an administrator and for no one else', async () => {
    for (const who of ADMINS) expect((await get(who, `/api/spaces/${w.space}/unresolved-links`)).text, who).toContain('Missing Agent Target');

    for (const who of MEMBERS) {
      const res = await get(who, `/api/spaces/${w.space}/unresolved-links`);
      expect(res.status, who).toBe(200);
      expect(res.text, who).not.toContain('Missing Agent Target');
      // A visible page's own link to a hidden page may be listed as unresolved; a hidden page is never the source.
      const sources = res.json().links.map((l: { sourceId: string }) => l.sourceId);
      expect(sources, who).not.toContain(w.ids.rules);
      expect(sources, who).not.toContain(w.ids.deep);
    }
  });

  it('tags: a tag only a rules page carries is listed, with its pages, for an administrator and for no one else', async () => {
    for (const who of ADMINS) {
      expect((await get(who, `/api/spaces/${w.space}/tags`)).text, who).toContain(w.tag);
      expect((await get(who, `/api/spaces/${w.space}/tags/${encodeURIComponent(w.tag)}/pages`)).text, who).toContain(w.ids.rules);
    }

    for (const who of MEMBERS) {
      const list = await get(who, `/api/spaces/${w.space}/tags`);
      expect(list.status, who).toBe(200);
      expect(list.text, who).not.toContain(w.tag);
      const pages = await get(who, `/api/spaces/${w.space}/tags/${encodeURIComponent(w.tag)}/pages`);
      expect(pages.text, who).not.toContain(w.ids.rules);
    }
  });

  it('property types: a property only a rules page uses is known to an administrator and to no one else', async () => {
    for (const who of ADMINS) expect((await get(who, `/api/spaces/${w.space}/property-types`)).text, who).toContain(w.prop);

    for (const who of MEMBERS) {
      const res = await get(who, `/api/spaces/${w.space}/property-types`);
      expect(res.status, who).toBe(200);
      expect(res.text, who).not.toContain(w.prop);
    }
  });

  it('bases: a base over the whole space has the rules pages among its rows for an administrator only', async () => {
    for (const who of ADMINS) {
      const rows = (await get(who, `/api/pages/${w.ids.base}/base`)).json().rows.map((r: { id: string }) => r.id);
      expect(rows, who).toEqual(expect.arrayContaining([w.ids.rules, w.ids.deep, w.ids.guide]));
    }

    for (const who of MEMBERS) {
      const res = await get(who, `/api/pages/${w.ids.base}/base`);
      expect(res.status, who).toBe(200);
      const rows = res.json().rows.map((r: { id: string }) => r.id);
      expect(rows, who).toEqual(expect.arrayContaining([w.ids.guide, w.ids.deeper]));
      expect(rows, who).not.toContain(w.ids.rules);
      expect(rows, who).not.toContain(w.ids.deep);
    }
  });

  it.each(STRANGERS)('%s, with no role in the space, gets no list of it at all', async (who) => {
    for (const route of ['tree', 'graph', 'orphans', 'unresolved-links', 'tags', 'property-types']) {
      const res = await get(who, `/api/spaces/${w.space}/${route}`);
      expect(res.status, route).toBe(404);
      expect(res.text, route).not.toContain(w.title);
    }

    expect((await get(who, '/api/spaces')).json().spaces).toEqual([]);
  });
});
