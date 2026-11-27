/**
 * Embedded notes and public wikilinks (wave 2, Obsidian), real PG + real files, the
 * public site: GET /api/public/spaces/:slug/pages/:id/embed and /links for anonymous
 * readers. The authenticated embed route is in embed.test.ts; the fixture is in
 * embed.testApp.ts.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PublicPageLinks, User } from '../shared/contracts.js';
import * as authStore from './fixture.js';
import * as pageAccess from './fixture.js';
import * as storage from './fixture.js';
import { setUpEmbedFixture, tearDownEmbedFixture, type EmbedFixture } from './embed.testApp.js';

describe('embedded notes and public wikilinks (real PG)', () => {
  let teardownSchema: () => Promise<void>;
  let owner: User;
  let spaces: string[];
  let app: FastifyInstance;
  let publicApp: FastifyInstance;
  let newSpace: EmbedFixture['newSpace'];

  beforeAll(async () => {
    ({ teardownSchema, owner, spaces, app, publicApp, newSpace } = await setUpEmbedFixture());
  });
  afterAll(async () => {
    await tearDownEmbedFixture({ app, publicApp, spaces, teardownSchema });
  });

  const getPublic = async (url: string) => {
    const res = await publicApp.inject({ method: 'GET', url });

    return { status: res.statusCode, body: res.json() as any };
  };

  const frag = (f: string) => `fragment=${encodeURIComponent(f)}`;

  describe('public site: /embed and /links', () => {
    let pub: Awaited<ReturnType<typeof newSpace>>;
    let other: Awaited<ReturnType<typeof newSpace>>;
    let priv: Awaited<ReturnType<typeof newSpace>>;
    const ids: Record<string, string> = {};

    beforeAll(async () => {
      pub = await newSpace('Embed Pub');
      other = await newSpace('Embed Other');
      priv = await newSpace('Embed Priv');
      await pub.put('index.md', '# Home\n\nWelcome.\n');
      await pub.put('open.md', '# Open\n\n## Part\n\nPart text ^pb\n\n## After\n\nAfter text.\n');
      await pub.put('closed.md', '# Closed\n\nClosed text.\n');
      await pub.put('page.md', '# Page\n\nLinks: [[Open#Part]], [[Closed]], [[Ghost]] and ![[Open#^pb]].\n');
      await pub.put('.agent/rules.md', '# Rules\n\nAgent text.\n');
      await pub.put('_templates/tpl.md', '# Template\n\nTemplate text.\n');
      await other.put('elsewhere.md', '# Elsewhere\n\nOther space.\n');
      await priv.put('hidden.md', '# Hidden\n\nPrivate space.\n');

      for (const rel of ['index.md', 'open.md', 'closed.md', 'page.md', '.agent/rules.md', '_templates/tpl.md']) ids[rel] = await pub.id(rel);
      ids.elsewhere = await other.id('elsewhere.md');
      ids.hidden = await priv.id('hidden.md');
      ids.table = (await storage.createPage({ space: pub.slug, parentPath: '', title: 'Pub table', kind: 'table' })).id;
      await pageAccess.setAccess(owner, (await storage.getEntry(ids['closed.md']))!, 'restricted', []);
      await authStore.setSpaceVisibility(pub.slug, 'public');
      await authStore.setSpaceVisibility(other.slug, 'public');
    });

    it('anonymous: a public page embeds whole, as a heading section and as a block', async () => {
      const whole = await getPublic(`/api/public/spaces/${pub.slug}/pages/${ids['open.md']}/embed`);
      expect(whole.status).toBe(200);
      expect(whole.body).toEqual({ id: ids['open.md'], space: pub.slug, path: 'open.md', title: 'Open', markdown: '# Open\n\n## Part\n\nPart text ^pb\n\n## After\n\nAfter text.\n' });
      const section = await getPublic(`/api/public/spaces/${pub.slug}/pages/${ids['open.md']}/embed?${frag('Part')}&depth=2`);
      expect(section.status).toBe(200);
      expect(section.body.markdown).toBe('## Part\n\nPart text ^pb');
      expect((await getPublic(`/api/public/spaces/${pub.slug}/pages/${ids['open.md']}/embed?${frag('^pb')}`)).body.markdown).toBe('Part text');
      const missing = await getPublic(`/api/public/spaces/${pub.slug}/pages/${ids['open.md']}/embed?${frag('nope')}`);
      expect(missing).toEqual({ status: 404, body: { error: 'fragment not found' } });
      expect((await getPublic(`/api/public/spaces/${pub.slug}/pages/${ids['open.md']}/embed?depth=4`)).status).toBe(400);
      expect((await getPublic(`/api/public/spaces/${pub.slug}/pages/${ids.table}/embed`)).status).toBe(400); // a public table is not a document
    });

    it('everything that is not a public page of THIS space answers the same 404 `page not found`', async () => {
      const closedIds = [ids['closed.md'], ids['.agent/rules.md'], ids['_templates/tpl.md'], ids.elsewhere, ids.hidden, 'dir:Folder', '01ARZ3NDEKTSV4RRFFQ69G5FAV'];

      for (const id of closedIds) {
        for (const tail of ['embed', 'links']) {
          expect(await getPublic(`/api/public/spaces/${pub.slug}/pages/${encodeURIComponent(id)}/${tail}`), `${id} ${tail}`).toEqual({ status: 404, body: { error: 'page not found' } });
        }
      }
    });

    it('a space that is not public is 404 `space not found`, for both routes', async () => {
      for (const slug of [priv.slug, 'no-such-space']) {
        for (const tail of ['embed', 'links']) {
          expect(await getPublic(`/api/public/spaces/${slug}/pages/${ids.hidden}/${tail}`), `${slug} ${tail}`).toEqual({ status: 404, body: { error: 'space not found' } });
        }
      }
    });

    it('/links: wikilinks to public pages are resolved, to a restricted page or nothing are unresolved; the payload is only `links`', async () => {
      const res = await getPublic(`/api/public/spaces/${pub.slug}/pages/${ids['page.md']}/links`);
      expect(res.status).toBe(200);
      expect(Object.keys(res.body)).toEqual(['links']);
      const links = (res.body as PublicPageLinks).links;
      expect(links.map((l) => l.linkPath)).toEqual(['Open', 'Closed', 'Ghost', 'Open']);
      expect(links[0]).toMatchObject({ syntax: 'wikilink', kind: 'page', targetPageId: ids['open.md'], fragment: 'Part', fragmentKind: 'heading', fragmentResolved: true });
      expect(links[1]).toMatchObject({ syntax: 'wikilink', kind: 'unresolved', targetPageId: null, fragmentResolved: null });
      expect(links[2]).toMatchObject({ kind: 'unresolved', targetPageId: null });
      expect(links[3]).toMatchObject({ syntax: 'embed', kind: 'page', targetPageId: ids['open.md'], fragment: '^pb', fragmentKind: 'block', fragmentResolved: true });
      // the restricted page's id does not appear anywhere in the response
      expect(JSON.stringify(res.body)).not.toContain(ids['closed.md']);
      // a page without links
      expect((await getPublic(`/api/public/spaces/${pub.slug}/pages/${ids['index.md']}/links`)).body).toEqual({ links: [] });
    });

    it('a page that becomes restricted stops embedding anonymously', async () => {
      const entry = (await storage.getEntry(ids['open.md']))!;
      await pageAccess.setAccess(owner, entry, 'restricted', []);

      try {
        expect((await getPublic(`/api/public/spaces/${pub.slug}/pages/${ids['open.md']}/embed`)).status).toBe(404);
        const links = (await getPublic(`/api/public/spaces/${pub.slug}/pages/${ids['page.md']}/links`)).body as PublicPageLinks;
        expect(links.links.find((l) => l.linkPath === 'Open')).toMatchObject({ kind: 'unresolved', targetPageId: null });
      } finally {
        await pageAccess.setAccess(owner, entry, 'space', []);
      }

      expect((await getPublic(`/api/public/spaces/${pub.slug}/pages/${ids['open.md']}/embed`)).status).toBe(200);
    });
  });
});
