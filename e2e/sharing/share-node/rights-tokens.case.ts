// Rights, part 2 (A19-A24): what a token may do, its owner, its ceiling, .agent.
import { describe, expect, it } from 'vitest';
import { body, hasResults, kit, named, newPage, person, roleOf } from './fixture.ts';
import type { Person, Wire } from './world.ts';

const refused = (wire: Wire, statuses: number[] = [403]) => {
  expect(statuses, `${wire.status} ${wire.text.slice(0, 200)}`).toContain(wire.status);
  expect(hasResults(wire), 'a refusal carries no per-person results').toBe(false);
};

const granted = (wire: Wire, count = 1) => {
  expect(wire.status, wire.text.slice(0, 300)).toBe(200);
  expect(wire.body.results).toHaveLength(count);

  for (const r of wire.body.results) expect(r.status, wire.text).toBe('granted');
};

describe('A19 a token shares with its own Share and its owner authority', () => {
  it('A19_write_token_of_a_manager_can_grant_and_revoke_and_a_bounded_token_needs_scope_or_an_own_grant', async () => {
    const k = await kit();
    const { w } = k;
    const owner = await w.member(k.space, 'manager', 'owner');
    const person1 = await w.person('Target');
    const inside = await w.page(w.admin, k.space, `scoped${w.unique('')}`, 'Inside');
    const folder = (await w.tree(k.space)).find((n) => n.kind === 'folder' && n.path === inside.path.split('/')[0])!;
    const outside = await newPage(k, 'Outside');
    // An unbounded write token of a manager grants and revokes.
    const wide = await w.pat(owner);
    granted(await w.share(w.bearer(wide.token), body({ id: outside.id }, [person(person1.email)], 'editor')));
    expect(await roleOf(w, person1, outside.id)).toBe('editor');
    const revoke = await w.share(w.bearer(wide.token), body({ id: outside.id }, [person(person1.email)], 'none'));
    expect(revoke.body?.results).toEqual([{ person: { email: person1.email }, status: 'revoked' }]);
    // A bounded token (editor, one folder): inside it works, outside it does not.
    const bounded = await w.boundedToken(owner, 'editor', [folder.id]);
    const p2 = await w.person('Second');
    granted(await w.share(w.bearer(bounded.token), body({ id: inside.id }, [person(p2.email)], 'viewer')));
    const sequence = await w.logSequence();
    refused(await w.share(w.bearer(bounded.token), body({ id: outside.id }, [person(p2.email)], 'viewer')), [403, 404]);
    expect(await w.events(sequence), 'outside its ceiling and without an own grant').toEqual([]);
    // Its own editor grant gives it Share there while the owner still manages the target.
    await w.grant(outside.id, 'agent', bounded.id, 'editor');
    granted(await w.share(w.bearer(bounded.token), body({ id: outside.id }, [person(p2.email)], 'viewer')));
    expect(await roleOf(w, p2, outside.id)).toBe('viewer');
  });
});

describe('A20 an editor owner cannot lend its token the named-grant right', () => {
  it('A20_token_of_an_editor_fails_even_though_it_has_share_and_a_manager_owner_token_succeeds', async () => {
    const k = await kit();
    const { w } = k;
    const page = await newPage(k, 'EditorOwner');
    const grantee = await w.person('Grantee');
    const editor = await w.member(k.space, 'editor');
    const manager = await w.member(k.space, 'manager');
    const editorToken = await w.pat(editor);
    const managerToken = await w.pat(manager);
    expect((await w.http(`/api/nodes/${page.id}/share-links`, 'POST', {}, w.bearer(editorToken.token))).status, 'the editor token does hold Share').toBe(201);
    granted(await w.share(w.bearer(managerToken.token), body({ id: page.id }, [person(grantee.email)], 'viewer')));
    const sequence = await w.logSequence();

    for (const [label, role] of [
      ['grant', 'editor'],
      ['revoke', 'none'],
    ] as const) {
      const wire = await w.share(w.bearer(editorToken.token), body({ id: page.id }, [person(grantee.email)], role));
      refused(wire);
      expect(wire.status, label).toBe(403);
      const viaMcp = await w.shareMcp(editorToken.token, body({ id: page.id }, [person(grantee.email)], role));
      expect(viaMcp.isError, `${label}: ${viaMcp.text}`).toBe(true);
    }

    expect(await w.events(sequence)).toEqual([]);
    expect(await roleOf(w, grantee, page.id)).toBe('viewer');
  });
});

describe('A21 a token own grant does not bypass the owner role', () => {
  it('A21_an_own_editor_grant_cannot_permit_sharing_where_the_owner_could_not', async () => {
    const k = await kit();
    const { w } = k;
    const owner = await w.member(k.space, 'editor', 'editorowner');
    const manager = await w.member(k.space, 'manager');
    const inside = await w.page(w.admin, k.space, `own${w.unique('')}`, 'Inside');
    const folder = (await w.tree(k.space)).find((n) => n.kind === 'folder' && n.path === inside.path.split('/')[0])!;
    const outside = await newPage(k, 'OutsideOwn');
    const grantee = await w.person('Grantee');
    const token = await w.boundedToken(owner, 'editor', [folder.id]);
    await w.grant(outside.id, 'agent', token.id, 'editor');
    const managerToken = await w.boundedToken(manager, 'editor', [folder.id]);
    await w.grant(outside.id, 'agent', managerToken.id, 'editor');
    granted(await w.share(w.bearer(managerToken.token), body({ id: outside.id }, [person(grantee.email)], 'viewer')));
    const sequence = await w.logSequence();
    refused(await w.share(w.bearer(token.token), body({ id: outside.id }, [person(grantee.email)], 'editor')));
    refused(await w.share(w.bearer(token.token), body({ id: outside.id }, [person(grantee.email)], 'none')));
    expect(await w.events(sequence)).toEqual([]);
    expect(await roleOf(w, grantee, outside.id)).toBe('viewer');
  });
});

describe('A22 granting manager does not lift the token editor cap', () => {
  it('A22_a_token_can_make_a_person_manager_but_stays_below_manage_restrict_publish_and_admin', async () => {
    const k = await kit();
    const { w } = k;
    const owner = await w.member(k.space, 'manager', 'cappedowner');
    const bob = await w.person('Bob');
    const page = await newPage(k, 'Cap');
    const token = await w.pat(owner);
    granted(await w.share(w.bearer(token.token), body({ id: page.id }, [person(bob.email)], 'manager')));
    const bobAccess = await w.access(bob, page.id);
    expect(bobAccess.role).toBe('manager');
    expect(bobAccess.can?.manage).toBe(true);
    const own = await w.http(`/api/nodes/${page.id}`, 'GET', undefined, w.bearer(token.token));
    expect(own.body.role, 'the token content role stays at editor').toBe('editor');
    expect(own.body.can.manage).toBe(false);
    const sequence = await w.logSequence();
    expect((await w.http(`/api/nodes/${page.id}/restriction`, 'PUT', undefined, w.bearer(token.token))).status, 'restrict').toBe(403);
    expect((await w.http(`/api/nodes/${page.id}/publication`, 'PUT', undefined, w.bearer(token.token))).status, 'publish').toBe(403);
    expect((await w.http(`/api/users/${bob.id}`, 'PATCH', { isAdmin: true }, w.bearer(token.token))).status, 'instance administration').toBeGreaterThanOrEqual(
      401,
    );
    expect(await w.events(sequence)).toEqual([]);
  });
});

describe('A23 an administrator read exception is not token sharing authority', () => {
  it('A23_token_of_an_instance_administrator_with_no_role_cannot_share_until_its_owner_holds_a_manager_role', async () => {
    const k = await kit();
    const { w } = k;
    const admin = await w.person('Instanceadmin', { admin: true });
    const page = await newPage(k, 'AdminRead');
    const grantee = await w.person('Grantee');
    const token = await w.pat(admin);
    const sequence = await w.logSequence();
    refused(await w.share(w.bearer(token.token), body({ id: page.id }, [person(grantee.email)], 'viewer')), [403, 404]);
    const viaMcp = await w.shareMcp(token.token, body({ id: page.id }, [person(grantee.email)], 'viewer'));
    expect(viaMcp.isError, viaMcp.text).toBe(true);
    expect(await w.events(sequence)).toEqual([]);
    expect(await roleOf(w, grantee, page.id)).toBe('status 404');
    await w.grant(k.space, 'user', admin.id, 'manager');
    granted(await w.share(w.bearer(token.token), body({ id: page.id }, [person(grantee.email)], 'viewer')));
  });
});

describe('A24 sharing writes keep .agent out of reach of tokens', () => {
  it('A24_share_node_and_the_id_grant_routes_refuse_every_token_and_page_managers_on_agent_nodes', async () => {
    const k = await kit();
    const { w } = k;
    const spaceAdmin = await w.member(k.space, 'manager', 'spaceadmin');
    const rules = await w.page(w.admin, k.space, '.agent', 'Rules');

    const folderId = (await w.pool.query("SELECT id FROM authorization_nodes WHERE space=$1 AND path='.agent' AND NOT deleted", [k.space])).rows[0]
      .id as string;

    const ordinary = await newPage(k, 'Ordinary');
    const grantee = await w.person('Grantee');
    const pageManager = await w.person('Pagemanager');
    await w.grant(rules.id, 'user', pageManager.id, 'manager');
    const token = await w.pat(spaceAdmin);
    // Controls: the same token shares an ordinary page, and the space-admin cookie shares the .agent page.
    granted(await w.share(w.bearer(token.token), body({ id: ordinary.id }, [person(grantee.email)], 'viewer')));
    expect(
      (await w.http(`/api/nodes/${ordinary.id}/grants/user/${grantee.id}`, 'PUT', { role: 'commenter' }, w.bearer(token.token))).status,
      'control: the id route for a token on an ordinary page',
    ).toBe(200);
    granted(await w.share(w.as(spaceAdmin), body({ id: rules.id }, [person(grantee.email)], 'viewer')));
    const sequence = await w.logSequence();

    const targets: Array<[string, any]> = [
      ['id', { id: rules.id }],
      ['path', { space: k.space, path: rules.path }],
      ['folder id', { id: folderId }],
      ['folder path', { space: k.space, path: '.agent' }],
    ];

    for (const [label, node] of targets) {
      const wire = await w.share(w.bearer(token.token), body(node, [person(grantee.email)], 'editor'));
      refused(wire, [403, 404]);
      const viaMcp = await w.shareMcp(token.token, body(node, [person(grantee.email)], 'editor'));
      expect(viaMcp.isError, `${label}: ${viaMcp.text}`).toBe(true);
      const cookie = await w.share(w.as(pageManager), body(node, [person(grantee.email)], 'editor'));
      refused(cookie, [403, 404]);
    }

    for (const id of [rules.id, folderId]) {
      expect(
        (await w.http(`/api/nodes/${id}/grants/user/${grantee.id}`, 'PUT', { role: 'editor' }, w.bearer(token.token))).status,
        `token PUT on ${id}`,
      ).toBeGreaterThanOrEqual(403);
      expect(
        (await w.http(`/api/nodes/${id}/grants/user/${grantee.id}`, 'DELETE', undefined, w.bearer(token.token))).status,
        `token DELETE on ${id}`,
      ).toBeGreaterThanOrEqual(403);
      expect(
        (await w.http(`/api/nodes/${id}/grants/user/${grantee.id}`, 'PUT', { role: 'editor' }, w.as(pageManager))).status,
        `page manager PUT on ${id}`,
      ).toBeGreaterThanOrEqual(403);
    }

    expect(await w.events(sequence), 'nothing was written on the .agent nodes').toEqual([]);
    expect((await w.http(`/api/nodes/${rules.id}`, 'GET', undefined, w.bearer(token.token))).status, 'existing token read behaviour is unchanged').toBe(404);
    expect((await w.http(`/api/nodes/${rules.id}`, 'GET', undefined, w.as(spaceAdmin))).status, 'and the space admin still reads it').toBe(200);
  });
});
