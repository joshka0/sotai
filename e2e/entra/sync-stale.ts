// C1: Apply held changes sends the digest of the plan the admin saw. A fresh plan with another digest is never applied,
// also when it is below the hold threshold: the run ends held with the new plan, a null hold reason and the new digest.

import assert from 'node:assert/strict';
import { note, type Case } from '../theme/evidence.ts';
import type { Ctx, Group } from './types.ts';
import { dump, found, okRun } from './syncUtil.ts';
import { idsOf, provision } from './sync-hold.ts';
import type { World } from './world.ts';

const DIGEST = /^[0-9a-f]{64}$/;

function apiCases(w: World, _c: Ctx): Case[] {
  return [{ id: 'C1', name: 'Apply held changes with the digest of an old plan applies nothing when the fresh plan is below the cap (11 removals shown, 10 now): held, no hold reason, a new digest; the new digest applies exactly the new plan', run: async () => {
    const users = await provision(w, 14, 'stale'); // the cap is max(10, 10 % of 14) = 10
    users.slice(0, 11).forEach((u) => { u.accountEnabled = false; });
    const held = await w.runSync();
    assert.equal(held.outcome, 'held', `control: 11 removals are held: ${dump(held)}`);
    assert.equal(held.holdReason, 'cap');
    const shown = held.planDigest!;
    assert.match(shown, DIGEST);

    users[0].accountEnabled = true; // Graph moves on: the fresh plan removes 10, which needs no hold
    const remaining = users.slice(1, 11);
    const remainingIds = await idsOf(w, remaining);
    const before = await w.fingerprint();
    const stale = await w.runSync(w.admin, shown);
    assert.equal(stale.outcome, 'held', `a confirmation of an old plan must not apply the new one: ${dump(stale)}`);
    assert.equal(stale.holdReason, null, 'the fresh plan is below the cap, so it has no hold reason');
    assert.deepEqual(stale.counts, {}, 'a held run applies nothing');
    assert.match(stale.planDigest ?? '', DIGEST, 'the admin gets a digest to review');
    assert.notEqual(stale.planDigest, shown, 'the new plan has a new digest');
    assert.deepEqual(stale.held.map((h) => h.target).sort(), remainingIds, 'the run lists the removals of the new plan');
    assert.equal(await w.fingerprint(), before, 'zero domain writes: the old confirmation changed the wiki');
    const reviewed = stale.planDigest!;

    assert.equal((await w.runSync(w.admin, shown)).planDigest, reviewed, 'control: the same old digest gets the same new plan again');
    assert.equal(await w.fingerprint(), before);

    // A fresh plan that only adds a user is not held either, and the old digest does not apply it.
    const joiner = w.graphUser('stale-joiner');
    const grown = await w.runSync(w.admin, reviewed);
    assert.equal(grown.outcome, 'held', `a plan that gained a provision is not the reviewed plan: ${dump(grown)}`);
    assert.equal(grown.holdReason, null);
    assert.notEqual(grown.planDigest, reviewed);
    assert.equal(await w.fingerprint(), before, 'the digest of the 10 removals applied a plan that also provisions a user');
    assert.equal(found(await w.scimUsers(), joiner.id), undefined, 'the new user is not provisioned by an old confirmation');

    const applied = await w.runSync(w.admin, grown.planDigest!);
    assert.equal(applied.outcome, 'ok', `control: the digest of the plan on the screen applies it: ${dump(applied)}`);
    assert.equal(applied.counts.disable, 10, dump(applied));
    assert.equal(applied.counts.provision, 1, dump(applied));
    const after = await w.scimUsers();

    for (const u of remaining) assert.equal(found(after, u.id)?.active, false, 'a removal of the confirmed plan is applied');

    for (const u of [users[0], ...users.slice(11)]) assert.equal(found(after, u.id)?.active, true, 'a user outside the confirmed plan stays enabled');
    assert.ok(found(after, joiner.id), 'the user of the confirmed plan is provisioned');
    assert.deepEqual((await okRun(w, 'a run after the confirmation')).counts, {});
    note('old digest: held, holdReason null, new digest, no writes (twice); the new digest applied 10 disables and 1 provision');
  } }];
}

export const staleGroups: Group[] = [{ name: 'fix2-stale', ids: ['C1'], cases: apiCases }];
