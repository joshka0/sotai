/**
 * Round 23 (EXPORT), Stage 1 — HTTP-level tests for the two markdown routes,
 * driven through `app.inject()` against a real PostgreSQL test schema.
 *
 * This is the first Fastify harness in server/**: every other server test
 * calls module functions directly, which is fine for logic but cannot check
 * the four things DEV-PLAN names for this round as HTTP facts —
 * "markdown is served with the right content-type; a revoked token → 404/410;
 * an edit token does not write through this route; links are absolute". The app built
 * below mirrors server/index.ts's own scope structure (public routes outside
 * the requireSession hook, protected routes inside it) because that
 * structure IS the thing under test for `/share/:token.md`.
 *
 * This file holds the /share/:token.md routes; the owner's page export routes and the
 * print route are in pageExportRoutes.test.ts, the fixture in routes.testApp.ts.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as shares from '../shares.js';
import * as storage from '../fixture.js';
import { shareGrantsPage } from './shareScope.js';
import { PUBLIC_URL, setUpExportFixture, tearDownExportFixture } from './routes.testApp.js';

describe('R23 export — HTTP routes (real PG, fastify inject)', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let space: string;
  let userId: string;

  let root: storage.PageIndexEntry;
  let child: storage.PageIndexEntry;
  let outsider: storage.PageIndexEntry;

  let originalPublicUrl: string | undefined;

  beforeAll(async () => {
    ({ teardownSchema, app, originalPublicUrl, space, userId, root, child, outsider } = await setUpExportFixture());
  });

  afterAll(async () => {
    await tearDownExportFixture({ app, originalPublicUrl, space, teardownSchema });
  });

  // -------------------------------------------------------------------------
  // GET /share/:token.md — the agent link
  // -------------------------------------------------------------------------

  describe('GET /share/:token.md', () => {
    it('serves raw markdown with the right content-type, noindex, and NO frontmatter', async () => {
      const link = await shares.createShareLink(root.id, userId, 'view', 'http://ignored.test');
      const token = link.url.split('/share/')[1];

      const res = await app.inject({ method: 'GET', url: `/share/${token}.md` });

      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toBe('text/markdown; charset=utf-8');
      expect(res.headers['x-robots-tag']).toBe('noindex');
      expect(res.body).toContain('# Manual');
      expect(res.body).toContain('Root text.');
      expect(res.body.startsWith('---')).toBe(false);
      // The ShareLinkInfo the UI copies points at exactly this URL.
      expect(link.mdUrl).toBe(`${PUBLIC_URL}/share/${token}.md`);

      await shares.revokeShare(link.id, userId);
    });

    it('rewrites links and images to absolute URLs, carrying the token so an agent can actually fetch them', async () => {
      const link = await shares.createShareLink(root.id, userId, 'view', 'http://ignored.test');
      const token = link.url.split('/share/')[1];

      const res = await app.inject({ method: 'GET', url: `/share/${token}.md` });
      expect(res.body).toContain(`![pic](${PUBLIC_URL}/files/${space}/assets/pic.png?share=${token})`);
      expect(/\]\((?!https?:|mailto:|#)/.test(res.body)).toBe(false);

      await shares.revokeShare(link.id, userId);
    });

    it('a REVOKED token breaks the md link immediately (404, same as an unknown one)', async () => {
      const link = await shares.createShareLink(root.id, userId, 'view', 'http://ignored.test');
      const token = link.url.split('/share/')[1];

      expect((await app.inject({ method: 'GET', url: `/share/${token}.md` })).statusCode).toBe(200);
      await shares.revokeShare(link.id, userId);
      const after = await app.inject({ method: 'GET', url: `/share/${token}.md` });
      expect(after.statusCode).toBe(404);

      const unknown = await app.inject({ method: 'GET', url: '/share/deadbeefdeadbeefdeadbeefdeadbeef.md' });
      expect(unknown.statusCode).toBe(404);
      // Indistinguishable from a revoked one — no oracle for a prober.
      expect(unknown.body).toBe(after.body);
    });

    it('a VIEW token reads through this route but cannot write through it, and an edit link is refused (INTENT 39)', async () => {
      const before = await shares.listSharesForPage(root.id, 'http://ignored.test');
      await expect(shares.createShareLink(root.id, userId, 'edit' as never, 'http://ignored.test')).rejects.toMatchObject({ status: 400 });
      expect(await shares.listSharesForPage(root.id, 'http://ignored.test')).toEqual(before);
      const link = await shares.createShareLink(root.id, userId, 'view', 'http://ignored.test');
      const token = link.url.split('/share/')[1];

      const read = await app.inject({ method: 'GET', url: `/share/${token}.md` });
      expect(read.statusCode).toBe(200);
      expect(read.body).toContain('Root text.');

      for (const method of ['PUT', 'POST', 'PATCH', 'DELETE'] as const) {
        const res = await app.inject({ method, url: `/share/${token}.md`, payload: { markdown: '# Hacked\n' } });
        expect(res.statusCode).toBe(404); // no such route exists at all
      }

      // and the page is untouched
      expect(await storage.readFreshDocBody(root.id)).toContain('Root text.');

      await shares.revokeShare(link.id, userId);
    });

    it('reports page count and truncation state in headers', async () => {
      const link = await shares.createShareLink(root.id, userId, 'view', 'http://ignored.test');
      const token = link.url.split('/share/')[1];
      const res = await app.inject({ method: 'GET', url: `/share/${token}.md` });
      expect(res.headers['x-sotai-export-pages']).toBe('2');
      expect(res.headers['x-sotai-export-truncated']).toBe('false');
      await shares.revokeShare(link.id, userId);
    });
  });

  // -------------------------------------------------------------------------
  // includeChildren
  // -------------------------------------------------------------------------

  describe('includeChildren', () => {;;

    it('the flag persists on the token and comes back through listSharesForPage', async () => {
      const link = await shares.createShareLink(root.id, userId, 'view', 'http://ignored.test', true);
      const listed = await shares.listSharesForPage(root.id, 'http://ignored.test');
      expect(listed.find((s) => s.id === link.id)?.includeChildren).toBe(true);
      const resolved = await shares.resolveShareToken(link.url.split('/share/')[1]);
      expect(resolved?.includeChildren).toBe(true);
      await shares.revokeShare(link.id, userId);
    });

    it('shareGrantsPage — the predicate the /files/ hook can narrow onto — is index-based, not prefix-based', async () => {
      const withKids = await shares.createShareLink(root.id, userId, 'view', 'http://ignored.test', true);
      const withoutKids = await shares.createShareLink(root.id, userId, 'view', 'http://ignored.test', false);
      const tokenWith = withKids.url.split('/share/')[1];
      const tokenWithout = withoutKids.url.split('/share/')[1];

      expect(outsider.relPath.startsWith('manual')).toBe(true); // the prefix trap is live

      expect(await shareGrantsPage(tokenWith, root.id)).toBe(true);
      expect(await shareGrantsPage(tokenWith, child.id)).toBe(true);
      expect(await shareGrantsPage(tokenWith, outsider.id)).toBe(false);

      expect(await shareGrantsPage(tokenWithout, root.id)).toBe(true);
      expect(await shareGrantsPage(tokenWithout, child.id)).toBe(true);

      await shares.revokeShare(withKids.id, userId);
      expect(await shareGrantsPage(tokenWith, child.id)).toBe(false); // revocation is instant here too
      await shares.revokeShare(withoutKids.id, userId);
    });

    it("a child page's own asset URL is served under the subtree share with the token attached", async () => {
      const link = await shares.createShareLink(root.id, userId, 'view', 'http://ignored.test', true);
      const token = link.url.split('/share/')[1];
      const res = await app.inject({ method: 'GET', url: `/share/${token}.md` });
      // The child's relative image resolves against the CHILD's directory and
      // comes back absolute + share-scoped, so `curl`ing it works.
      expect(res.body).toContain(`${PUBLIC_URL}/files/${space}/manual/sub.png?share=${token}`);
      await shares.revokeShare(link.id, userId);
    });
  });



});
