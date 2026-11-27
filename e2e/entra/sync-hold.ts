// G9: the safety stop. More than max(10, 10 % of the synced users) disables and
// deletes, or an empty scope on an instance with synced users, are held.

import assert from 'node:assert/strict';
import type { Case } from '../theme/evidence.ts';
import { note } from '../theme/evidence.ts';
import type { Ctx } from './types.ts';
import { dump, found, okRun } from './syncUtil.ts';
import type { GUser } from './fakeEntra.ts';
import type { World } from './world.ts';

export const idsOf = async (w: World, users: GUser[]) => {
  const all = await w.scimUsers();

  return users.map((u) => found(all, u.id)!.id).sort();
};

/** Provision `n` users and check the wiki has them all. */
export async function provision(w: World, n: number, label: string) {
  const users = Array.from({ length: n }, (_, i) => w.graphUser(`${label}-${i}`));
  const run = await okRun(w, `provision ${n}`);
  assert.equal(run.counts.provision, n, dump(run));

  return users;
}

/** Walks the cap at `cap` removals: exactly `cap` apply, `cap + 1` are held and listed, and Apply held changes applies only the plan it was shown. */
async function capWalk(w: World, users: GUser[], cap: number) {
  const f = w.fake;
  const edge = users.slice(0, cap);
  edge.forEach((u) => {
    u.accountEnabled = false;
  });
  const exact = await w.runSync();
  assert.equal(exact.outcome, 'ok', `exactly ${cap} removals must apply: ${dump(exact)}`);
  assert.equal(exact.counts.disable, cap);

  const over = users.slice(cap, 2 * cap + 1);
  const overIds = await idsOf(w, over);
  const split = Math.ceil(over.length / 2);
  over.slice(0, split).forEach((u) => {
    u.accountEnabled = false;
  });
  over.slice(split).forEach((u) => f.deleteUser(u.id)); // disables and deletes both count
  const before = await w.fingerprint();
  const held = await w.runSync();
  assert.equal(held.outcome, 'held', `${cap + 1} removals must be held: ${dump(held)}`);
  assert.equal(held.holdReason, 'cap');
  assert.deepEqual(held.counts, {}, 'a held run applies nothing');
  assert.deepEqual(held.held.map((h) => h.target).sort(), overIds, 'the held list names exactly the users the run would remove');
  assert.equal(await w.fingerprint(), before, 'a held run changed the wiki');
  assert.equal((await w.runSync()).outcome, 'held', 'a plain run does not confirm a held plan');
  assert.equal(await w.fingerprint(), before);

  // Graph moves on: one more user is disabled. The admin confirms with the digest of the plan they were shown.
  const shown = held.planDigest;
  assert.match(shown ?? '', /^[0-9a-f]{64}$/, 'a held run carries the digest of its plan');
  assert.equal((await w.runSync()).planDigest, shown, 'an unchanged plan has an unchanged digest');
  const extra = users[2 * cap + 1];
  extra.accountEnabled = false;
  const changed = await w.runSync(w.admin, shown!);
  assert.equal(changed.outcome, 'held', `a changed plan must not be applied by the old digest: ${dump(changed)}`);
  assert.equal(changed.held.length, over.length + 1);
  assert.notEqual(changed.planDigest, shown, 'the plan changed, so does its digest');
  assert.equal(await w.fingerprint(), before, 'Apply held changes applied a plan that was not shown');
  extra.accountEnabled = true;
  const reverted = await w.runSync(w.admin, changed.planDigest!);
  assert.equal(reverted.outcome, 'held', `the digest of the plan with one more removal does not confirm the shown plan: ${dump(reverted)}`);
  assert.equal(await w.fingerprint(), before);
  assert.equal((await w.runSync(w.admin, '0'.repeat(64))).outcome, 'held', 'an unknown digest confirms nothing');

  const applied = await w.runSync(w.admin, shown!);
  assert.equal(applied.outcome, 'ok', dump(applied));
  assert.equal(applied.appliedHeld, true);
  assert.equal((applied.counts.disable ?? 0) + (applied.counts.delete ?? 0), over.length);
  const after = await w.scimUsers();

  for (const u of over.slice(0, split)) assert.equal(found(after, u.id)?.active, false, 'a confirmed disable is applied');

  for (const u of over.slice(split)) assert.equal(found(after, u.id), undefined, 'a confirmed delete is applied');
  assert.equal(found(after, extra.id)?.active, true, 'the user outside the shown plan stays enabled');
  note(`cap ${cap}: ${cap} applied, ${cap + 1} held, confirmation applied ${over.length}`);
}

export const holdGroups = [
  {
    name: 'hold-cap',
    ids: ['G9'],
    cases: (w: World, _c: Ctx): Case[] => [
      {
        id: 'G9',
        name: 'cap of 10 (30 synced users): 10 removals apply, 11 are held and listed; Apply held changes applies only the shown plan',
        run: async () => {
          const users = await provision(w, 30, 'cap');
          await capWalk(w, users, 10);
        },
      },
    ],
  },
  {
    name: 'hold-percent',
    ids: ['G9'],
    cases: (w: World, _c: Ctx): Case[] => [
      {
        id: 'G9',
        name: 'cap of 10 % (120 synced users, cap 12): 12 removals apply, 13 are held',
        run: async () => {
          const users = await provision(w, 120, 'pct');
          await capWalk(w, users, 12);
        },
      },
    ],
  },
  {
    name: 'hold-empty',
    ids: ['G9'],
    cases: (w: World, _c: Ctx): Case[] => [
      {
        id: 'G9',
        name: 'an empty scope is held when the wiki has synced users (not when it has none), and confirming applies it',
        run: async () => {
          const none = await w.runSync();
          assert.equal(none.outcome, 'ok', `no synced users and no assignments is not a stop: ${dump(none)}`);
          const users = await provision(w, 3, 'empty');
          const ids = await idsOf(w, users);

          for (const u of users) w.fake.unassign(u.id);
          const before = await w.fingerprint();
          const held = await w.runSync();
          assert.equal(held.outcome, 'held', dump(held));
          assert.equal(held.holdReason, 'empty_scope');
          assert.deepEqual(held.held.map((h) => h.target).sort(), ids);
          assert.equal(await w.fingerprint(), before, 'an empty scope applied something');
          const applied = await w.runSync(w.admin, held.planDigest!);
          assert.equal(applied.outcome, 'ok', dump(applied));
          assert.equal(applied.counts.disable, 3);
        },
      },
    ],
  },
  {
    name: 'hold-values',
    ids: ['T1'],
    cases: (w: World, _c: Ctx): Case[] => [
      {
        id: 'T1',
        name: 'a held plan is confirmed only by its own digest: the same targets with other members, group name or user name are not applied; the digest the admin saw applies exactly that plan',
        run: async () => {
          const f = w.fake;
          const users = await provision(w, 14, 'val');
          const [a, b, c] = users;
          const team = f.addGroup('Value team', [a.id, b.id]);
          f.assign(team.id);
          await okRun(w, 'create the group');
          const group = async () => (await w.scimGroups()).find((g) => g.id === team.id)!;
          const members = async (us: GUser[]) => idsOf(w, us);

          // 11 disables are over the cap of 10. The same plan renames the group, changes its members and renames a user.
          users.slice(3).forEach((u) => {
            u.accountEnabled = false;
          });
          team.displayName = 'Value team renamed';
          team.members = [a.id, c.id];
          a.displayName = 'Renamed Person';
          const held = await w.runSync();
          assert.equal(held.outcome, 'held', dump(held));
          const shown = held.planDigest!;
          assert.match(shown, /^[0-9a-f]{64}$/);
          const before = await w.fingerprint();

          // Each change keeps the kind and target of every command and moves only a value.
          const mutations: [string, () => void, () => void][] = [
            [
              'other members of the same group',
              () => {
                team.members = [b.id, c.id];
              },
              () => {
                team.members = [a.id, c.id];
              },
            ],
            [
              'another group name',
              () => {
                team.displayName = 'Value team, third name';
              },
              () => {
                team.displayName = 'Value team renamed';
              },
            ],
            [
              'another user name',
              () => {
                a.displayName = 'Other Person';
              },
              () => {
                a.displayName = 'Renamed Person';
              },
            ],
          ];

          for (const [what, change, revert] of mutations) {
            change();
            const run = await w.runSync(w.admin, shown);
            assert.equal(run.outcome, 'held', `${what}: the old digest applied a changed plan: ${dump(run)}`);
            assert.notEqual(run.planDigest, shown, `${what}: the digest ignores the value`);
            assert.equal(await w.fingerprint(), before, `${what}: the wiki changed`);
            revert();
          }

          assert.equal((await w.runSync()).planDigest, shown, 'control: with every change reverted the plan has the shown digest again');

          const applied = await w.runSync(w.admin, shown);
          assert.equal(applied.outcome, 'ok', dump(applied));
          assert.equal(applied.appliedHeld, true);
          assert.equal(applied.counts.disable, 11);
          const after = await group();
          assert.equal(after.displayName, 'Value team renamed');
          assert.deepEqual((after.members ?? []).map((m) => m.value).sort(), await members([a, c]), 'the group has the members of the shown plan');
          assert.equal(found(await w.scimUsers(), a.id)?.displayName, 'Renamed Person');
          note('three value changes with unchanged targets were not confirmed by the digest of the shown plan; the shown plan then applied');
        },
      },
    ],
  },
];
