// G10 (two runs at once) and G11 (first sign-in racing a run), against PostgreSQL
// with two servers on one database. Each case counts its rounds in the report.

import assert from 'node:assert/strict';
import type { Case } from '../theme/evidence.ts';
import { note } from '../theme/evidence.ts';
import type { Ctx } from './types.ts';
import { dump, found, mailOf, okRun, settle } from './syncUtil.ts';
import { sleep, type World } from './world.ts';

export const ROUNDS = { lockHeld: 30, lockFree: 40, signInProbe: 12, signInPaused: 12, signInFree: 120 };

export function raceCases(w: World, c: Ctx): Case[] {
  const f = w.fake;
  const identity = (u: { id: string; mail: string | null; userPrincipalName: string; displayName: string | null }) => ({ email: mailOf(u as never), oid: u.id, name: u.displayName ?? 'Racer' });

  /** Exactly one user and one Entra account for the object id, bound to the user the sign-in saw. */
  async function oneAccount(u: { id: string; mail: string | null; userPrincipalName: string }, signedIn?: string) {
    const accounts = await w.entraAccounts(u.id);
    assert.equal(accounts.length, 1, `${accounts.length} Entra account rows for ${u.id}`);
    assert.equal(await w.count('SELECT count(*) n FROM users WHERE lower(email) = $1', [mailOf(u as never)]), 1, 'one user for the work email');

    if (signedIn) assert.equal(accounts[0].user_id, signedIn, 'the account is bound to the user the sign-in opened');
  }

  let second = false;
  const ensureSecond = async () => { if (!second) { await c.stack.startSecond(); second = true; } };

  return [
    { id: 'G10', name: `two runs at once, one holding the lock while the other starts, ${ROUNDS.lockHeld} rounds over two servers: one applies, one is skipped`, run: async () => {
      await settle(w); await ensureSecond();

      for (let round = 0; round < ROUNDS.lockHeld; round++) {
        const users = [1, 2, 3].map((n) => w.graphUser(`lock-${round}-${n}`));
        const [a, b] = round % 2 ? [c.stack.secondBase, c.stack.base] : [c.stack.base, c.stack.secondBase];
        const hold = f.hold(/GET \/v1\.0\/servicePrincipals\(/);
        const first = w.runSync(w.admin, false, a);
        await hold.arrived; // the first run holds the lock and waits for Graph
        const other = await w.runSync(w.admin, false, b);
        hold.release();
        const winner = await first;
        assert.equal(other.outcome, 'skipped', `round ${round}: the second run must be skipped: ${dump(other)}`);
        assert.deepEqual(other.counts, {}, `round ${round}: the skipped run applied commands`);
        assert.equal(winner.outcome, 'ok', `round ${round}: ${dump(winner)}`);
        assert.equal(winner.counts.provision, 3, `round ${round}: ${dump(winner)}`);

        for (const u of users) await oneAccount(u);
      }

      note(`${ROUNDS.lockHeld} rounds with the lock held, alternating the two servers`);
    } },
    { id: 'G10', name: `two runs fired together with random offsets, ${ROUNDS.lockFree} rounds over two servers: the commands are applied once`, run: async () => {
      await settle(w); await ensureSecond();
      const seen = { ok: 0, skipped: 0, both: 0 };

      for (let round = 0; round < ROUNDS.lockFree; round++) {
        const users = [1, 2, 3].map((n) => w.graphUser(`free-${round}-${n}`));

        const pair = await Promise.all([
          w.runSync(w.admin, false, c.stack.base),
          sleep(Math.random() * 40).then(() => w.runSync(w.admin, false, c.stack.secondBase)),
        ]);

        const applied = pair.reduce((n, r) => n + (r.counts.provision ?? 0), 0);
        assert.equal(applied, 3, `round ${round}: the runs applied ${applied} provisions together: ${pair.map(dump).join(' | ')}`);
        assert.ok(pair.every((r) => r.outcome === 'ok' || r.outcome === 'skipped'), pair.map(dump).join(' | '));
        pair.forEach((r) => { seen[r.outcome as 'ok' | 'skipped']++; });

        if (pair.every((r) => r.outcome === 'ok')) seen.both++;

        for (const u of users) await oneAccount(u);
      }

      note(`${ROUNDS.lockFree} free rounds: ${JSON.stringify(seen)} (both = the runs did not overlap)`);
    } },

    { id: 'G11', name: `a first sign-in lands while a run is planning, ${ROUNDS.signInProbe} rounds: one account, no error, the run is ok`, run: async () => {
      await settle(w);
      const probe = w.graphUser('probe');
      await okRun(w, 'provision the probe user');
      f.unassign(probe.id); // out of scope and synced: every run asks Graph whether it still exists, after reading the wiki
      await okRun(w, 'disable the probe user');

      for (let round = 0; round < ROUNDS.signInProbe; round++) {
        const racer = w.graphUser(`racer-${round}`);
        const hold = f.hold(new RegExp(`GET /v1\\.0/users/${probe.id}`));
        const run = w.runSync();
        await hold.arrived; // the run has read the wiki (no account for the racer) and is about to apply
        let signIn: Awaited<ReturnType<typeof w.ssoHttp>>;

        try { signIn = await w.ssoHttp(identity(racer)); } finally { hold.release(); }

        const result = await run;
        assert.ok(signIn.user, `round ${round}: the sign-in failed, landing at ${signIn.landed}`);
        assert.equal(result.outcome, 'ok', `round ${round}: ${dump(result)}`);
        assert.deepEqual(result.refused, [], `round ${round}: the run refused an item`);
        await oneAccount(racer, signIn.user.id);
        assert.ok(found(await w.scimUsers(), racer.id), `round ${round}: the racer is a synced user afterwards`);
      }

      note(`${ROUNDS.signInProbe} rounds where the sign-in committed between the run's read of the wiki and its first write`);
    } },
    { id: 'R11', name: 'a Microsoft sign-in paused at its code exchange does not hold up a run or an unrelated write (3 rounds); the sign-in then completes', run: async () => {
      await settle(w);

      for (let round = 0; round < 3; round++) {
        const racer = w.graphUser(`slow-microsoft-${round}`);
        const sso = w.pausedSso(identity(racer));
        await sso.arrived; // Microsoft is slow: the wiki waits for the token answer
        const running = w.runSync();
        const write = w.http('/api/spaces', 'POST', { name: `Slow Microsoft space ${round} ${racer.id.slice(0, 6)}` }, { cookie: w.admin.cookie });
        const settled = await Promise.race([Promise.all([running, write]).then(() => true), sleep(4000).then(() => false)]);
        sso.release();
        const [signIn, result, space] = await Promise.all([sso.done, running, write]);
        assert.ok(settled, `round ${round}: the run and an unrelated write waited for a hung Microsoft for 4 s`);
        assert.equal(space.status, 201); assert.equal(result.outcome, 'ok', dump(result));
        assert.ok(signIn.user, `round ${round}: the sign-in failed, landing at ${signIn.landed}`);
        await oneAccount(racer, signIn.user.id);
      }
    } },
    { id: 'G11', name: `a run starts while the first sign-in is half done (paused at Microsoft's code exchange), ${ROUNDS.signInPaused} rounds: the sign-in reuses or creates one account`, run: async () => {
      await settle(w);
      const blocked: number[] = [];

      for (let round = 0; round < ROUNDS.signInPaused; round++) {
        const racer = w.graphUser(`late-${round}`);
        const sso = w.pausedSso(identity(racer));
        await sso.arrived; // Microsoft has answered; the wiki has not created anything yet
        const begin = Date.now();
        const running = w.runSync();
        const write = w.http('/api/spaces', 'POST', { name: `Probe space ${round} ${racer.id.slice(0, 6)}` }, { cookie: w.admin.cookie });
        const settled = await Promise.race([Promise.all([running, write]).then(() => true), sleep(1200).then(() => false)]);

        if (!settled) blocked.push(round);
        sso.release();
        const [signIn, result, space] = await Promise.all([sso.done, running, write]);
        void begin;
        assert.equal(space.status, 201, `round ${round}: an unrelated write failed: ${space.status}`);
        assert.equal(result.outcome, 'ok', `round ${round}: ${dump(result)}`);
        assert.deepEqual(result.refused, [], `round ${round}: the run refused an item`);
        assert.ok(signIn.user, `round ${round}: the sign-in failed, landing at ${signIn.landed}`);
        await oneAccount(racer, signIn.user.id);
        assert.equal(signIn.user.id, found(await w.scimUsers(), racer.id)?.id, `round ${round}: the sign-in opened another account`);
      }

      note(`${ROUNDS.signInPaused} rounds with the sign-in paused at the code exchange; in ${blocked.length} of them the run and an unrelated space write were still waiting 1.2 s later (the auth request holds the authorization queue while it waits for Microsoft)`);
    } },
    { id: 'G11', name: `sign-in and run fired together with random offsets, ${ROUNDS.signInFree} rounds: one account per object id, no error`, run: async () => {
      await settle(w);
      const order = { signInFirst: 0, runFirst: 0 };

      for (let round = 0; round < ROUNDS.signInFree; round++) {
        const racer = w.graphUser(`free-racer-${round}`);
        const offset = Math.floor(Math.random() * 160);
        const runFirst = round % 2 === 0;

        const [signIn, result] = await Promise.all([
          sleep(runFirst ? offset : 0).then(() => w.ssoHttp(identity(racer))),
          sleep(runFirst ? 0 : offset).then(() => w.runSync()),
        ]);

        assert.ok(signIn.user, `round ${round}: the sign-in failed, landing at ${signIn.landed}`);
        assert.equal(result.outcome, 'ok', `round ${round}: ${dump(result)}`);
        assert.deepEqual(result.refused, [], `round ${round}: the run refused an item`);
        await oneAccount(racer, signIn.user.id);
        order[(result.counts.provision ?? 0) > 0 ? 'runFirst' : 'signInFirst']++;
      }

      note(`${ROUNDS.signInFree} free rounds; the run provisioned in ${order.runFirst}, the sign-in came first in ${order.signInFirst}`);
    } },
  ];
}
