/**
 * Embedded notes and public wikilinks (wave 2, Obsidian), real PG + real files:
 * GET /api/pages/:id/embed (whole page / heading section / ^block, depth, ACL),
 * GET /api/public/spaces/:slug/pages/:id/embed and /links, and `linkPath` in
 * GET /api/pages/:id/meta. The slicing rules themselves are also pinned
 * without a database (sliceEmbedFragment).
 *
 * This file holds the authenticated embed route; the public site routes are in
 * embedPublicSite.test.ts, the pure slicing in embedSlice.test.ts and the fixture in
 * embed.testApp.ts.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { EmbedPayload, User } from '../shared/contracts.js';
import * as session from './auth/session.js';
import * as pageAccess from './fixture.js';
import * as storage from './fixture.js';
import { sessionCookieFor } from './auth/testSessions.js';
import { setUpEmbedFixture, tearDownEmbedFixture, type EmbedFixture } from './embed.testApp.js';

const SECTIONS = `# Doc

Top text.

## My Heading

Body of mine.

### Sub Heading

Nested text.

## Other

Other body.

## My Heading

Second mine.
`;

const BLOCKS = `# Blocks

A plain paragraph ^para1

Mixed case paragraph ^Mixed-Id

- item one ^item1
  - nested child
  - nested two
- item two

| a | b |
|---|---|
| 1 | 2 |

^tbl

> quote one
> quote two

^qid

![[pic.png]]^img1

- parent
    - deep ^deep1
        - deeper
`;

describe('embedded notes and public wikilinks (real PG)', () => {
  let teardownSchema: () => Promise<void>;
  let owner: User;
  let editor: User;
  let granted: User;
  let outsider: User;
  let spaces: string[];
  let app: FastifyInstance;
  let publicApp: FastifyInstance;
  let newSpace: EmbedFixture['newSpace'];

  beforeAll(async () => {
    ({ teardownSchema, owner, editor, granted, outsider, spaces, app, publicApp, newSpace } = await setUpEmbedFixture());
  });
  afterAll(async () => {
    await tearDownEmbedFixture({ app, publicApp, spaces, teardownSchema });
  });

  const cookie = async (user: User) => ({ cookie: await sessionCookieFor(user.id) });

  const get = async (url: string, headers: Record<string, string> = {}) => {
    const res = await app.inject({ method: 'GET', url, headers });

    return { status: res.statusCode, body: res.json() as any };
  };

  const frag = (f: string) => `fragment=${encodeURIComponent(f)}`;

  describe('GET /api/pages/:id/embed', () => {
    let s: Awaited<ReturnType<typeof newSpace>>;
    const ids: Record<string, string> = {};
    let ownerAuth: Record<string, string>;
    let editorAuth: Record<string, string>;
    let grantedAuth: Record<string, string>;
    let outsiderAuth: Record<string, string>;

    beforeAll(async () => {
      s = await newSpace('Embed ACL');
      await s.put('whole.md', '# Whole\n\nIntro line.\n\nSecond paragraph.\n');
      await s.put('sections.md', SECTIONS);
      await s.put('blocks.md', BLOCKS);
      await s.put('restricted.md', '# Restricted\n\nOnly the granted.\n');
      await s.put('.agent/rules.md', '# Rules\n\nAdmins only.\n');
      await s.put('Folder/Note.md', '# Note\n\n## Head\n\nHead text.\n');
      await s.put('links.md', '# Links\n\nSee [[Folder/Note#Head|alias]], [[Restricted]] and [md](whole.md#whole).\n');

      for (const rel of ['whole.md', 'sections.md', 'blocks.md', 'restricted.md', '.agent/rules.md', 'Folder/Note.md', 'links.md']) ids[rel] = await s.id(rel);
      ids.table = (await storage.createPage({ space: s.slug, parentPath: '', title: 'A table', kind: 'table' })).id;
      ids.board = (await storage.createPage({ space: s.slug, parentPath: '', title: 'A board', kind: 'board' })).id;
      await pageAccess.setAccess(owner, (await storage.getEntry(ids['.agent/rules.md']))!, 'restricted', []);
      await pageAccess.setAccess(owner, (await storage.getEntry(ids['restricted.md']))!, 'restricted', [{ userId: granted.id, role: 'viewer' }]);
      ownerAuth = await cookie(owner);
      editorAuth = await cookie(editor);
      grantedAuth = await cookie(granted);
      outsiderAuth = await cookie(outsider);
    });

    it('no fragment: the whole page body, with the page identity', async () => {
      const res = await get(`/api/pages/${ids['whole.md']}/embed`, editorAuth);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ id: ids['whole.md'], space: s.slug, path: 'whole.md', title: 'Whole', markdown: '# Whole\n\nIntro line.\n\nSecond paragraph.\n' });
      // a blank fragment is no fragment
      expect((await get(`/api/pages/${ids['whole.md']}/embed?fragment=`, editorAuth)).body.markdown).toBe('# Whole\n\nIntro line.\n\nSecond paragraph.\n');
    });

    it('a heading: its section up to the next heading of the same or a higher level, nested headings included', async () => {
      const section = '## My Heading\n\nBody of mine.\n\n### Sub Heading\n\nNested text.';

      for (const f of ['my-heading', 'My Heading', '#My Heading', 'My%20Heading', 'Doc#My Heading']) {
        const res = await get(`/api/pages/${ids['sections.md']}/embed?${frag(f)}`, editorAuth);
        expect(res.status, f).toBe(200);
        expect(res.body.markdown, f).toBe(section);
      }

      // the second heading with the same text has the outline's `-2` slug
      expect((await get(`/api/pages/${ids['sections.md']}/embed?${frag('my-heading-2')}`, editorAuth)).body.markdown).toBe('## My Heading\n\nSecond mine.');
      // a deeper heading stops at the next heading of ANY smaller-or-equal depth
      expect((await get(`/api/pages/${ids['sections.md']}/embed?${frag('Sub Heading')}`, editorAuth)).body.markdown).toBe('### Sub Heading\n\nNested text.');
      expect((await get(`/api/pages/${ids['sections.md']}/embed?${frag('other')}`, editorAuth)).body.markdown).toBe('## Other\n\nOther body.');
      // the top heading is the whole page
      expect((await get(`/api/pages/${ids['sections.md']}/embed?${frag('doc')}`, editorAuth)).body.markdown).toBe(SECTIONS.trimEnd());
    });

    it('a block: a paragraph, a list item with its children, or the block above an id that stands alone; the id is not in the text', async () => {
      const block = async (f: string) => (await get(`/api/pages/${ids['blocks.md']}/embed?${frag(f)}`, editorAuth)).body.markdown;
      expect(await block('^para1')).toBe('A plain paragraph');
      expect(await block('^Mixed-Id')).toBe('Mixed case paragraph');
      expect(await block('^mixed-id')).toBe('Mixed case paragraph');
      expect(await block('^item1')).toBe('- item one\n  - nested child\n  - nested two');
      expect(await block('^tbl')).toBe('| a | b |\n|---|---|\n| 1 | 2 |');
      expect(await block('^qid')).toBe('> quote one\n> quote two');
      expect(await block('^img1')).toBe('![[pic.png]]');
      // a nested list item comes back at the left edge, its children relative to it
      expect(await block('^deep1')).toBe('- deep\n    - deeper');
    });

    it('a fragment the page does not have is 404 `fragment not found`', async () => {
      for (const f of ['no-such-heading', '^nope', '^', '#']) {
        const res = await get(`/api/pages/${ids['sections.md']}/embed?${frag(f)}`, editorAuth);
        expect(res.status, f).toBe(404);
        expect(res.body, f).toEqual({ error: 'fragment not found' });
      }
    });

    it('depth: absent or 1..3 is fine, above 3 / zero / not a number is 400', async () => {
      for (const d of ['', '1', '2', '3']) {
        expect((await get(`/api/pages/${ids['whole.md']}/embed?depth=${d}`, editorAuth)).status, `depth=${d}`).toBe(200);
      }

      const over = await get(`/api/pages/${ids['whole.md']}/embed?depth=4`, editorAuth);
      expect(over.status).toBe(400);
      expect(over.body).toEqual({ error: 'embed depth limit exceeded' });

      for (const d of ['0', 'abc', '-1', '1.5', '2x']) {
        expect((await get(`/api/pages/${ids['whole.md']}/embed?depth=${d}`, editorAuth)).status, `depth=${d}`).toBe(400);
      }
    });

    it('only documents embed', async () => {
      for (const id of [ids.table, ids.board]) {
        const res = await get(`/api/pages/${id}/embed`, editorAuth);
        expect(res.status).toBe(400);
        expect(res.body).toEqual({ error: 'only documents can be embedded' });
      }
    });

    it('ACL: the same gate as reading the page - no session 401, no access 403, a restricted page for its granted people only, `.agent` for admins only, a missing page 404', async () => {
      expect((await get(`/api/pages/${ids['whole.md']}/embed`)).status).toBe(401);
      expect((await get(`/api/pages/${ids['whole.md']}/embed`, outsiderAuth)).status).toBe(404);
      expect((await get(`/api/pages/${ids['whole.md']}/embed`, grantedAuth)).status).toBe(200);

      const closed = `/api/pages/${ids['restricted.md']}/embed`;
      expect((await get(closed, editorAuth)).status).toBe(404);
      expect((await get(closed, outsiderAuth)).status).toBe(404);
      const allowed = await get(closed, grantedAuth);
      expect(allowed.status).toBe(200);
      expect(allowed.body.markdown).toBe('# Restricted\n\nOnly the granted.\n');
      expect((await get(closed, ownerAuth)).status).toBe(200);

      const agent = `/api/pages/${ids['.agent/rules.md']}/embed`;
      expect((await get(agent, editorAuth)).status).toBe(404);
      expect((await get(agent, grantedAuth)).status).toBe(404);
      expect((await get(agent, ownerAuth)).status).toBe(200);

      expect((await get('/api/pages/01ARZ3NDEKTSV4RRFFQ69G5FAV/embed', ownerAuth)).status).toBe(404);
    });

    it('/meta carries linkPath - the target as written, without fragment and alias - also for a target the caller cannot read', async () => {
      const links = (await get(`/api/pages/${ids['links.md']}/meta`, editorAuth)).body.links as any[];
      expect(links.find((l) => l.fragment === 'Head')).toMatchObject({ linkPath: 'Folder/Note', syntax: 'wikilink', displayText: 'alias', targetPageId: ids['Folder/Note.md'] });
      expect(links.find((l) => l.linkPath === 'Restricted')).toMatchObject({ kind: 'unresolved', targetPageId: null });
      expect(links.find((l) => l.syntax === 'md')).toMatchObject({ linkPath: 'whole.md', fragment: 'whole' });
      // the owner sees the restricted target resolved, with the same linkPath
      const ownerLinks = (await get(`/api/pages/${ids['links.md']}/meta`, ownerAuth)).body.links as any[];
      expect(ownerLinks.find((l) => l.linkPath === 'Restricted')).toMatchObject({ kind: 'page', targetPageId: ids['restricted.md'] });
    });
  });

});
