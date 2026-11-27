// G7 and G8: a refused item does not abort the run; a Graph failure changes nothing.

import assert from 'node:assert/strict';
import type { Case } from '../theme/evidence.ts';
import { note } from '../theme/evidence.ts';
import type { Ctx } from './types.ts';
import { dump, found, okRun, settle } from './syncUtil.ts';
import { BOOTSTRAP_EMAIL } from './stack.ts';
import type { World } from './world.ts';

export function faultCases(w: World, _c: Ctx): Case[] {
  const f = w.fake;

  /** Pending work for a run: a new user to provision and a synced user to disable. Returns what a good run must then do. */
  async function pending() {
    await settle(w);
    const victim = w.graphUser('victim');
    const bystanders = [w.graphUser('bystander-a'), w.graphUser('bystander-b')]; // three assignments: two pages
    await okRun(w, 'provision the victim');
    victim.accountEnabled = false;
    const newcomer = w.graphUser('newcomer');

    return { victim, newcomer, bystanders, check: async () => {
      const users = await w.scimUsers();
      assert.ok(found(users, newcomer.id), 'control: the pending newcomer is provisioned by a good run');
      assert.equal(found(users, victim.id)?.active, false, 'control: the pending disable is applied by a good run');
    } };
  }

  async function failsAndChangesNothing(label: string, arm: () => void, expectError?: RegExp) {
    const p = await pending();
    const before = await w.fingerprint();
    arm();
    const run = await w.runSync();
    assert.equal(run.outcome, 'failed', `${label}: ${dump(run)}`);
    assert.ok(run.error, `${label}: a failed run says why`);

    if (expectError) assert.match(run.error!, expectError);
    assert.deepEqual(run.counts, {}, `${label}: counts ${JSON.stringify(run.counts)}`);
    assert.equal(await w.fingerprint(), before, `${label}: the failed run changed users, accounts, audit_log or authorization_log`);
    assert.equal((await w.syncStatus()).last.outcome, 'failed');
    f.clearFaults();
    await okRun(w, `${label}: run after the failure`);
    await p.check();
  }

  return [
    { id: 'G7', name: 'a kernel refusal for one item skips it, is listed with a reason, and the other items are applied', run: async () => {
      await settle(w);
      const before = w.graphUser('before-the-refusal');
      const twin = w.graphUser('admin-twin', { mail: BOOTSTRAP_EMAIL }); // the work email of an instance admin: convert is refused
      const after = w.graphUser('after-the-refusal');
      const run = await w.runSync();
      assert.equal(run.outcome, 'ok', `the refusal must not end the run: ${dump(run)}`);
      const users = await w.scimUsers();
      assert.ok(found(users, before.id) && found(users, after.id), 'items before and after the refused one are applied');
      assert.equal(found(users, twin.id), undefined, 'the admin account is not converted');
      assert.equal(run.refused.length, 1, `refused: ${JSON.stringify(run.refused)}`);
      assert.ok(run.refused[0].reason.length > 0, 'the refusal carries a reason');
      assert.ok(JSON.stringify(run.refused[0]).includes(twin.id) || run.refused[0].kind === 'convert', 'the refusal names the item');
      assert.deepEqual((await w.syncStatus()).last.refused, run.refused, 'the status endpoint shows the same refusal');
      const admin = await w.passwordLogin(BOOTSTRAP_EMAIL);
      assert.equal(admin.status, 200, 'the admin keeps their password');
    } },

    { id: 'G8', name: 'a Graph 500 on the assignment list changes nothing', run: () => failsAndChangesNothing('500', () => f.failWith(/appRoleAssignedTo/, 500, 99), /500/) },
    { id: 'G8', name: 'a rejected Graph token request changes nothing', run: () => failsAndChangesNothing('bad token', () => { f.tokenFault = 401; }, /401/) },
    { id: 'G8', name: 'Graph rejecting the access token changes nothing', run: () => failsAndChangesNothing('401 from Graph', () => f.failWith(/servicePrincipals\(/, 401, 99), /401/) },
    { id: 'G8', name: 'a broken second page of the assignments (500) changes nothing', run: () => failsAndChangesNothing('page 500', () => f.failWith(/appRoleAssignedTo.*skiptoken=2/, 500, 99), /500/) },
    { id: 'G8', name: 'a second page that is not JSON changes nothing', run: () => failsAndChangesNothing('page not JSON', () => f.answerWith(/appRoleAssignedTo.*skiptoken=2/, '<html>gateway</html>', 99)) },
    { id: 'G8', name: 'a second page without a value list changes nothing', run: () => failsAndChangesNothing('page without value', () => f.answerWith(/appRoleAssignedTo.*skiptoken=2/, JSON.stringify({ error: { code: 'Throttled' } }), 99)) },
    { id: 'G8', name: 'a page whose items have the wrong shape changes nothing', run: () => failsAndChangesNothing('wrong shape', () => f.answerWith(/appRoleAssignedTo.*skiptoken=2/, JSON.stringify({ value: [{ principalId: 42 }] }), 99)) },
    { id: 'G8', name: 'a failure while reading the members of an assigned group changes nothing', run: async () => {
      await settle(w);
      const members = [1, 2, 3].map((n) => w.graphUser(`member-${n}`, {}, false));
      const group = f.addGroup('Fault team', members.map((m) => m.id)); f.assign(group.id);
      const p = await pending();
      const before = await w.fingerprint();
      f.failWith(/transitiveMembers.*skiptoken=2/, 500, 99);
      const run = await w.runSync();
      assert.equal(run.outcome, 'failed', dump(run));
      assert.equal(await w.fingerprint(), before, 'a failure on page 2 of the members changed something');
      f.clearFaults();
      await okRun(w, 'run after the failure');
      await p.check();
    } },

    { id: 'G8', name: 'a 429 with Retry-After is waited out and retried; the run succeeds', run: async () => {
      const p = await pending();
      f.failWith(/appRoleAssignedTo/, 429, 2, '1');
      const mark = f.mark();
      const run = await okRun(w, 'throttled twice');
      const hits = f.since(mark, /appRoleAssignedTo/).filter((r) => r.method === 'GET');
      assert.ok(hits.length >= 3, `three tries expected on the throttled path, saw ${hits.length}`);
      const gaps = hits.slice(1, 3).map((h, i) => h.at - hits[i].at);
      assert.ok(gaps.every((g) => g >= 900), `Retry-After: 1 must be honoured, gaps were ${gaps.join(', ')} ms`);
      assert.ok(run.error === null);
      await p.check();
      note(`429 gaps ${gaps.join(', ')} ms`);
    } },
    { id: 'G8', name: 'a 503 with Retry-After on a user lookup is retried too', run: async () => {
      const p = await pending();
      f.failWith(/GET \/v1\.0\/users\//, 503, 1, '1');
      await okRun(w, 'one 503');
      await p.check();
    } },
    { id: 'G8', name: 'a Graph that throttles for ever ends the run as failed after at most three tries, and changes nothing', run: async () => {
      const p = await pending();
      const before = await w.fingerprint();
      f.failWith(/appRoleAssignedTo/, 429, 99, '1');
      const mark = f.mark();
      const run = await w.runSync();
      const hits = f.since(mark, /appRoleAssignedTo/).filter((r) => r.method === 'GET');
      assert.equal(run.outcome, 'failed', dump(run));
      assert.ok(hits.length >= 2 && hits.length <= 3, `1 to 3 tries expected (at most 3 per request), saw ${hits.length}`);
      assert.equal(await w.fingerprint(), before);
      f.clearFaults();
      await okRun(w, 'run after the throttle');
      await p.check();
    } },
  ];
}
