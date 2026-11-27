// FAILURES.md items 20-22: the server dies after a commit; a dirty page must still converge with no request that writes.

import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { type World, token, until, checkpoint } from './client.ts';
import { type Case, CheckpointError } from './evidence.ts';
import { docBody } from './fixtures.ts';
import { backends, blockedBy, describe } from './locks.ts';

const quiet = <T>(p: Promise<T>) => {
  p.catch(() => undefined);

  return p;
};

export function crashCases(w: World): Case[] {
  return [
    {
      id: 'P20',
      name: 'P20_crash_with_a_committed_claim_the_page_converges_after_restart_with_no_write',
      run: async () => {
        const { t, p, bodyOf } = await w.linkedPair('Claimed');
        const hold = await w.lockIndexRow(t.id);
        const saved = await w.save(p.id, bodyOf(token()));
        assert.equal(saved.wire.status, 200, 'the save commits');
        const committed = await w.content(p.id);

        // The sweeper's claim: index_retry_at in the future on a page whose index is behind.
        const claim = await checkpoint(
          'psql shows index_retry_at > now() for P (a claim) while the page is dirty',
          async () => {
            const s = await w.state(p.id);

            return s.retryAt > s.now && s.indexedRev < s.rev ? s : undefined;
          },
          30_000,
        );

        const sweeper = await backends(w.pool, `a.application_name = $1`, [w.stack.replicas[0].appName]);
        w.note('checkpoint: claim', {
          retryAt: claim.retryAt,
          now: claim.now,
          attempts: claim.attempts,
          rev: claim.rev,
          indexedRev: claim.indexedRev,
          backends: sweeper.map(describe),
        });
        await w.stack.kill(0);
        await hold.release();
        await w.stack.start(0);
        const restarted = Date.now();
        await w.converges(p.id, {}, 90_000, 'after SIGKILL, release and restart');
        w.note('converged', { afterMs: Date.now() - restarted });
        assert.equal((await w.content(p.id)).rev, committed.rev, 'no request wrote after the restart');
      },
    },
    {
      id: 'P21',
      name: 'P21_sigkill_during_a_save_burst_with_a_claim_every_saved_page_converges_after_restart',
      run: async () => {
        const space = await w.space('Burst crash');
        const pages = [];

        for (let i = 0; i < 12; i++) pages.push(await w.create(space, `Burst page ${i}`, docBody(token(), { headings: 150 })));

        for (const page of pages) await w.converges(page.id);
        const claimed = `SELECT page_id, rev, indexed_rev, index_retry_at > now() AS claimed FROM page_content WHERE page_id = ANY($1) AND index_retry_at > now() AND indexed_rev < rev`;
        let killedWith: unknown[] | undefined;

        for (let attempt = 0; attempt < 6 && !killedWith; attempt++) {
          let running = true;

          const savers = pages.map((page) =>
            quiet(
              (async () => {
                while (running) await w.save(page.id, docBody(token(), { headings: 150 }), w.auth(), 20_000).catch(() => undefined);
              })(),
            ),
          );

          const begin = Date.now();
          let rows: any[] = [];

          while (Date.now() - begin < 25_000) {
            rows = await w.sql(claimed, [pages.map((x) => x.id)]);

            if (rows.length > 0) break;
            await delay(10);
          }

          if (rows.length > 0) {
            await w.stack.kill(0);
            killedWith = rows;
          }

          running = false;
          await Promise.all(savers);

          if (!killedWith) w.note(`attempt ${attempt}`, 'no claim seen in 25 s');
        }

        if (!killedWith) throw new CheckpointError('psql never showed a page with a claim (index_retry_at > now() and indexed_rev < rev) during the burst');
        w.note('killed with claims', killedWith);
        await w.stack.start(0);

        for (const page of pages) await w.converges(page.id, {}, 90_000, `page ${page.path} after the restart`);
      },
    },
    {
      id: 'P22',
      name: 'P22_claim_owner_killed_among_two_replicas_the_other_claims_again_after_the_lease',
      run: async () => {
        await w.stack.start(1);
        const { p, bodyOf } = await w.linkedPair('Two replicas');
        const hold = await w.lockIndexRow(p.id);
        // Block P's own row so the claimed run waits inside Postgres, where pg_stat_activity shows its owner.
        const saved = await w.save(p.id, bodyOf(token()), w.auth(w.stack.replicas[0].base));
        assert.equal(saved.wire.status, 200, 'the save commits');
        await delay(2500); // the foreground run (deadline 2 s) is gone; what still waits is a sweeper run

        const owner = await checkpoint(
          'psql shows a claim on P and the replica whose backend holds it',
          async () => {
            const s = await w.state(p.id);

            if (!(s.retryAt > s.now && s.indexedRev < s.rev)) return undefined;
            const waiting = (await blockedBy(w.pool, hold.pid)).filter((b) => /^pi-r[01]$/.test(b.app));

            return waiting.length === 1 ? { state: s, backend: waiting[0], replica: Number(waiting[0].app.slice(-1)) } : undefined;
          },
          30_000,
        );

        w.note('checkpoint: owner', { token: owner.state.retryAt, backend: describe(owner.backend), replica: owner.replica });
        const other = 1 - owner.replica;
        await w.stack.kill(owner.replica);
        await hold.release();

        // The lease holds no Postgres lock: the other replica claims P again once it expires (a new index_retry_at).
        const reclaimed = await checkpoint(
          'the other replica claims P again after the lease expires (new index_retry_at)',
          async () => {
            const s = await w.state(p.id);

            return s.retryAt.getTime() !== owner.state.retryAt.getTime() || s.indexedRev === s.rev ? s : undefined;
          },
          90_000,
          250,
        );

        w.note('reclaimed', {
          newToken: reclaimed.retryAt,
          observedAt: reclaimed.now,
          oldToken: owner.state.retryAt,
          attempts: reclaimed.attempts,
          indexedRev: reclaimed.indexedRev,
          rev: reclaimed.rev,
        });
        assert.ok(
          reclaimed.now.getTime() >= owner.state.retryAt.getTime() - 1000,
          `the page was claimed again at ${reclaimed.now.toISOString()}, before the lease ${owner.state.retryAt.toISOString()} expired`,
        );
        await w.converges(p.id, { base: w.stack.replicas[other].base }, 90_000, 'served by the surviving replica');
        await until(async () => (await w.state(p.id)).indexedRev === (await w.state(p.id)).rev, 5000, 'page is clean');
      },
    },
  ];
}
