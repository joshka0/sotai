// N4: a deleted group that gave its key to a new group is shown in the space audit, the grants and the admin membership
// log as a retired group, never as a live key. A live group may have the key `team#<old kernel id>`; the two must stay
// two different subjects in every response.

import assert from 'node:assert/strict';
import { note, type Case } from '../theme/evidence.ts';
import type { Ctx, Group } from './types.ts';
import { SCIM_TOKEN } from './stack.ts';
import type { World } from './world.ts';

const SCHEMA = 'urn:ietf:params:scim:schemas:core:2.0:Group';

type Json = any;

/** Every object in a response that names a group: a `Group` subject, or anything that carries a retired marker. */
function groupRefs(value: Json, out: Json[] = []): Json[] {
  if (Array.isArray(value)) {
    for (const v of value) groupRefs(v, out);

    return out;
  }

  if (value && typeof value === 'object') {
    if (value.$ === 'Group' || 'retired' in value || 'groupId' in value) out.push(value);

    for (const v of Object.values(value)) groupRefs(v, out);
  }

  return out;
}

function cases(w: World, _c: Ctx): Case[] {
  const admin = { cookie: w.admin.cookie };
  const scim = (route: string, method: string, body?: unknown) => w.http(route, method, body, { token: SCIM_TOKEN });
  const scimCreate = (key: string, name: string) => scim('/scim/v2/Groups', 'POST', { schemas: [SCHEMA], externalId: key, displayName: name });

  /** A local group in which the administrator is manager and member: the admin membership log records both. */
  const localCreate = async (key: string) => {
    w.ok(await w.http('/api/groups', 'POST', { key, name: key }, admin), `create ${key}`);
    w.ok(await w.http(`/api/groups/${encodeURIComponent(key)}/managers/${w.admin.id}`, 'PUT', {}, admin), `appoint the administrator manager of ${key}`);
    w.ok(await w.http(`/api/groups/${encodeURIComponent(key)}/members/user/${w.admin.id}`, 'PUT', undefined, admin), `add the administrator to ${key}`);
  };

  const nat = async (key: string) =>
    Number((await w.rows<{ nat: string }>("SELECT nat FROM authorization_ids WHERE kind = 'group' AND id = $1", [key]))[0]?.nat);

  const grant = async (space: string, key: string, role: string) =>
    w.ok(await w.http(`/api/nodes/${space}/grants/group/${encodeURIComponent(key)}`, 'PUT', { role }, admin), `grant ${role} to ${key}`);

  let seen: { space: string; oldId: number; newId: number; lookalike: string } | undefined;

  const read = async () => {
    assert.ok(seen, 'the first N4 case did not finish its setup');
    const get = async (route: string, what: string) => w.ok(await w.http(route, 'GET', undefined, admin), what);

    return {
      ...seen,
      audit: (await get(`/api/nodes/${seen.space}/audit`, 'audit')).entries as Json[],
      grants: (await get(`/api/nodes/${seen.space}/grants`, 'grants')).grants as Json[],
      log: (await get('/api/admin-membership-log', 'admin membership log')).entries as Json[],
    };
  };

  return [
    {
      id: 'N4',
      name: 'group "team" (viewer on a space, the administrator a member) is deleted and created again; a live group "team#<old kernel id>" has its own grant: the audit and the admin membership log show the two as different subjects, the grants show the live ones as plain keys',
      run: async () => {
        const space = w.ok(await w.http('/api/spaces', 'POST', { name: 'Retired subjects space' }, admin), 'space').id as string;
        await localCreate('team');
        const oldId = await nat('team');
        await grant(space, 'team', 'viewer');
        const deleted = await w.http('/api/groups/team', 'DELETE', undefined, admin);
        assert.ok(deleted.status === 200 || deleted.status === 204, `delete team: ${deleted.status} ${deleted.text.slice(0, 200)}`);
        assert.equal((await scimCreate('team', 'Team again')).status, 201, 'create team again through SCIM');
        const newId = await nat('team');
        assert.ok(newId > oldId, `team is a new group: kernel id ${oldId} then ${newId}`);
        const lookalike = `team#${oldId}`;
        await localCreate(lookalike);
        await grant(space, lookalike, 'editor');
        await grant(space, 'team', 'commenter');
        seen = { space, oldId, newId, lookalike };
        note(`kernel ids: team ${oldId} then ${newId}; the live lookalike is ${lookalike}`);

        const { audit, grants, log } = await read();

        const grantee = (role: number) => {
          const hits = audit.filter((e) => e.command?.$ === 'Grant' && e.command.role === role);
          assert.equal(hits.length, 1, `exactly one Grant with role ${role} in the audit: ${JSON.stringify(audit)}`);

          return hits[0].command.grantee as Json;
        };

        const [retired, current, other] = [grantee(1), grantee(2), grantee(3)];
        assert.equal(retired.$, 'Group', 'the retired group keeps its Group tag');
        assert.equal(retired.retired, true, `the audit marks the old team as retired: ${JSON.stringify(retired)}`);
        assert.equal(retired.id, 'team', 'the retired group shows its old key');
        assert.equal(retired.groupId, oldId, 'the retired group shows its kernel id');
        assert.deepEqual(
          [current.$, current.id, current.retired, current.groupId],
          ['Group', 'team', undefined, undefined],
          `the new team is a plain live key: ${JSON.stringify(current)}`,
        );
        assert.deepEqual(
          [other.$, other.id, other.retired, other.groupId],
          ['Group', lookalike, undefined, undefined],
          `${lookalike} is a plain live key: ${JSON.stringify(other)}`,
        );
        assert.equal(new Set([retired, current, other].map((g) => JSON.stringify(g))).size, 3, 'three groups, three different audit subjects');

        const granted = new Map(grants.filter((f) => f.relation?.$ === 'GrantGroup').map((f) => [JSON.stringify(f.subject), f.value]));
        assert.equal(granted.get(JSON.stringify('team')), 2, `grants: team is a live key with its commenter role: ${JSON.stringify(grants)}`);
        assert.equal(granted.get(JSON.stringify(lookalike)), 3, `grants: ${lookalike} is a live key with its editor role`);
        assert.ok(
          [...granted.keys()].every((k) => !k.includes('retired')),
          'grants: no live grant is shown as retired',
        );

        const changes = log.filter((e) => e.$ === 'AdminGroupChanged');
        const aboutOld = changes.filter((e) => e.group?.retired === true);
        const aboutLookalike = changes.filter((e) => e.group === lookalike);
        assert.ok(aboutOld.length >= 1, `the admin membership log shows the old team as retired: ${JSON.stringify(log)}`);
        assert.ok(
          aboutOld.every((e) => e.group.id === 'team' && e.group.groupId === oldId),
          `every retired entry names the old key and kernel id: ${JSON.stringify(aboutOld)}`,
        );
        assert.ok(aboutLookalike.length >= 1, `the admin membership log shows ${lookalike} as a plain key: ${JSON.stringify(log)}`);
        const left = (e: Json) => (e.was_member || e.was_manager) && !e.member && !e.manager;
        assert.ok(
          aboutLookalike.every((e) => !left(e)),
          `${lookalike} entries are the joins of the live group, none is the leave of the old team: ${JSON.stringify(aboutLookalike)}`,
        );
        assert.ok(aboutOld.some(left), 'the old team shows that the administrator left it when it was deleted');
      },
    },
    {
      id: 'N4',
      name: 'in the audit, the grants and the admin membership log a live group never carries a retired marker or a kernel id, and every retired group keeps its Group tag, an old key and a numeric kernel id',
      run: async () => {
        const { audit, grants, log } = await read();

        let retired = 0,
          live = 0;

        for (const [what, body] of [
          ['audit', audit],
          ['grants', grants],
          ['admin membership log', log],
        ] as const) {
          for (const ref of groupRefs(body)) {
            if ('retired' in ref) {
              retired++;
              assert.equal(ref.retired, true, `${what}: retired is true: ${JSON.stringify(ref)}`);
              assert.equal(typeof ref.id, 'string', `${what}: a retired group shows its old key`);
              assert.ok(Number.isInteger(ref.groupId), `${what}: a retired group shows its kernel id: ${JSON.stringify(ref)}`);
            } else {
              live++;
              assert.ok(!('groupId' in ref), `${what}: a live group shows no kernel id: ${JSON.stringify(ref)}`);
            }
          }
        }

        for (const entry of audit.filter((e) => e.command?.grantee?.retired === true))
          assert.equal(entry.command.grantee.$, 'Group', 'a retired grantee keeps its Group tag');
        assert.ok(retired >= 2, `control: the responses show retired groups (${retired} found)`);
        assert.ok(live >= 2, `control: the responses show live groups (${live} found)`);
      },
    },
  ];
}

export const retireWireGroups: Group[] = [{ name: 'fix3-retire-wire', ids: ['N4'], cases }];
