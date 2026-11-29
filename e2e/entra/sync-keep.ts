// N3: a live group keeps its public binding when the server restarts on its database. Any nonempty key is accepted, so a
// live group may be keyed `<key>#deleted-<n>`, where n is its own kernel id or another group's. The old migration 069
// took such a key for the retirement mark of a deleted group and moved the binding away.
//
// A restart alone does not replay a migration that already ran. Before the restart the case deletes the `069_*` row of
// `schema_migrations`, the state of a database that was at 068 when the groups were made. With no 069 file this deletes nothing.

import assert from 'node:assert/strict';
import { note, type Case } from '../theme/evidence.ts';
import type { Ctx, Group } from './types.ts';
import { SCIM_TOKEN } from './stack.ts';
import type { World } from './world.ts';

import { randomUUID } from 'node:crypto';

const SCHEMA = 'urn:ietf:params:scim:schemas:core:2.0:Group';

const USER_SCHEMA = 'urn:ietf:params:scim:schemas:core:2.0:User';

type Json = any;

const VIEWER = 1;

function cases(w: World, c: Ctx): Case[] {
  const admin = { cookie: w.admin.cookie };
  const nextNat = async () => 1 + Number((await w.rows<{ n: string | null }>("SELECT max(nat) AS n FROM authorization_ids WHERE kind IN ('group', 'group-retired')"))[0].n ?? 0);
  const natOf = async (key: string) => Number((await w.rows<{ nat: string }>("SELECT nat FROM authorization_ids WHERE kind = 'group' AND id = $1", [key]))[0]?.nat);

  return [
    { id: 'N3', name: 'live groups keyed "<key>#deleted-<n>" (n their own kernel id, another group\'s id or an unused number; created through the API and through SCIM) keep their members and space grant in the API and in SCIM after a restart that replays migration 069', run: async () => {
      const space = w.ok(await w.http('/api/spaces', 'POST', { name: 'Keep bindings space' }, admin), 'space').id as string;
      // A group made through the API takes a local account; a SCIM group takes only an account that SCIM made.
      const local = (await w.localAccount('keeper')).id;
      const mail = `scim-keeper.${randomUUID().slice(0, 8)}@example.com`;
      const synced = w.ok(await w.http('/scim/v2/Users', 'POST', { schemas: [USER_SCHEMA], externalId: randomUUID(), userName: mail, displayName: 'Scim keeper', active: true, emails: [{ type: 'work', value: mail, primary: true }] }, { token: SCIM_TOKEN }), 'create the SCIM account').id as string;
      const scimCreate = async (key: string) => w.ok(await w.http('/scim/v2/Groups', 'POST', { schemas: [SCHEMA], externalId: key, displayName: `SCIM ${key}`, members: [{ value: synced }] }, { token: SCIM_TOKEN }), `create ${key} through SCIM`);

      const apiCreate = async (key: string) => {
        w.ok(await w.http('/api/groups', 'POST', { key, name: `API ${key}` }, admin), `create ${key}`);
        w.ok(await w.http(`/api/groups/${encodeURIComponent(key)}/managers/${w.admin.id}`, 'PUT', {}, admin), `appoint the administrator manager of ${key}`);
        w.ok(await w.http(`/api/groups/${encodeURIComponent(key)}/members/user/${local}`, 'PUT', undefined, admin), `add the member to ${key}`);
      };

      const keys: { key: string; what: string; member: string; scim: boolean }[] = [];

      const make = async (key: string, what: string, via: 'api' | 'scim') => {
        await (via === 'api' ? apiCreate : scimCreate)(key);
        w.ok(await w.http(`/api/nodes/${space}/grants/group/${encodeURIComponent(key)}`, 'PUT', { role: 'viewer' }, admin), `grant to ${key}`);
        keys.push({ key, what, member: via === 'api' ? local : synced, scim: via === 'scim' });
      };

      await make('control-team', 'a plain key', 'api');
      await make('anchor-team', 'a plain key, the other group', 'api');
      const anchorId = await natOf('anchor-team');
      const ownApi = `alpha#deleted-${await nextNat()}`;
      await make(ownApi, 'its own kernel id, made through the API', 'api');
      assert.equal(await natOf(ownApi), Number(ownApi.split('-').at(-1)), `${ownApi} names its own kernel id`);
      const ownScim = `bravo#deleted-${await nextNat()}`;
      await make(ownScim, 'its own kernel id, made through SCIM', 'scim');
      assert.equal(await natOf(ownScim), Number(ownScim.split('-').at(-1)), `${ownScim} names its own kernel id`);
      await make(`charlie#deleted-${anchorId}`, "another live group's kernel id", 'api');
      await make('delta#deleted-4242', 'an unused number', 'scim');

      /** Each group answers to its key with its member and its grant, in the API and in SCIM, and no response calls it retired. */
      const check = async (phase: string) => {
        const scimGroups = await w.scimGroups();
        const grants = w.ok(await w.http(`/api/nodes/${space}/grants`, 'GET', undefined, admin), `${phase}: grants`).grants as Json[];
        const audit = w.ok(await w.http(`/api/nodes/${space}/audit`, 'GET', undefined, admin), `${phase}: audit`).entries as Json[];
        const failures: string[] = []; // every group is checked, so a failure names the groups that lost their binding

        for (const { key, what, member, scim } of keys) try {
          const label = `${phase}: ${key} (${what})`;
          const read = await w.http(`/api/groups/${encodeURIComponent(key)}`, 'GET', undefined, admin);
          assert.equal(read.status, 200, `${label}: GET /api/groups answers ${read.status} ${read.text.slice(0, 160)}`);
          assert.ok((read.body.members as Json[]).some((m) => m.subject === member), `${label}: the API lists the member: ${read.text.slice(0, 300)}`);

          if (scim) { // SCIM shows only synced groups: a group made through the API is not in it
            const one = await w.http(`/scim/v2/Groups/${encodeURIComponent(key)}`, 'GET', undefined, { token: SCIM_TOKEN });
            assert.equal(one.status, 200, `${label}: SCIM GET answers ${one.status} ${one.text.slice(0, 160)}`);
            const listed = scimGroups.find((g) => g.id === key);
            assert.ok(listed, `${label}: SCIM lists the group`);
            assert.ok((listed.members ?? []).some((m) => m.value === member), `${label}: SCIM lists the member: ${JSON.stringify(listed)}`);
          } else assert.ok(!scimGroups.some((g) => g.id === key), `${label}: SCIM does not list a local group`);
          assert.equal(grants.filter((f) => f.relation?.$ === 'GrantGroup' && f.subject === key && f.value === VIEWER).length, 1, `${label}: the space grant is shown under the key`);
          const grantee = audit.find((e) => e.command?.$ === 'Grant' && e.command.grantee?.id === key)?.command.grantee;
          assert.deepEqual([grantee?.$, grantee?.retired], ['Group', undefined], `${label}: the audit shows a live group: ${JSON.stringify(grantee)}`);
        } catch (error) { failures.push(error instanceof Error ? error.message.split('\n')[0].slice(0, 220) : String(error)); }

        assert.equal(failures.length, 0, `${failures.length} of ${keys.length} groups failed: ${failures.join(' | ')}`);
        assert.equal(scimGroups.filter((g) => keys.some((k) => k.scim && k.key === g.id)).length, keys.filter((k) => k.scim).length, `${phase}: SCIM lists each synced group once`);
      };

      await check('before the restart');
      const replayed = (await w.db.query("DELETE FROM schema_migrations WHERE name LIKE '069\\_%'")).rowCount;
      note(`${replayed} migration 069 row(s) removed to replay it at the start`);
      await c.stack.restart();
      await check('after the restart');
    } },
  ];
}

export const keepGroups: Group[] = [{ name: 'fix3-keep', ids: ['N3'], cases }];
