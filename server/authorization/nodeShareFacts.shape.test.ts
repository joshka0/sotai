/**
 * `restricted` is the node's own flag. The space is named by its display name, its
 * id is accepted by the same route, and the read writes nothing and leaks no person.
 * Written from the failure list (effect-folio-FAILURE-LIST-node-share-facts.md),
 * not from routes.ts. Real PostgreSQL, real kernel, real session cookies and
 * bearer tokens through Fastify inject. Shared helpers: nodeShareFacts.harness.ts.
 */
import { query } from '../db/pool.js';
import type { User } from '../../shared/contracts.js';
import type { Node, RequestHeaders } from './nodeShareFacts.harness.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setUpShareFactsHarness, SPACE_KEYS, WITH_FACTS, keys } from './nodeShareFacts.harness.js';

describe('GET /api/nodes/:id share facts: restriction, shape and safety', () => {
  let h: Awaited<ReturnType<typeof setUpShareFactsHarness>>;
  beforeAll(async () => { h = await setUpShareFactsHarness(); });
  afterAll(async () => h?.close());

  // ---------------------------------------------------------------- restriction

  it('follows restrict and unrestrict, and keeps the facts for the manager who restricted (items 17, 18, 20)', async () => {
    const space = await h.newSpace('restrict');
    const pageId = await h.newPage(space);
    expect((await h.node(pageId, space.ownerHeaders)).restricted).toBe(false);

    await h.ok('PUT', `/api/nodes/${pageId}/restriction`, space.ownerHeaders);
    const restricted = await h.node(pageId, space.ownerHeaders);
    expect(restricted.restricted).toBe(true);
    expect(keys(restricted), 'the restricting manager still sees the facts').toEqual(WITH_FACTS);
    expect(restricted.space).toMatchObject({ people: 1, editors: 1 });

    await h.ok('DELETE', `/api/nodes/${pageId}/restriction`, space.ownerHeaders);
    expect((await h.node(pageId, space.ownerHeaders)).restricted).toBe(false);
  });

  it('reports a page in a restricted folder as not restricted until the page itself is (item 19)', async () => {
    const space = await h.newSpace('inherit');
    const folderId = await h.newFolder(space);
    const pageId = await h.newPageIn(space, folderId);
    await h.ok('PUT', `/api/nodes/${folderId}/restriction`, space.ownerHeaders);

    expect((await h.node(folderId, space.ownerHeaders)).restricted).toBe(true);
    const page = await h.node(pageId, space.ownerHeaders);
    expect(page.restricted).toBe(false);
    expect(page.space, 'the manager still sees the facts on the page').toBeDefined();

    await h.ok('PUT', `/api/nodes/${pageId}/restriction`, space.ownerHeaders);
    expect((await h.node(pageId, space.ownerHeaders)).restricted).toBe(true);
  });

  // ---------------------------------------------------------------- shape and safety

  it('names the space by its display name and gives the id that /api/nodes/:id accepts (items 21, 22)', async () => {
    const space = await h.newSpace('names');
    const pageId = await h.newPage(space);
    const facts = (await h.node(pageId, space.ownerHeaders)).space!;
    expect(facts.name).toBe(space.name);
    expect(facts.name).not.toBe(space.slug);
    expect(facts.id).not.toBe(pageId);

    const resolved = await h.node(facts.id, space.ownerHeaders);
    expect(resolved.type).toBe('space');
    expect(resolved.id).toBe(facts.id);
    expect(resolved.space!.id, 'a space node reports itself').toBe(facts.id);
  });

  it('writes nothing when it reads: no audit rows, no kernel events, no new revision (item 23)', async () => {
    const space = await h.newSpace('readonly');
    const pageId = await h.newPage(space);
    const viewer = await h.person('Viewer Jansen');
    await h.grant(space.slug, viewer, 'viewer', space.ownerHeaders);
    const admin = await h.person('Admin Rossi', true);
    const callers: RequestHeaders[] = [space.ownerHeaders, await h.asUser(admin), await h.asUser(viewer), {}];

    const tables = ['authorization_log', 'audit_log', 'authorization_ids', 'authorization_nodes'];

    const snapshot = async () => Promise.all([
      ...tables.map(async (t) => (await query<{ n: string }>(`SELECT count(*) AS n FROM ${t}`))[0]!.n),
      query<{ revision: string }>('SELECT revision FROM authorization_revision').then((rows) => rows[0]!.revision),
    ]);

    const before = await snapshot();

    for (const headers of callers) {
      for (const id of [pageId, space.slug]) await h.send('GET', `/api/nodes/${id}`, headers);
    }

    expect(await snapshot()).toEqual(before);
  });

  it('does not leak the ids, emails or names of the people it counts (item 24)', async () => {
    const space = await h.newSpace('privacy');
    const pageId = await h.newPage(space);
    const members: User[] = [];

    for (const [name, role] of [['Siobhan Gallagher', 'viewer'], ['Tomasz Wrobel', 'editor'], ['Amara Nwosu', 'commenter']] as const) {
      const member = await h.person(name);
      await h.grant(space.slug, member, role, space.ownerHeaders);
      members.push(member);
    }

    const res = await h.send('GET', `/api/nodes/${pageId}`, space.ownerHeaders);
    expect(res.statusCode).toBe(200);
    const facts = res.json() as Node;
    expect(facts.space).toMatchObject({ people: 4, editors: 2 });
    expect(keys(facts.space!)).toEqual(SPACE_KEYS);

    for (const member of members) {
      for (const secret of [member.id, member.email, member.name, member.email.split('@')[0]!]) {
        expect(res.body, `body must not contain ${secret}`).not.toContain(secret);
      }
    }
  });
});
