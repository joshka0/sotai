// Effects (A30-A34): what a grant changes and what the log records.
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { startServer } from './stack.ts';
import { World, type Person } from './world.ts';
import {
  ALL_ROLES,
  ROLE_NUMBER,
  body,
  directGrantFacts,
  directUserGrants,
  hasResults,
  kit,
  labelOf,
  newPage,
  nodeAt,
  person,
  roleOf,
  world,
} from './fixture.ts';

const granted = (wire: { status: number; body: any; text: string }, count = 1) => {
  expect(wire.status, wire.text.slice(0, 300)).toBe(200);
  expect(wire.body.results).toHaveLength(count);

  for (const r of wire.body.results) expect(r.status, wire.text).toBe('granted');
};

const FLAGS: Record<string, string[]> = {
  viewer: ['read'],
  commenter: ['read', 'comment'],
  editor: ['read', 'comment', 'create', 'edit'],
  manager: ['read', 'comment', 'create', 'edit', 'manage', 'share'],
};

describe('A30 each role reaches the right person', () => {
  it('A30_viewer_commenter_editor_and_manager_are_each_assigned_exactly_to_their_recipient', async () => {
    const k = await kit();
    const { w } = k;
    const recipients: Record<string, Person> = {};
    const pages: Record<string, { id: string }> = {};

    for (const role of ALL_ROLES) {
      recipients[role] = await w.person(`R${role}`);
      pages[role] = await newPage(k, role);
    }

    for (const role of ALL_ROLES) granted(await w.share(w.as(k.mgr), body({ id: pages[role].id }, [person(recipients[role].email)], role)));

    for (const role of ALL_ROLES)
      for (const other of ALL_ROLES) {
        const access = await w.access(recipients[other], pages[role].id);

        if (other === role) {
          expect(access.role, `${other} on its own page`).toBe(role);

          for (const flag of FLAGS[role]) expect(access.can?.[flag], `${role} can ${flag}`).toBe(true);

          for (const flag of ['manage', 'edit', 'comment'].filter((f) => !FLAGS[role].includes(f)))
            expect(access.can?.[flag], `${role} cannot ${flag}`).toBe(false);
        } else expect(access.status, `${other} on the ${role} page`).toBe(404);
      }
  });
});

describe('A31 none removes only the direct grant', () => {
  it('A31_none_leaves_parent_group_and_other_direct_grants_in_place', async () => {
    const k = await kit();
    const { w } = k;
    const folderName = `keep${w.unique('')}`;
    const page = await w.page(w.admin, k.space, folderName, 'Kept');
    const folder = (await nodeAt(w, k.space, folderName))!;
    const alex = await w.person('Alex');
    const bob = await w.person('Bob');
    const group = `team${w.unique('')}`.toLowerCase();
    w.ok(await w.http('/api/groups', 'POST', { key: group, name: group }, w.as(w.admin)), 'group');
    w.ok(await w.http(`/api/groups/${group}/managers/${w.admin.id}`, 'PUT', undefined, w.as(w.admin)), 'group manager');
    w.ok(await w.http(`/api/groups/${group}/members/user/${alex.id}`, 'PUT', undefined, w.as(w.admin)), 'member');
    await w.grant(folder.id, 'user', alex.id, 'viewer');
    await w.grant(page.id, 'user', alex.id, 'commenter');
    await w.grant(page.id, 'user', bob.id, 'editor');
    await w.grant(page.id, 'group', group, 'viewer');
    const folderBefore = await directGrantFacts(w, folder.id);
    const wire = await w.share(w.as(k.mgr), body({ id: page.id }, [person(alex.email)], 'none'));
    expect(wire.status, wire.text).toBe(200);
    expect(wire.body.results).toEqual([{ person: { email: alex.email }, status: 'revoked' }]);
    const direct = await directUserGrants(w, page.id);
    expect(direct[alex.id], 'the direct grant is gone').toBeUndefined();
    expect(direct[bob.id], 'another person keeps theirs').toBe(ROLE_NUMBER.editor);
    expect(
      (await directGrantFacts(w, page.id)).some((f) => f.startsWith('GrantGroup:') && f.includes(group)),
      'the group grant stays',
    ).toBe(true);
    expect(await directGrantFacts(w, folder.id), 'the parent grant stays').toEqual(folderBefore);
    expect(await roleOf(w, alex, page.id), 'inherited and group access may remain').toBe('viewer');
  });
});

describe('A32 a new direct grant follows the existing inheritance and restriction rules', () => {
  it('A32_a_grant_on_a_restricted_page_opens_that_page_only_and_adds_no_membership_account_or_policy', async () => {
    const k = await kit();
    const { w } = k;
    const folderName = `closed${w.unique('')}`;
    const target = await w.page(w.admin, k.space, folderName, 'Target');
    const sibling = await w.page(w.admin, k.space, folderName, 'Sibling');
    const folder = (await nodeAt(w, k.space, folderName))!;
    await w.restrict(target.id);
    await w.restrict(sibling.id);
    const outsider = await w.person('Outsider');
    const usersBefore = JSON.stringify(w.ok(await w.http('/api/users', 'GET', undefined, w.as(w.admin)), 'users'));
    const invitesBefore = JSON.stringify(w.ok(await w.http('/api/invites', 'GET', undefined, w.as(w.admin)), 'invites'));
    granted(await w.share(w.as(k.mgr), body({ id: target.id }, [person(outsider.email)], 'viewer')));
    expect(await roleOf(w, outsider, target.id)).toBe('viewer');
    expect(await roleOf(w, outsider, sibling.id), 'the restricted sibling stays closed').toBe('status 404');
    expect(await roleOf(w, outsider, folder.id), 'the parent folder stays closed').toBe('status 404');
    expect(await roleOf(w, outsider, k.space), 'no membership of the space').toBe('status 404');
    expect(JSON.stringify(w.ok(await w.http('/api/users', 'GET', undefined, w.as(w.admin)), 'users'))).toBe(usersBefore);
    expect(JSON.stringify(w.ok(await w.http('/api/invites', 'GET', undefined, w.as(w.admin)), 'invites'))).toBe(invitesBefore);
    expect((await w.http(`/api/nodes/${target.id}`, 'GET')).status, 'nothing became public').toBe(404);
  });
});

describe('A33 a repeated assignment behaves like the existing route', () => {
  it('A33_the_same_ordered_changes_give_the_same_access_and_the_same_command_history_as_the_id_route', async () => {
    const k = await kit();
    const { w } = k;
    const viaShare = await newPage(k, 'ViaShare');
    const viaRoute = await newPage(k, 'ViaRoute');
    const alex = await w.person('Alex');
    const bea = await w.person('Bea');

    const steps: Array<[Person, string]> = [
      [alex, 'viewer'],
      [alex, 'editor'],
      [alex, 'editor'],
      [alex, 'none'],
      [alex, 'none'],
      [bea, 'commenter'],
      [bea, 'manager'],
    ];

    const shareStart = await w.logSequence();

    for (const [who, role] of steps) {
      const wire = await w.share(w.as(k.mgr), body({ id: viaShare.id }, [person(who.email)], role));
      expect(wire.status, wire.text).toBe(200);
      expect(wire.body.results[0].status, wire.text).toBe(role === 'none' ? 'revoked' : 'granted');
    }

    const shareEvents = (await w.events(shareStart)).map(normalise(viaShare.id));
    const routeStart = await w.logSequence();

    for (const [who, role] of steps) {
      const wire =
        role === 'none'
          ? await w.http(`/api/nodes/${viaRoute.id}/grants/user/${who.id}`, 'DELETE', undefined, w.as(k.mgr))
          : await w.http(`/api/nodes/${viaRoute.id}/grants/user/${who.id}`, 'PUT', { role }, w.as(k.mgr));

      expect(wire.status, `${who.email} ${role}`).toBe(200);
    }

    const routeEvents = (await w.events(routeStart)).map(normalise(viaRoute.id));
    expect(shareEvents).toEqual(routeEvents);
    expect(shareEvents).toHaveLength(steps.length);
    const finalShare = await directUserGrants(w, viaShare.id);
    const finalRoute = await directUserGrants(w, viaRoute.id);
    expect(finalShare).toEqual(finalRoute);
    expect(finalShare).toEqual({ [bea.id]: ROLE_NUMBER.manager });
  });
});

const normalise = (target: string) => (e: { actor: { $: string; external: string }; command: any }) => ({
  actor: e.actor.$,
  command: e.command.$,
  role: e.command.role ?? null,
  grantee: e.command.granteeId,
  resource: e.command.resourceId === target ? 'target' : 'other',
});

describe('A34 the log keeps the credential actor', () => {
  it('A34_cookie_commands_keep_the_person_and_token_commands_keep_the_token_with_the_existing_command_shape', async () => {
    const k = await kit();
    const { w } = k;
    const owner = await w.member(k.space, 'manager', 'actorowner');
    const token = await w.pat(owner);
    const page = await newPage(k, 'Actors');
    const alex = await w.person('Alex');
    const bea = await w.person('Bea');
    const before = await w.logSequence();
    granted(await w.share(w.as(owner), body({ id: page.id }, [person(alex.email), person(bea.email)], 'editor')), 2);
    const cookieEvents = await w.events(before);
    expect(cookieEvents).toHaveLength(2);

    for (const e of cookieEvents) expect(e.actor).toMatchObject({ $: 'Person', external: owner.id });
    const mid = await w.logSequence();
    granted(await w.share(w.bearer(token.token), body({ id: page.id }, [person(alex.email)], 'viewer')));
    const revoke = await w.shareMcp(token.token, body({ id: page.id }, [person(bea.email)], 'none'));
    expect(revoke.isError, revoke.text).toBe(false);
    const tokenEvents = await w.events(mid);
    expect(tokenEvents).toHaveLength(2);

    for (const e of tokenEvents) expect(e.actor).toMatchObject({ $: 'Token', external: token.id });
    const [grant, revokeEvent] = tokenEvents;
    expect(
      Object.keys(grant.command)
        .filter((key) => !key.endsWith('Id'))
        .sort(),
    ).toEqual(['$', 'grantee', 'resource', 'role']);
    expect(grant.command).toMatchObject({ $: 'Grant', role: ROLE_NUMBER.viewer, resourceId: page.id, granteeId: { $: 'User', id: alex.id } });
    expect(
      Object.keys(revokeEvent.command)
        .filter((key) => !key.endsWith('Id'))
        .sort(),
    ).toEqual(['$', 'grantee', 'resource']);
    expect(revokeEvent.command).toMatchObject({ $: 'Revoke', resourceId: page.id, granteeId: { $: 'User', id: bea.id } });
  });
});
