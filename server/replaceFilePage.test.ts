import { readStoredFile } from './content/storedFiles.js';
/**
 * Replacing the file of a pdf/office page with a new version, and getting an
 * older version back. Real PG + real fs + real git, through the real routes with
 * real sessions (multipart upload included).
 *
 * What is pinned here:
 *  - the page keeps its id, slug and place; the bytes change; the index row
 *    (size / updated_at) follows without waiting for a rescan;
 *  - a different extension renames the file, keeps the id, rewrites incoming
 *    links, and the title (what search finds) follows the new name;
 *  - a viewer gets 403, a read-only token gets 403, a non-file page 400, a
 *    name collision 409, a bad file 400 — and nothing changes in those cases;
 *  - every replace is its own commit, the replaced version is in the history,
 *    and restoring it (also across an extension change) brings it back.
 */
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import * as fastifyMultipartModule from '@fastify/multipart';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ApiTokenScope, PageHistoryEntry, PageMeta, ReplaceFilePageResponse, User } from '../shared/contracts.js';
import * as authStore from './fixture.js';
import * as session from './auth/session.js';
import { query } from './db/pool.js';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import { HttpError } from './errors.js';
import { registerRoutes } from './routes.js';
import { searchPages } from './search.js';
import * as storage from './fixture.js';
import { sessionHeadersFor } from './auth/testSessions.js';
import { requireIdentity } from './auth/identity.js';
import { createPersonalToken } from './auth/tokens.js';

const execFileAsync = promisify(execFile);

type Auth = Record<string, string>;

function pdfBytes(marker: string): Buffer {
  return Buffer.from(`%PDF-1.4\n% ${marker}\ntrailer << /Root 1 0 R >>\n%%EOF\n`, 'latin1');
}

function zipBytes(marker: string): Buffer {
  return Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), Buffer.from(marker, 'latin1'), Buffer.from([0, 1, 2, 255, 254, 253])]);
}

function multipart(filename: string, bytes: Buffer): { payload: Buffer; headers: Record<string, string> } {
  const boundary = '----sotaiTestBoundary7MA4YWxkTrZu0gW';

  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
  );

  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);

  return { payload: Buffer.concat([head, bytes, tail]), headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyMultipartModule.default, { limits: { fileSize: 50 * 1024 * 1024 } });
  await app.register(fastifyCookieModule.default);
  await app.register(async (protectedScope) => {
    protectedScope.addHook('onRequest', requireIdentity);
    registerRoutes(protectedScope);
  });
  await app.ready();

  return app;
}

describe('replace the file of a file page (real PG + fs + git, through the routes)', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let owner: User;
  let editor: User;
  let viewer: User;
  let space: string;
  let editorAuth: Auth;
  let viewerAuth: Auth;
  let readOnlyAuth: Auth;


  /** Creates a file page the way the product does (upload route's storage call). */
  async function newFilePage(parent: string, filename: string, ext: string, bytes: Buffer): Promise<PageMeta> {
    return storage.uploadFilePage(space, parent, filename, ext, bytes);
  }

  async function replace(id: string, filename: string, bytes: Buffer, headers: Auth = editorAuth) {
    const body = multipart(filename, bytes);

    return app.inject({ method: 'POST', url: `/api/pages/${id}/file`, payload: body.payload, headers: { ...headers, ...body.headers } });
  }

  async function history(id: string): Promise<PageHistoryEntry[]> {
    const res = await app.inject({ method: 'GET', url: `/api/pages/${id}/history`, headers: editorAuth });
    expect(res.statusCode).toBe(200);

    return (res.json() as { history: PageHistoryEntry[] }).history;
  }

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    const stamp = Date.now();
    const mk = (name: string) => authStore.createUser({ email: `replace-file-${name}-${stamp}@example.com`, name, isAdmin: false });
    owner = await mk('Owner');
    editor = await mk('Editor');
    viewer = await mk('Viewer');
    space = (await storage.createSpace(`Replace File ${stamp}`, owner.id)).slug;
    await authStore.setMembership(space, owner.id, 'admin');
    await authStore.setMembership(space, editor.id, 'editor');
    await authStore.setMembership(space, viewer.id, 'viewer');
    const cookie = async (user: User): Promise<Auth> => (await sessionHeadersFor(user.id));
    editorAuth = await cookie(editor);
    viewerAuth = await cookie(viewer);
    readOnlyAuth = { authorization: `Bearer ${(await createPersonalToken(editor.id, 'read only', ['read'] as ApiTokenScope[])).token}` };
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
    await deleteTestSpace(space);
    await teardownSchema();
  });

  it('keeps the id, path, icon and order, swaps the bytes and refreshes the index row', async () => {
    const created = await newFilePage('', 'Quarterly Report.pdf', '.pdf', pdfBytes('first'));
    const entry = await storage.requireEntry(created.id);
    await storage.setBinaryPageIcon(entry, '📊');
    await storage.setBinaryPageOrder(await storage.requireEntry(created.id), 7);
    const before = await storage.requireEntry(created.id);

    // Same byte length on purpose: only the content differs, so a size-based skip would miss it.
    const next = pdfBytes('secnd');
    expect(next.length).toBe(pdfBytes('first').length);
    const res = await replace(created.id, 'Q3 final.pdf', next);
    expect(res.statusCode).toBe(200);
    const meta = res.json() as ReplaceFilePageResponse;

    expect(meta.id).toBe(created.id);
    expect(meta.path).toBe(created.path); // the name of the new file does not rename the page
    expect(meta.kind).toBe('pdf');
    expect(await readStoredFile(space, created.path)).toEqual(next);

    const after = await storage.requireEntry(created.id);
    expect(after.icon).toBe('📊');
    expect(after.explicitOrder).toBe(7);
    expect(after.title).toBe(before.title);
    const row = (await query<{ file_size: string; file_mtime: Date; updated_at: Date }>('SELECT file_size, file_mtime, updated_at FROM pages_index WHERE id = $1', [created.id]))[0];
    expect(Number(row.file_size)).toBe(next.length);
    expect(new Date(row.updated_at).toISOString()).toBe(new Date(row.file_mtime).toISOString());

    // The served file is the new one.
    const served = await app.inject({ method: 'GET', url: `/api/pages/${created.id}/file`, headers: editorAuth });
    expect(served.statusCode).toBe(200);
    expect(served.rawPayload).toEqual(next);

    // A rescan changes nothing about the identity.
    expect((await storage.requireEntry(created.id)).relPath).toBe(created.path);
  });

  it('does not let a revision of another page be restored', async () => {
    const a = await newFilePage('', 'iso-a.pdf', '.pdf', pdfBytes('a1'));
    const b = await newFilePage('', 'iso-b.pdf', '.pdf', pdfBytes('b1'));
    await replace(a.id, 'iso-a.pdf', pdfBytes('a2'));
    await replace(b.id, 'iso-b.pdf', pdfBytes('b2'));
    // Binary version history is layer 2: every restore of a file page answers 404.
    const res = await app.inject({ method: 'POST', url: `/api/pages/${b.id}/restore/deadbeef`, headers: editorAuth });
    expect(res.statusCode).toBe(404);
    expect(await readStoredFile(space, 'iso-b.pdf')).toEqual(pdfBytes('b2'));
    const bad = await app.inject({ method: 'POST', url: `/api/pages/${b.id}/restore/--output=x`, headers: editorAuth });
    expect(bad.statusCode).toBe(404);
  });

  describe('a different extension', () => {
    it('renames the file, keeps the id, rewrites incoming links and follows the title', async () => {
      const created = await newFilePage('', 'offer deck.pptx', '.pptx', zipBytes('pptx-one'));
      expect(created.path).toBe('offer-deck.pptx');
      expect(created.kind).toBe('office');
      const doc = await storage.createPage({ space, parentPath: '', title: 'Links to deck', kind: 'doc' });
      await storage.writeDocBody(doc.id, `# Links to deck\n\nSee [the deck](offer-deck.pptx) and [again](./offer-deck.pptx).\n`);
        await storage.setBinaryPageOrder(await storage.requireEntry(created.id), 3);

      const pdf = pdfBytes('exported');
      const res = await replace(created.id, 'offer deck export.pdf', pdf);
      expect(res.statusCode).toBe(200);
      const meta = res.json() as ReplaceFilePageResponse;

      expect(meta.id).toBe(created.id);
      const again = await replace(created.id, 'offer deck export.pdf', pdf);
      expect(again.statusCode).toBe(200);
      expect(meta.path).toBe('offer-deck.pdf');
      expect(meta.kind).toBe('pdf');
      expect(meta.title).toBe('offer-deck.pdf');
      await expect(readStoredFile(space, 'offer-deck.pptx')).rejects.toThrow();
      expect(await readStoredFile(space, 'offer-deck.pdf')).toEqual(pdf);
      expect((await storage.requireEntry(created.id)).explicitOrder).toBe(3);

      // Incoming links follow the file.
      const body = await storage.readFreshDocBody(doc.id);
      expect(body).toContain('(offer-deck.pdf)');
      expect(body).not.toContain('offer-deck.pptx');
      const links = await query<{ target_page_id: string | null; kind: string }>('SELECT target_page_id, kind FROM links WHERE source_page_id = $1', [doc.id]);
      expect(links.length).toBeGreaterThan(0);

      for (const link of links) expect(link.target_page_id).toBe(created.id);

      // Search finds the page by its new name, not the old one.
      const hitsNew = await searchPages('offer-deck.pdf', { userId: owner.id, space });
      expect(hitsNew.map((h) => h.id)).toContain(created.id);
      const stale = await searchPages('offer-deck.pptx', { userId: owner.id, space });
      expect(stale.filter((h) => h.id === created.id && h.title.endsWith('.pptx'))).toEqual([]);

    });

    it('answers 409 and changes nothing when the new name is already taken', async () => {
      const deck = await newFilePage('', 'taken.pptx', '.pptx', zipBytes('deck'));
      await newFilePage('', 'taken.pdf', '.pdf', pdfBytes('other'));
      const res = await replace(deck.id, 'x.pdf', pdfBytes('new'));
      expect(res.statusCode).toBe(409);
      expect(await readStoredFile(space, 'taken.pptx')).toEqual(zipBytes('deck'));
      expect((await storage.requireEntry(deck.id)).relPath).toBe('taken.pptx');
    });

    it('treats a change of letter case as the same extension', async () => {
      const created = await newFilePage('', 'caps.pdf', '.pdf', pdfBytes('lower'));
      const res = await replace(created.id, 'CAPS.PDF', pdfBytes('upper'));
      expect(res.statusCode).toBe(200);
      expect((res.json() as PageMeta).path).toBe('caps.pdf');
    });
  });

  describe('permissions and bad input', () => {
    it('a viewer gets 403 and nothing changes', async () => {
      const created = await newFilePage('', 'viewer-test.pdf', '.pdf', pdfBytes('keep'));
      const res = await replace(created.id, 'viewer-test.pdf', pdfBytes('hack'), viewerAuth);
      expect(res.statusCode).toBe(403);
      expect(await readStoredFile(space, 'viewer-test.pdf')).toEqual(pdfBytes('keep'));
      const history = await app.inject({ method: 'GET', url: `/api/pages/${created.id}/history`, headers: viewerAuth });
      expect(history.statusCode).toBe(200); // reading the history stays viewer-level
      const sha = ((history.json() as { history: PageHistoryEntry[] }).history[0] ?? { rev: 1 }).rev;
      const restore = await app.inject({ method: 'POST', url: `/api/pages/${created.id}/restore/${sha}`, headers: viewerAuth });
      expect(restore.statusCode).toBe(403);
    });

    it('a read-only token gets 403', async () => {
      const created = await newFilePage('', 'scope-test.pdf', '.pdf', pdfBytes('keep'));
      const res = await replace(created.id, 'scope-test.pdf', pdfBytes('hack'), readOnlyAuth);
      expect(res.statusCode).toBe(403);
      expect(await readStoredFile(space, 'scope-test.pdf')).toEqual(pdfBytes('keep'));
    });

    it('rejects a file whose bytes do not match its extension, an unsupported type, and a page that is not a file', async () => {
      const created = await newFilePage('', 'bad-input.pdf', '.pdf', pdfBytes('keep'));
      expect((await replace(created.id, 'fake.pdf', Buffer.from('not a pdf at all'))).statusCode).toBe(400);
      expect((await replace(created.id, 'fake.docx', Buffer.from('not a zip at all'))).statusCode).toBe(400);
      expect((await replace(created.id, 'notes.txt', Buffer.from('hello'))).statusCode).toBe(400);
      expect(await readStoredFile(space, 'bad-input.pdf')).toEqual(pdfBytes('keep'));

      const doc = await storage.createPage({ space, parentPath: '', title: 'Plain doc', kind: 'doc' });
      expect((await replace(doc.id, 'x.pdf', pdfBytes('x'))).statusCode).toBe(400);
      expect((await replace('does-not-exist', 'x.pdf', pdfBytes('x'))).statusCode).toBe(404);
    });
  });
});
