// N2: a deleted group that is created again gives up its key to a new group. A second group whose key looks like the
// retirement key of round 1 (`<key>#deleted-<id>`) must not stop that, and neither group's history changes.

import assert from 'node:assert/strict';
import { note, type Case } from '../theme/evidence.ts';
import type { Ctx, Group } from './types.ts';
import { SCIM_TOKEN } from './stack.ts';
import { okRun, settle } from './syncUtil.ts';
import type { World } from './world.ts';

const SCHEMA = 'urn:ietf:params:scim:schemas:core:2.0:Group';

function cases(w: World, _c: Ctx): Case[] {
  const f = w.fake;
  const admin = { cookie: w.admin.cookie };

  const nat = async (key: string) => {
    const rows = await w.rows<{ nat: string }>("SELECT nat FROM authorization_ids WHERE kind = 'group' AND id = $1", [key]);

    return rows.length ? Number(rows[0].nat) : undefined;
  };

  const bindingsOf = (n: number) => w.rows<{ kind: string; id: string }>("SELECT kind, id FROM authorization_ids WHERE nat = $1 AND kind LIKE 'group%'", [n]);

  const nameOf = async (key: string) =>
    (await w.rows<{ name: string | null }>("SELECT metadata->>'displayName' AS name FROM authorization_ids WHERE kind = 'group' AND id = $1", [key]))[0]?.name;

  const scimCreate = (key: string, name: string) =>
    w.http('/scim/v2/Groups', 'POST', { schemas: [SCHEMA], externalId: key, displayName: name }, { token: SCIM_TOKEN });

  const scimDelete = (key: string) => w.http(`/scim/v2/Groups/${encodeURIComponent(key)}`, 'DELETE', undefined, { token: SCIM_TOKEN });
  const localCreate = (key: string, name: string) => w.http('/api/groups', 'POST', { key, name }, admin);
  const localDelete = (key: string) => w.http(`/api/groups/${encodeURIComponent(key)}`, 'DELETE', undefined, admin);

  const status = (wire: { status: number; text: string }, want: number, what: string) =>
    assert.equal(wire.status, want, `${what}: ${wire.status} ${wire.text.slice(0, 240)}`);

  const deleted = (wire: { status: number; text: string }, what: string) =>
    assert.ok(wire.status === 200 || wire.status === 204, `${what}: ${wire.status} ${wire.text.slice(0, 240)}`);

  /** The group `key` exists; occupy the key that round 1 gave its retirement; delete the group; `recreate` it; check both histories. */
  const cycle = async (
    key: string,
    i: number,
    decoy: 'local' | 'scim' | undefined,
    remove: () => Promise<{ status: number; text: string }>,
    recreate: () => Promise<{ status: number; text: string }>,
  ) => {
    const n = (await nat(key))!;
    assert.ok(Number.isInteger(n), `${key} has a kernel id`);

    const decoyKey = `${key}#deleted-${n}`,
      decoyName = `Decoy ${i} of ${key}`;

    let decoyNat: number | undefined;

    if (decoy) {
      status(await (decoy === 'local' ? localCreate : scimCreate)(decoyKey, decoyName), 201, `create the group keyed ${decoyKey}`);
      decoyNat = await nat(decoyKey);
      assert.ok(decoyNat !== undefined && decoyNat !== n, 'the decoy is a group of its own');
    }

    deleted(await remove(), `delete ${key}`);
    status(await recreate(), 201, `create ${key} again${decoy ? ` while ${decoyKey} exists` : ''}`);
    const m = await nat(key);
    assert.ok(m !== undefined && m > n, `${key} is a new group: kernel id ${n} then ${m}`);
    const old = await bindingsOf(n);
    assert.equal(old.length, 1, `the old group keeps exactly one binding: ${JSON.stringify(old)}`);
    assert.notEqual(old[0].id, key, 'the old kernel id no longer answers to the live key');

    if (decoyNat !== undefined) {
      assert.equal(await nat(decoyKey), decoyNat, `${decoyKey} keeps its kernel id`);
      assert.equal(await nameOf(decoyKey), decoyName, `${decoyKey} keeps its name`);
      assert.equal((await bindingsOf(decoyNat)).length, 1);
    }

    return { n, m };
  };

  return [
    {
      id: 'N2',
      name: 'SCIM: group "team" is deleted and created again three times, each time while a group keyed "team#deleted-<id>" exists: 201 and a new group, the other group untouched, the old group keeps its kernel id',
      run: async () => {
        status(await scimCreate('plain-team', 'Team plain'), 201, 'control group');
        await cycle(
          'plain-team',
          0,
          undefined,
          () => scimDelete('plain-team'),
          () => scimCreate('plain-team', 'Team plain again'),
        );
        status(await scimCreate('team', 'Team 0'), 201, 'create team');
        const ids: number[] = [];

        for (let i = 1; i <= 3; i++) {
          const { m } = await cycle(
            'team',
            i,
            'scim',
            () => scimDelete('team'),
            () => scimCreate('team', `Team ${i}`),
          );

          ids.push(m);
          assert.equal((await w.scimGroups()).find((g) => g.id === 'team')?.displayName, `Team ${i}`);
        }

        assert.equal(new Set(ids).size, 3, 'each recreation is a new group');
        assert.equal(
          await w.count("SELECT count(*) n FROM authorization_ids WHERE kind = 'group' AND id LIKE 'team#deleted-%'"),
          3,
          'the three other groups are untouched',
        );
        note(`kernel ids of "team": ${ids.join(', ')}`);
      },
    },
    {
      id: 'N2',
      name: 'a local group "local-team" is deleted and created again through SCIM, then through SCIM again, each time while a local group keyed "local-team#deleted-<id>" exists',
      run: async () => {
        status(await localCreate('local-team', 'Team local'), 201, 'create local-team');
        await cycle(
          'local-team',
          1,
          'local',
          () => localDelete('local-team'),
          () => scimCreate('local-team', 'Team local, synced'),
        );
        await cycle(
          'local-team',
          2,
          'local',
          () => scimDelete('local-team'),
          () => scimCreate('local-team', 'Team local, synced again'),
        );
        assert.equal((await w.scimGroups()).find((g) => g.id === 'local-team')?.displayName, 'Team local, synced again');
      },
    },
    {
      id: 'N2',
      name: 'Graph: a synced group with an Entra id is unassigned and assigned again three times, each time while a local group keyed "<id>#deleted-<kernel id>" exists: the run is ok with one created group, the other group is untouched',
      run: async () => {
        await settle(w);
        const team = f.addGroup('Retire board', []);
        f.assign(team.id);
        await okRun(w, 'create the group');

        for (let i = 1; i <= 3; i++) {
          const n = (await nat(team.id))!;
          const decoyKey = `${team.id}#deleted-${n}`;
          status(await localCreate(decoyKey, `Local decoy ${i}`), 201, 'create the local group');
          f.unassign(team.id);
          const gone = await okRun(w, `unassign ${i}`);
          assert.equal(gone.counts.deleteGroup, 1, JSON.stringify(gone.counts));
          f.assign(team.id);
          const back = await okRun(w, `assign again ${i}`);
          assert.equal(back.counts.createGroup, 1, `a new group is created: ${JSON.stringify(back)}`);
          assert.deepEqual(back.refused, []);
          const m = await nat(team.id);
          assert.ok(m !== undefined && m > n, `a new kernel id: ${n} then ${m}`);
          assert.equal((await bindingsOf(n)).length, 1, 'the old group keeps one binding');
          assert.equal(await nameOf(decoyKey), `Local decoy ${i}`, 'the local group is untouched');
          assert.equal((await w.http(`/api/groups/${encodeURIComponent(decoyKey)}`, 'GET', undefined, admin)).status, 200, 'the local group is readable');
        }

        assert.equal((await w.scimGroups()).filter((g) => g.id === team.id).length, 1, 'one group answers to the Entra id');
        assert.deepEqual((await okRun(w, 'unchanged run')).counts, {}, 'a run after the last recreation applies nothing');
      },
    },
  ];
}

export const retireGroups: Group[] = [{ name: 'fix2-retire', ids: ['N2'], cases }];
