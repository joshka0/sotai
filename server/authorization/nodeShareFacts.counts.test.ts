/**
 * `people` counts enabled users whose own grants let them read the space; `editors`
 * counts those whose role is editor or manager. Admin read alone counts as neither.
 * Written from the failure list (effect-folio-FAILURE-LIST-node-share-facts.md),
 * not from routes.ts. Real PostgreSQL, real kernel, real session cookies and
 * bearer tokens through Fastify inject. Shared helpers: nodeShareFacts.harness.ts.
 */
import * as fixture from '../fixture.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setUpShareFactsHarness,  } from './nodeShareFacts.harness.js';

describe('GET /api/nodes/:id share facts: people and editors', () => {
  let h: Awaited<ReturnType<typeof setUpShareFactsHarness>>;
  beforeAll(async () => { h = await setUpShareFactsHarness(); });
  afterAll(async () => h?.close());

  // ---------------------------------------------------------------- counts

  it('counts a person for every grant and an editor only for editor or manager, and drops them on revoke (items 11, 12, 13, 15)', async () => {
    const space = await h.newSpace('counts');
    const pageId = await h.newPage(space);
    expect(await h.counts(space, pageId)).toMatchObject({ people: 1, editors: 1 });

    const reader = await h.person('Reader Haddad');
    const commenter = await h.person('Commenter Ruiz');
    const editor = await h.person('Editor Tanaka');
    const manager = await h.person('Manager Dubois');

    await h.grant(space.slug, reader, 'viewer', space.ownerHeaders);
    expect(await h.counts(space, pageId), 'viewer: people +1, editors same').toMatchObject({ people: 2, editors: 1 });
    await h.grant(space.slug, commenter, 'commenter', space.ownerHeaders);
    expect(await h.counts(space, pageId), 'commenter is no editor').toMatchObject({ people: 3, editors: 1 });
    await h.grant(space.slug, editor, 'editor', space.ownerHeaders);
    expect(await h.counts(space, pageId), 'editor').toMatchObject({ people: 4, editors: 2 });
    await h.grant(space.slug, manager, 'manager', space.ownerHeaders);
    expect(await h.counts(space, pageId), 'manager').toMatchObject({ people: 5, editors: 3 });

    await h.revoke(space.slug, reader, space.ownerHeaders);
    expect(await h.counts(space, pageId), 'revoked viewer').toMatchObject({ people: 4, editors: 3 });
    await h.revoke(space.slug, editor, space.ownerHeaders);
    expect(await h.counts(space, pageId), 'revoked editor').toMatchObject({ people: 3, editors: 2 });
    await h.revoke(space.slug, manager, space.ownerHeaders);
    expect(await h.counts(space, pageId), 'revoked manager').toMatchObject({ people: 2, editors: 1 });
  });

  it('counts a role change once: a viewer promoted to editor stays one person and becomes an editor (items 11, 12)', async () => {
    const space = await h.newSpace('promote');
    const member = await h.person('Member Okonkwo');
    await h.grant(space.slug, member, 'viewer', space.ownerHeaders);
    expect(await h.counts(space)).toMatchObject({ people: 2, editors: 1 });
    await h.grant(space.slug, member, 'editor', space.ownerHeaders);
    expect(await h.counts(space)).toMatchObject({ people: 2, editors: 2 });
  });

  it('counts people who read only through the everyone group (item 9)', async () => {
    const space = await h.newSpace('everyone');
    const pageId = await h.newPage(space);
    const newcomer = await h.person('Newcomer Svensson');
    expect(await h.counts(space, pageId)).toMatchObject({ people: 1, editors: 1 });

    await h.ok('PUT', `/api/nodes/${space.slug}/grants/group/everyone`, space.ownerHeaders, { role: 'commenter' });
    const enabled = (await fixture.listUsers()).filter((u) => !u.disabled).length;
    const afterCommenter = await h.counts(space, pageId);
    expect(afterCommenter.people, 'every enabled user reads through the group').toBe(enabled);
    expect(afterCommenter.people).toBeGreaterThan(1);
    expect(afterCommenter.editors, 'a commenter group grant makes no editor').toBe(1);
    // Reading through the group is real: the newcomer sees the page.
    expect((await h.node(pageId, await h.asUser(newcomer))).role).toBe('commenter');

    await h.ok('PUT', `/api/nodes/${space.slug}/grants/group/everyone`, space.ownerHeaders, { role: 'editor' });
    expect((await h.counts(space, pageId)).editors, 'an editor group grant makes every enabled user an editor').toBe(enabled);
  });

  it('does not count a disabled user or a removed user (item 10)', async () => {
    const space = await h.newSpace('gone');
    const pageId = await h.newPage(space);
    const suspended = await h.person('Suspended Kowalski');
    const departed = await h.person('Departed Mehta');
    const staying = await h.person('Staying Fontaine');

    for (const who of [suspended, departed, staying]) await h.grant(space.slug, who, 'editor', space.ownerHeaders);
    expect(await h.counts(space, pageId)).toMatchObject({ people: 4, editors: 4 });

    await fixture.updateUser(suspended.id, { disabled: true });
    expect(await h.counts(space, pageId), 'disabled user').toMatchObject({ people: 3, editors: 3 });
    const admin = await h.person('Admin Castellano', true);
    await h.ok('DELETE', `/api/users/${departed.id}`, await h.asUser(admin));
    expect(await h.counts(space, pageId), 'removed user').toMatchObject({ people: 2, editors: 2 });
    await fixture.updateUser(suspended.id, { disabled: false });
    expect(await h.counts(space, pageId), 'enabled again').toMatchObject({ people: 3, editors: 3 });
  });

  it('leaves the space counts alone when someone is granted on the page itself (item 14)', async () => {
    const space = await h.newSpace('page-grant');
    const pageId = await h.newPage(space);
    const guest = await h.person('Guest Abara');
    await h.grant(pageId, guest, 'editor', space.ownerHeaders);
    expect((await h.node(pageId, await h.asUser(guest))).role).toBe('editor');
    expect(await h.counts(space, pageId)).toMatchObject({ people: 1, editors: 1 });
    expect(await h.counts(space)).toMatchObject({ people: 1, editors: 1 });
  });

  it('reports the same space counts on a page, a folder, a nested page and the space node (item 16)', async () => {
    const space = await h.newSpace('same');
    const folderId = await h.newFolder(space);
    const pageId = await h.newPage(space);
    const nestedId = await h.newPageIn(space, folderId);
    const editor = await h.person('Editor Moreau');
    await h.grant(space.slug, editor, 'editor', space.ownerHeaders);

    for (const id of [space.slug, pageId, folderId, nestedId]) {
      expect((await h.node(id, space.ownerHeaders)).space, id).toMatchObject({ id: space.slug, people: 2, editors: 2 });
    }
  });

});
