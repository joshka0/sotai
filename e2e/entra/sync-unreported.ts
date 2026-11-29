// C2: every assigned group member who does not end up in the group is in the run result with the object id and a reason.
// A disabled Entra user with no wiki account is not provisioned, so such a member never reaches the group.

import assert from 'node:assert/strict';
import { note, type Case } from '../theme/evidence.ts';
import type { Ctx, Group } from './types.ts';
import { dump, found, okRun, same, settle } from './syncUtil.ts';
import type { Run, World } from './world.ts';

function cases(w: World, _c: Ctx): Case[] {
  const f = w.fake;
  const members = async (key: string) => ((await w.scimGroups()).find((g) => g.id === key)?.members ?? []).map((m) => m.value).sort();

  return [{ id: 'C2', name: 'an assigned group with a disabled Entra user who has no wiki account: the result names the object id with a reason, the user is not provisioned, and an unchanged second run reports it again and writes nothing', run: async () => {
    await settle(w);
    const enabled = w.graphUser('c2-enabled', {}, false);
    const absent = w.graphUser('c2-disabled-newcomer', { accountEnabled: false }, false);
    const team = f.addGroup('Newcomer team', [enabled.id, absent.id]); f.assign(team.id);
    const reportOf = (run: Run, oid: string) => run.refused.find((r) => same(r.target, oid));
    const wikiId = async (oid: string) => (await w.userByOid(oid))?.id;

    const first = await w.runSync();
    assert.equal(first.outcome, 'ok', dump(first));
    const named = reportOf(first, absent.id);
    assert.ok(named, `the run result names the disabled member by object id: ${JSON.stringify(first.refused)}`);
    assert.ok(typeof named.reason === 'string' && named.reason.trim().length > 2, `the report carries a reason: ${JSON.stringify(named)}`);
    assert.equal(first.refused.filter((r) => same(r.target, absent.id)).length, 1, 'the member is reported once');
    assert.equal(await w.userByOid(absent.id), undefined, 'the disabled newcomer is not provisioned');
    assert.equal((await w.entraAccounts(absent.id)).length, 0, 'no account row for the disabled newcomer');
    assert.equal(await w.count('SELECT count(*) n FROM users WHERE lower(email) = $1', [absent.mail!.toLowerCase()]), 0, 'no user row for the disabled newcomer');
    assert.equal(first.counts.provision, 1, `control: the enabled member is provisioned: ${dump(first)}`);
    assert.deepEqual(await members(team.id), [(await wikiId(enabled.id))!], 'control: the group has the enabled member only');
    assert.equal(reportOf(first, enabled.id), undefined, 'control: the enabled member is not reported');

    const log = await w.count('SELECT count(*) n FROM authorization_log'), before = await w.fingerprint();

    for (let i = 1; i <= 2; i++) {
      const again = await w.runSync();
      assert.equal(again.outcome, 'ok', dump(again));
      assert.deepEqual(again.counts, {}, `unchanged run ${i} applied ${JSON.stringify(again.counts)}`);
      assert.deepEqual(reportOf(again, absent.id), named, `unchanged run ${i} does not report the member as before: ${JSON.stringify(again.refused)}`);
      assert.equal(await w.count('SELECT count(*) n FROM authorization_log'), log, `unchanged run ${i} wrote kernel events`);
      assert.equal(await w.fingerprint(), before, `unchanged run ${i} wrote rows`);
    }

    // A member who has an account and is disabled later stays in the group: every assigned member is in the group or in the report, never both.
    const departed = w.graphUser('c2-departed', {}, false); team.members.push(departed.id);
    await okRun(w, 'the departing member joins');
    departed.accountEnabled = false;
    const left = await okRun(w, 'the member is disabled in Graph');
    assert.equal(left.counts.disable, 1, dump(left));
    const inGroup = await members(team.id);

    for (const user of [enabled, departed, absent]) {
      const id = await wikiId(user.id);
      const has = id !== undefined && inGroup.includes(id);
      assert.equal(has, reportOf(left, user.id) === undefined, `${user.id}: in the group ${has}, reported ${reportOf(left, user.id) !== undefined}`);
    }

    assert.ok(reportOf(left, absent.id), 'the newcomer is still reported');

    // Control: once the newcomer is enabled in Graph, the sync provisions them and stops reporting them.
    absent.accountEnabled = true;
    const enabledNow = await okRun(w, 'the newcomer is enabled');
    assert.equal(reportOf(enabledNow, absent.id), undefined, 'an enabled member is not reported');
    assert.ok((await members(team.id)).includes((await wikiId(absent.id))!), 'the enabled newcomer joined the group');
    note(`reported ${absent.id}: ${named.reason}`);
  } }];
}

export const unreportedGroups: Group[] = [{ name: 'fix2-unreported', ids: ['C2'], cases }];
