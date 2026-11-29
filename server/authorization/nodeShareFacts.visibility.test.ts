/**
 * GET /api/nodes/:id carries `restricted` and the space's `{ id, name, people, editors }`
 * only to a caller who may list the node's grants. Every other caller gets
 * `id`, `type`, `role`, `can`.
 * Written from the failure list (effect-folio-FAILURE-LIST-node-share-facts.md),
 * not from routes.ts. Real PostgreSQL, real kernel, real session cookies and
 * bearer tokens through Fastify inject. Shared helpers: nodeShareFacts.harness.ts.
 */
import { createPersonalToken } from '../auth/tokens.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setUpShareFactsHarness, type RequestHeaders, OLD_SHAPE, SPACE_KEYS, WITH_FACTS, keys } from './nodeShareFacts.harness.js';

describe('GET /api/nodes/:id share facts: who sees them', () => {
  let h: Awaited<ReturnType<typeof setUpShareFactsHarness>>;
  beforeAll(async () => { h = await setUpShareFactsHarness(); });
  afterAll(async () => h?.close());

  // ---------------------------------------------------------------- who sees the fields

  it('keeps the old four-key shape for a viewer, commenter or editor, on the page and on the space (item 1)', async () => {
    const space = await h.newSpace('roles');
    const pageId = await h.newPage(space);

    for (const role of ['viewer', 'commenter', 'editor'] as const) {
      const member = await h.person(`Member ${role}`);
      await h.grant(space.slug, member, role, space.ownerHeaders);
      const headers = await h.asUser(member);

      for (const id of [pageId, space.slug]) {
        const body = await h.node(id, headers);
        expect(body.role).toBe(role);
        expect(keys(body), `${role} on ${id}`).toEqual(OLD_SHAPE);
      }
    }
  });

  it('answers 404 without any fields to a signed-in user who has no access (item 2)', async () => {
    const space = await h.newSpace('stranger');
    const pageId = await h.newPage(space);
    const stranger = await h.person('Stranger Nilsson');
    const res = await h.send('GET', `/api/nodes/${pageId}`, await h.asUser(stranger));
    expect(res.statusCode).toBe(404);
    expect(res.json()).not.toHaveProperty('restricted');
    expect(res.json()).not.toHaveProperty('space');
  });

  it('keeps the old shape for an anonymous reader of a published page and for a share-link holder (item 3)', async () => {
    const space = await h.newSpace('anonymous');
    const pageId = await h.newPage(space);
    expect((await h.send('GET', `/api/nodes/${pageId}`)).statusCode, 'unpublished page is hidden from anonymous').toBe(404);

    await h.ok('PUT', `/api/nodes/${pageId}/publication`, space.ownerHeaders);
    expect(keys(await h.node(pageId))).toEqual(OLD_SHAPE);

    const linked = await h.newPage(space, 'Link only');
    const link = (await h.ok('POST', `/api/nodes/${linked}/share-links`, space.ownerHeaders, {})).json() as { token: string };
    expect((await h.send('GET', `/api/nodes/${linked}`)).statusCode, 'no token, no access').toBe(404);
    expect(keys(await h.node(linked, {}, `?share=${link.token}`))).toEqual(OLD_SHAPE);
  });

  it('shows the facts to a manager of the page itself, who has no access to the space (item 4)', async () => {
    const space = await h.newSpace('page-manager');
    const pageId = await h.newPage(space);
    const manager = await h.person('Page Manager');
    await h.grant(pageId, manager, 'manager', space.ownerHeaders);
    const body = await h.node(pageId, await h.asUser(manager));
    expect(body.role).toBe('manager');
    expect(keys(body)).toEqual(WITH_FACTS);
    expect(body.restricted).toBe(false);
    expect(body.space).toMatchObject({ name: space.name, people: 1, editors: 1 });
  });

  it('shows the facts to the manager of the space, on the space and on a page below it (item 4)', async () => {
    const space = await h.newSpace('space-manager');
    const pageId = await h.newPage(space);

    for (const id of [space.slug, pageId]) {
      const body = await h.node(id, space.ownerHeaders);
      expect(body.role).toBe('manager');
      expect(keys(body)).toEqual(WITH_FACTS);
      expect(keys(body.space!)).toEqual(SPACE_KEYS);
    }
  });

  it('shows the facts to an instance admin who is not a member, and does not count the admin (items 5, 8)', async () => {
    const space = await h.newSpace('admin');
    const pageId = await h.newPage(space);
    const admin = await h.person('Admin Okafor', true);
    const body = await h.node(pageId, await h.asUser(admin));
    expect(keys(body)).toEqual(WITH_FACTS);
    expect(body.space).toMatchObject({ name: space.name, people: 1, editors: 1 });
  });

  it('shows the facts to a manager of a parent folder, who is not a person of the space (item 6)', async () => {
    const space = await h.newSpace('folder-manager');
    const folderId = await h.newFolder(space);
    const pageId = await h.newPageIn(space, folderId);
    const manager = await h.person('Folder Manager');
    await h.grant(folderId, manager, 'manager', space.ownerHeaders);

    const body = await h.node(pageId, await h.asUser(manager));
    expect(body.role).toBe('manager');
    expect(keys(body)).toEqual(WITH_FACTS);
    expect(body.space).toMatchObject({ name: space.name, people: 1, editors: 1 });
  });

  it('shows the facts exactly when the caller can list the grants; a bearer token follows the same rule as a cookie (item 7)', async () => {
    const space = await h.newSpace('callers');
    const pageId = await h.newPage(space);
    const viewer = await h.person('Viewer Lindqvist');
    await h.grant(space.slug, viewer, 'viewer', space.ownerHeaders);
    const admin = await h.person('Admin Bianchi', true);
    // A write token is capped at editor: the space manager's own token cannot list grants.
    const token = await createPersonalToken(space.ownerId, 'manager laptop', ['read', 'write']);

    const callers: Array<[string, RequestHeaders, boolean]> = [
      ['manager cookie', space.ownerHeaders, true],
      ['admin cookie', await h.asUser(admin), true],
      ['viewer cookie', await h.asUser(viewer), false],
      ['manager bearer token', { authorization: `Bearer ${token.token}` }, false],
    ];

    for (const [label, headers, shows] of callers) {
      const body = await h.node(pageId, headers);
      const grants = await h.send('GET', `/api/nodes/${pageId}/grants`, headers);
      expect(body.space !== undefined, `${label}: space shown`).toBe(shows);
      expect(body.restricted !== undefined, `${label}: restricted shown`).toBe(shows);
      expect(grants.statusCode === 200, `${label}: grants listable`).toBe(shows);
    }
  });

});
