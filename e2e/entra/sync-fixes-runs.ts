// R2, R6, R9, T2: fixes of the first review round that need an instance of their own.
// R2: a scheduled run on a pod whose cache is old. R6: a standing refusal in a group. R9: the last good run outlives the history.
// T2: a run whose lock connection died stops at its next item.

import assert from 'node:assert/strict';
import type { Case } from '../theme/evidence.ts';
import { note } from '../theme/evidence.ts';
import type { Ctx } from './types.ts';
import { BOOTSTRAP_EMAIL } from './stack.ts';
import { dump, found, okRun, settle } from './syncUtil.ts';
import { sleep, type World, type Run } from './world.ts';

export function podCases(w: World, c: Ctx): Case[] {
  const disabled = async (mail: string) =>
    (await w.rows('SELECT disabled FROM users WHERE lower(email) = $1', [mail.toLowerCase()]))[0]?.disabled as boolean | undefined;

  return [
    {
      id: 'R2',
      name: 'a scheduled run on a second server whose cache is older than the user disables them when Graph does (a control user the cache knows is disabled too)',
      run: async () => {
        const known = w.graphUser('known-to-b');
        await okRun(w, 'provision the user that server B will load at its start');
        await c.stack.startSecond({ ENTRA_SYNC_INTERVAL_MINUTES: '1' }); // B loads its authorization state now; A never runs on a timer
        const fresh = w.graphUser('unknown-to-b');
        await okRun(w, 'provision a user on server A, after B started');

        for (const g of [known, fresh]) assert.equal(await disabled(g.mail!), false, 'control: both users are enabled in the wiki');
        known.accountEnabled = false;
        fresh.accountEnabled = false;
        const at = new Date();
        let scheduled: { outcome: string } | undefined;

        for (const end = Date.now() + 170_000; Date.now() < end && !scheduled; await sleep(3000)) {
          scheduled = (
            await w.rows<{ outcome: string }>("SELECT outcome FROM entra_sync_runs WHERE trigger = 'schedule' AND started_at > $1 ORDER BY id", [at])
          )[0];
        }

        assert.ok(scheduled, 'no scheduled run started within 170 s of the Graph change');
        assert.equal(scheduled.outcome, 'ok');
        assert.equal(await disabled(known.mail!), true, 'control: the scheduled run disables the user that its cache knows');
        assert.equal(await disabled(fresh.mail!), true, 'the scheduled run on B must disable the user that server A provisioned after B started');
        note('server A runs only by hand, server B only on its 1-minute timer');
      },
    },
  ];
}

export function refusalCases(w: World, _c: Ctx): Case[] {
  const f = w.fake;
  const log = () => w.count('SELECT count(*) n FROM authorization_log');
  const members = async (key: string) => ((await w.scimGroups()).find((g) => g.id === key)?.members ?? []).map((m) => m.value).sort();

  return [
    {
      id: 'R6',
      name: 'an assigned group with a local administrator (conversion refused): unchanged runs write no kernel event and count no group change, and every run reports the member',
      run: async () => {
        await settle(w);
        const regular = w.graphUser('regular-member', {}, false);
        const twin = w.graphUser('admin-member', { mail: BOOTSTRAP_EMAIL }, false);
        const team = f.addGroup('Mixed team', [regular.id, twin.id]);
        f.assign(team.id);
        const first = await w.runSync();
        assert.equal(first.outcome, 'ok', dump(first));
        const regularId = found(await w.scimUsers(), regular.id)!.id;
        assert.deepEqual(await members(team.id), [regularId], 'the group has the member that resolved, not the refused administrator');
        const reports = (r: Run) => JSON.stringify(r.refused).includes(twin.id) || r.refused.some((x) => x.kind === 'convert');
        assert.ok(reports(first), `the run result reports the administrator: ${JSON.stringify(first.refused)}`);

        const events = await log(),
          before = await w.fingerprint();

        for (let i = 1; i <= 2; i++) {
          const run = await w.runSync();
          assert.equal(run.outcome, 'ok', dump(run));
          assert.deepEqual(run.counts, {}, `unchanged run ${i} counts ${JSON.stringify(run.counts)}`);
          assert.ok(reports(run), `unchanged run ${i} no longer reports the administrator: ${JSON.stringify(run.refused)}`);
        }

        assert.equal(await log(), events, 'unchanged runs wrote kernel events');
        assert.equal(await w.fingerprint(), before, 'unchanged runs changed the wiki');
        assert.equal((await w.passwordLogin(BOOTSTRAP_EMAIL)).status, 200, 'the administrator keeps their password');

        // Control: a real membership change is still counted and written.
        const added = w.graphUser('later-member', {}, false);
        team.members.push(added.id);
        const change = await w.runSync();
        assert.equal(change.counts.setMembers, 1, `a real change: ${dump(change)}`);
        assert.ok((await log()) > events, 'a real change writes a kernel event');
        assert.equal((await members(team.id)).length, 2);
        const settled = await w.runSync();
        assert.deepEqual(settled.counts, {}, dump(settled));
      },
    },
  ];
}

export function historyCases(w: World, _c: Ctx): Case[] {
  return [
    {
      id: 'R9',
      name: 'one good run, then 21 failed runs: the status still shows the time of the good run',
      run: async () => {
        await settle(w);
        const good = (await w.syncStatus()).lastOkAt as string | null;
        assert.ok(good, 'control: a good run has finished');
        w.fake.tokenFault = 401;
        let last: Run | undefined;

        for (let i = 0; i < 21; i++) {
          last = await w.runSync();
          assert.equal(last.outcome, 'failed', `run ${i + 1}: ${dump(last)}`);
        }

        assert.equal(await w.count("SELECT count(*) n FROM entra_sync_runs WHERE outcome = 'ok'"), 0, 'control: the history no longer holds the good run');
        assert.equal(await w.count('SELECT count(*) n FROM entra_sync_runs'), 20, 'control: the history keeps 20 runs');
        assert.equal((await w.syncStatus()).lastOkAt, good, 'GET status lost the last good time');
        assert.equal(last!.lastOkAt, good, 'the run result lost the last good time');
        w.fake.clearFaults();
        await okRun(w, 'a good run again');
        const moved = (await w.syncStatus()).lastOkAt as string;
        assert.ok(Date.parse(moved) > Date.parse(good), 'control: a new good run moves the time');
      },
    },
  ];
}

export function lockCases(w: World, _c: Ctx): Case[] {
  const f = w.fake;

  const lockPids = async () =>
    (
      await w.rows<{ pid: number }>(
        "SELECT DISTINCT pid FROM pg_locks WHERE locktype = 'advisory' AND granted AND database = (SELECT oid FROM pg_database WHERE datname = current_database())",
      )
    ).map((r) => r.pid);

  return [
    {
      id: 'T2',
      name: 'the lock connection of a running run is killed and a second run starts: the first applies nothing more and ends failed (superseded); one run applies',
      run: async () => {
        await settle(w);
        const probe = w.graphUser('probe'); // out of scope and synced: a run asks Graph about it after it read the wiki, before it applies
        await okRun(w, 'provision the probe');
        f.unassign(probe.id);
        await okRun(w, 'disable the probe');

        const stalled = () => {
          const hold = f.hold(new RegExp(`GET /v1\\.0/users/${probe.id}`));

          return { hold, run: w.http('/api/admin/entra-sync', 'POST', {}, { cookie: w.admin.cookie }) };
        };

        // Control: while the lock connection lives, a second run is skipped and the first applies.
        const people = [1, 2, 3].map((n) => w.graphUser(`kept-${n}`));
        const a = stalled();
        await a.hold.arrived;
        assert.equal((await w.runSync()).outcome, 'skipped', 'control: a second run is skipped while the first holds the lock');
        a.hold.release();
        const kept = (await a.run).body as Run;
        assert.equal(kept.outcome, 'ok', dump(kept));
        assert.equal(kept.counts.provision, 3, dump(kept));

        // The fault: the lock connection dies in the middle of a run.
        const racers = [1, 2, 3].map((n) => w.graphUser(`racer-${n}`));
        const b = stalled();
        await b.hold.arrived;
        const pids = await lockPids();
        assert.equal(pids.length, 1, `expected one session holding the sync lock, saw ${pids.length}`);
        await w.rows('SELECT pg_terminate_backend($1)', [pids[0]]);

        for (let i = 0; i < 50 && (await lockPids()).length > 0; i++) await sleep(100);
        assert.deepEqual(await lockPids(), [], 'the killed session released the lock');
        const second = await w.runSync();
        assert.equal(second.outcome, 'ok', `the second run takes the free lock: ${dump(second)}`);
        assert.equal(second.counts.provision, 3, dump(second));
        const afterSecond = await w.fingerprint();
        b.hold.release();
        const first = await b.run;
        assert.equal(first.status, 200, `the first run answers: ${first.status} ${first.text.slice(0, 200)}`);
        const run = first.body as Run;
        assert.equal(run.outcome, 'failed', `the overtaken run must end failed: ${dump(run)}`);
        assert.match(run.error ?? '', /^superseded/, `error: ${run.error}`);
        assert.deepEqual(run.counts, {}, `the overtaken run applied ${JSON.stringify(run.counts)}`);
        await sleep(500);
        assert.equal(await w.fingerprint(), afterSecond, 'the overtaken run changed the wiki');

        for (const g of [...people, ...racers]) assert.equal((await w.entraAccounts(g.id)).length, 1, `one account for ${g.id}`);
        assert.equal((await w.runSync()).outcome, 'ok', 'the server still runs after the lost connection');
        note(`lock session pid ${pids[0]} terminated`);
      },
    },
  ];
}
