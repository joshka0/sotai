/**
 * Round 23 (EXPORT) — HTTP-level tests for the owner's page export routes
 * (GET /api/pages/:id/export.md and export.yaml, the print route and its
 * short-lived ticket), driven through `app.inject()` against a real PostgreSQL
 * test schema. The /share/:token.md routes are in routes.test.ts; the app and the
 * fixture are in routes.testApp.ts.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as yaml from 'js-yaml';
import type { TableDoc } from '../../shared/contracts.js';
import { encodeScenePayload } from '../confluenceWhiteboard.js';
import * as shares from '../shares.js';
import * as storage from '../fixture.js';
import { PUBLIC_URL, setUpExportFixture, tearDownExportFixture } from './routes.testApp.js';

describe('R23 export — HTTP routes (real PG, fastify inject)', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let space: string;
  let sessionCookie: string;

  let root: storage.PageIndexEntry;
  let child: storage.PageIndexEntry;

  let originalPublicUrl: string | undefined;

  beforeAll(async () => {
    ({ teardownSchema, app, originalPublicUrl, space, sessionCookie, root, child } = await setUpExportFixture());
  });

  afterAll(async () => {
    await tearDownExportFixture({ app, originalPublicUrl, space, teardownSchema });
  });

  // -------------------------------------------------------------------------
  // GET /api/pages/:id/export.md
  // -------------------------------------------------------------------------

  describe('GET /api/pages/:id/export.md', () => {
    it('requires a session', async () => {
      const res = await app.inject({ method: 'GET', url: `/api/pages/${root.id}/export.md` });
      expect(res.statusCode).toBe(401);
    });

    it('serves text/markdown with a filename taken from the page slug', async () => {
      const res = await app.inject({ method: 'GET', url: `/api/pages/${root.id}/export.md`, headers: { cookie: sessionCookie } });
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toBe('text/markdown; charset=utf-8');
      expect(res.headers['content-disposition']).toContain('filename="manual.md"');
      expect(res.body).toContain('# Manual');
      expect(res.body).not.toContain('Child text.'); // no subtree unless asked
    });

    it('`?children=1` collates the subtree for an authenticated caller', async () => {
      const res = await app.inject({ method: 'GET', url: `/api/pages/${root.id}/export.md?children=1`, headers: { cookie: sessionCookie } });
      expect(res.statusCode).toBe(200);
      expect(res.body).toContain('Child text.');
      expect(res.headers['x-sotai-export-pages']).toBe('2');
    });

    it('404s for an unknown page id', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/pages/does-not-exist/export.md', headers: { cookie: sessionCookie } });
      expect(res.statusCode).toBe(404);
    });

  });

  // -------------------------------------------------------------------------
  // GET /api/pages/:id/export.yaml — owner follow-up
  // -------------------------------------------------------------------------

  describe('GET /api/pages/:id/export.yaml', () => {
    it('requires a session', async () => {
      const res = await app.inject({ method: 'GET', url: `/api/pages/${root.id}/export.yaml` });
      expect(res.statusCode).toBe(401);
    });

    it('a doc page: application/yaml, filename from the slug, and a title/url/body envelope', async () => {
      const res = await app.inject({ method: 'GET', url: `/api/pages/${root.id}/export.yaml`, headers: { cookie: sessionCookie } });
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toBe('application/yaml; charset=utf-8');
      expect(res.headers['content-disposition']).toContain('filename="manual.yaml"');

      const parsed = yaml.load(res.body) as Record<string, unknown>;
      expect(parsed.title).toBe('Manual');
      expect(parsed.url).toBe(`${PUBLIC_URL}/s/${space}/p/${root.id}`);
      expect(parsed.body).toContain('# Manual');
      expect(parsed.body).toContain(`${PUBLIC_URL}/files/${space}/`); // relative image rewritten absolute, same as export.md
      expect(parsed.pageCount).toBeUndefined(); // single page, not a collation
    });

    it('`?children=1` collates into ONE envelope naming pageCount, wrapping the same markdown export.md?children=1 would give', async () => {
      const res = await app.inject({ method: 'GET', url: `/api/pages/${root.id}/export.yaml?children=1`, headers: { cookie: sessionCookie } });
      expect(res.statusCode).toBe(200);
      const parsed = yaml.load(res.body) as Record<string, unknown>;
      expect(parsed.pageCount).toBe(2);
      expect(parsed.body).toContain('Child text.');
    });

    it('a board page: the structured scene (frames/nodes/edges), not a flat caption dump', async () => {
      const board = await storage.createPage({ space, parentPath: '', title: `Yaml Board ${Date.now()}`, kind: 'board' });

      const scene = {
        type: 'excalidraw',
        version: 2,
        source: 'test',
        elements: [{ id: 't1', type: 'text', x: 0, y: 0, width: 80, height: 20, text: 'hello board', originalText: 'hello board', frameId: null, isDeleted: false }],
        appState: {},
        files: {},
      };

      const payload = encodeScenePayload(scene as never);

      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20">' +
        '<metadata><!-- payload-type:application/vnd.excalidraw+json -->' +
        `<!-- payload-start -->${payload}<!-- payload-end --></metadata></svg>\n`;

      await storage.writeBoardSvg(board.id, svg, true);
      const entry = await storage.requireEntry(board.id);

      const res = await app.inject({ method: 'GET', url: `/api/pages/${board.id}/export.yaml`, headers: { cookie: sessionCookie } });
      expect(res.statusCode).toBe(200);
      const parsed = yaml.load(res.body) as Record<string, unknown>;
      expect(parsed.title).toBe(entry.title);
      expect(parsed.image).toBe(`${PUBLIC_URL}/files/${space}/${entry.relPath}`);
      expect(parsed.scene).toEqual({ nodes: [{ id: 'n1', type: 'text', text: 'hello board' }] });
      expect(parsed.body).toBeUndefined(); // board pages get the kind-specific shape, not the doc envelope

      await storage.deletePage(board.id);
    });

    it('a table page: delegates VERBATIM to the canonical table YAML (server/tables/service.ts exportTable)', async () => {
      const page = await storage.createPage({ space, parentPath: '', title: `Yaml Table ${Date.now()}`, kind: 'table' });

      const doc: TableDoc = {
        meta: { id: page.id, version: 1, rowIds: 'column' },
        head: '',
        tail: '',
        columns: [{ id: 'name', name: 'Name', type: 'text' }],
        views: [{ id: 'v1', name: 'All', columns: { hidden: [], order: ['name'], width: {} }, sort: [], filter: { op: 'and', rules: [] }, frozen: 0, rowHeight: 'short' }],
        rows: [{ id: 'r1', values: { name: 'Alpha' } }],
      };

      await storage.writeTableDoc(page.id, doc);

      const res = await app.inject({ method: 'GET', url: `/api/pages/${page.id}/export.yaml`, headers: { cookie: sessionCookie } });
      expect(res.statusCode).toBe(200);
      const parsed = yaml.load(res.body) as Record<string, unknown>;
      // The canonical table dump's own shape — NOT wrapped in a title/url/body envelope.
      expect(parsed).toHaveProperty('columns');
      expect(parsed).toHaveProperty('rows');
      expect((parsed.rows as { values: { name: string } }[])[0].values.name).toBe('Alpha');
      expect(parsed.title).toBeUndefined();
      expect(parsed.body).toBeUndefined();

      await storage.deletePage(page.id);
    });

    it('404s for an unknown page id', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/pages/does-not-exist/export.yaml', headers: { cookie: sessionCookie } });
      expect(res.statusCode).toBe(404);
    });
  });

  // -------------------------------------------------------------------------
  // print route + short-lived ticket
  // -------------------------------------------------------------------------

  describe('print route', () => {
    it('needs a session and returns the print HTML inline', async () => {
      expect((await app.inject({ method: 'GET', url: `/api/pages/${root.id}/print` })).statusCode).toBe(401);

      const res = await app.inject({ method: 'GET', url: `/api/pages/${root.id}/print`, headers: { cookie: sessionCookie } });
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
      expect(res.headers['x-robots-tag']).toBe('noindex');
      expect(res.body).toContain('<!doctype html>');
      expect(res.body).toContain('Root text.');
    });

    it('`?ticket=1` mints a short-lived, SINGLE-USE URL the renderer can fetch without a session', async () => {
      const minted = await app.inject({ method: 'GET', url: `/api/pages/${root.id}/print?ticket=1`, headers: { cookie: sessionCookie } });
      expect(minted.statusCode).toBe(200);
      const { url, expiresInSeconds } = minted.json() as { url: string; expiresInSeconds: number };
      expect(url.startsWith(`${PUBLIC_URL}/api/export/print/`)).toBe(true);
      expect(expiresInSeconds).toBe(60);

      const ticketPath = url.slice(PUBLIC_URL.length);
      const first = await app.inject({ method: 'GET', url: ticketPath }); // no cookie at all
      expect(first.statusCode).toBe(200);
      expect(first.body).toContain('Root text.');

      const second = await app.inject({ method: 'GET', url: ticketPath });
      expect(second.statusCode).toBe(404); // consumed
    });

    it('both print routes forbid script, plugins, forms and <base>, and turn off sniffing (AF21)', async () => {
      const inline = await app.inject({ method: 'GET', url: `/api/pages/${root.id}/print`, headers: { cookie: sessionCookie } });
      const minted = await app.inject({ method: 'GET', url: `/api/pages/${root.id}/print?ticket=1`, headers: { cookie: sessionCookie } });
      const viaTicket = await app.inject({ method: 'GET', url: (minted.json() as { url: string }).url.slice(PUBLIC_URL.length) });

      for (const res of [inline, viaTicket]) {
        expect(res.statusCode).toBe(200);
        const csp = String(res.headers['content-security-policy']).split(';').map((d) => d.trim());

        for (const directive of ["script-src 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'self'"]) {
          expect(csp).toContain(directive);
        }

        expect(res.headers['x-content-type-options']).toBe('nosniff');
      }
    });

    it('an unknown ticket 404s', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/export/print/deadbeef' });
      expect(res.statusCode).toBe(404);
    });
  });
});
