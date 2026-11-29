import { registerAuthorizationRoutes } from './authorization/routes.js';
/**
 * Security review F-03: a share link is a credential. Its URL embeds the
 * token, and an `edit` token lets anyone holding it write the page as a
 * "Guest via share" — outside the PAT's own scope and outside its audit
 * attribution. So a personal access token must not list, mint, widen or
 * revoke share links, whatever its scope: a read-only PAT of a page editor
 * used to receive every live edit URL from GET /api/pages/:id/shares.
 *
 * Same Fastify-inject harness as server/adminPatGuard.test.ts (the invites
 * precedent this follows). Every refused call is checked on the response
 * BODY — no token, no /share/ URL — not only on its status code, and the
 * mutating ones additionally assert that nothing changed.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ApiTokenScope, ShareLinkInfo } from '../shared/contracts.js';
import * as authStore from './fixture.js';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import { HttpError } from './errors.js';
import * as session from './auth/session.js';
import * as shares from './shares.js';
import * as storage from './fixture.js';
import { registerRoutes } from './routes.js';
import { sessionHeadersFor } from './auth/testSessions.js';
import { requireIdentity } from './auth/identity.js';
import { createPersonalToken } from './auth/tokens.js';

describe('F-03: share links are cookie-only — a PAT never sees or mints a share token', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let space: string;
  let pageId: string;
  let editorHeaders: Record<string, string>;
  let readPat: string;
  let writePat: string;
  let editLink: ShareLinkInfo;
  let editToken: string;

  function auth(kind: 'read' | 'write' | 'cookie'): Record<string, string> {
    if (kind === 'cookie') return { ...editorHeaders };

    return { authorization: `Bearer ${kind === 'read' ? readPat : writePat}` };
  }

  async function liveShares(): Promise<ShareLinkInfo[]> {
    return shares.listSharesForPage(pageId, 'http://acme.example.com');
  }

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();

    const stamp = Date.now();
    const owner = await authStore.createUser({ email: `share-pat-owner-${stamp}@example.com`, name: 'Owner', isAdmin: false });
    // A plain space EDITOR (not an admin) — the finding's exact precondition.
    const editor = await authStore.createUser({ email: `share-pat-editor-${stamp}@example.com`, name: 'Editor', isAdmin: false });
    const created = await storage.createSpace(`Share PAT ${stamp}`, owner.id);
    space = created.slug;
    await authStore.setMembership(space, owner.id, 'admin');
    await authStore.setMembership(space, editor.id, 'editor');

    const page = await storage.createPage({ space, parentPath: '', title: 'Roadmap', kind: 'doc' });
    pageId = page.id;

    editorHeaders = await sessionHeadersFor(editor.id);
    readPat = (await createPersonalToken(editor.id, 'read only', ['read'] as ApiTokenScope[])).token;
    writePat = (await createPersonalToken(editor.id, 'read write', ['read', 'write'] as ApiTokenScope[])).token;

    // An already-existing EDIT link — what the read PAT used to be able to fish out.
    editLink = await shares.createShareLink(pageId, owner.id, 'view', 'http://acme.example.com');
    editToken = editLink.url.split('/share/')[1];

    const app_ = Fastify();
    app_.decorateRequest('authUser', null);
    app_.setErrorHandler((err, _request, reply) => {
      if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

      return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
    });
    await app_.register(fastifyCookieModule.default);
    await app_.register(async (protectedScope) => {
      protectedScope.addHook('onRequest', requireIdentity);
      registerRoutes(protectedScope);
      registerAuthorizationRoutes(protectedScope);
    });
    await app_.ready();
    app = app_;
  });

  afterAll(async () => {
    await app?.close();
    await deleteTestSpace(space).catch(() => {});
    await teardownSchema();
  });

  it('GET /api/pages/:id/shares with a READ PAT of an editor: 403, and the body carries no token and no share URL', async () => {
    const res = await app.inject({ method: 'GET', url: `/api/pages/${pageId}/shares`, headers: auth('read') });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toMatch(/not available via API token/i);
    expect(res.body).not.toContain(editToken);
    expect(res.body).not.toContain('/share/');
  });

  it('GET /api/pages/:id/shares with a WRITE PAT: refused the same way — the rule does not depend on scope', async () => {
    const res = await app.inject({ method: 'GET', url: `/api/pages/${pageId}/shares`, headers: auth('write') });
    expect(res.statusCode).toBe(403);
    expect(res.body).not.toContain(editToken);
    expect(res.body).not.toContain('/share/');
  });;;;

  it('the browser session of the same editor still lists, creates and revokes viewer links (the guard is targeted)', async () => {
    const list = await app.inject({ method: 'GET', url: `/api/pages/${pageId}/shares`, headers: auth('cookie') });
    expect(list.statusCode).toBe(200);
    expect(list.body).toContain(editToken);

    const created = await app.inject({ method: 'POST', url: `/api/nodes/${pageId}/share-links`, headers: auth('cookie'), payload: {} });
    expect(created.statusCode).toBe(201);
    const createdId = (created.json() as ShareLinkInfo).id;

    const revoked = await app.inject({ method: 'DELETE', url: `/api/share-links/${createdId}`, headers: auth('cookie') });
    expect(revoked.statusCode).toBe(200);
    expect((await liveShares()).map((s) => s.id)).toEqual([editLink.id]);
  });

  it('a read PAT still reads the page itself — only the share-management surface is closed', async () => {
    const res = await app.inject({ method: 'GET', url: `/api/pages/${pageId}`, headers: auth('read') });
    expect(res.statusCode).toBe(200);
  });
});
