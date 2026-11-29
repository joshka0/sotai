// FAILURES.md items 25, 26 and 28: the parse cap and its guards, two replicas, shutdown with waiting index runs.

import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { type World, type Wire, token, until, checkpoint } from './client.ts';
import { type Case, CheckpointError } from './evidence.ts';
import { docBody } from './fixtures.ts';
import { backends, blockedBy, describe } from './locks.ts';

const quiet = <T>(p: Promise<T>) => {
  p.catch(() => undefined);

  return p;
};

/** Nested block quotes: the index parser overflows its stack on this body (a body it cannot parse). */
export const unparseable = () => `# Title ${token()}\n\n${'> '.repeat(20_000)}deep\n`;

/** Front matter that is not YAML: the index refuses it as a parse error. */
export const badFrontMatter = () => `---\nowner: [unclosed\n---\n# Title ${token()}\n`;

export function sweeperCases(w: World): Case[] {
  const capCase = (name: string, makeBad: () => string, how: 'rest' | 'sql'): Case => ({
    id: 'P25',
    name,
    run: async () => {
      const { t, p, space, bodyOf } = await w.linkedPair('Parse cap');

      // REST cannot write or repair front matter that is not YAML (it answers 500), so the 'sql' variant commits its
      // bodies in SQL as content commits (rev + 1, attempts 0, due now: the runtime contract's transition 1), the way
      // an import or an older build would.
      const commit = async (id: string, body: string) => {
        if (how === 'rest') {
          const r = await w.save(id, body);
          assert.equal(r.wire.status, 200, `the save answers ${r.wire.status} ${r.wire.text.slice(0, 200)}`);

          return r;
        }

        await w.sql(
          'UPDATE page_content SET body = $2, rev = rev + 1, index_attempts = 0, index_retry_at = now(), updated_at = GREATEST(updated_at, clock_timestamp()) WHERE page_id = $1',
          [id, body],
        );

        return { pending: true };
      };

      const commitBad = (id: string) => commit(id, makeBad());
      // Q is dirty while P is capped: its foreground index fails (T locked) and the sweeper must finish it.
      const q = await w.create(space, 'Dirty neighbour');
      await commitBad(p.id);
      const hold = await w.lockIndexRow(t.id);
      const qRev = (await w.content(q.id)).rev;
      const dirty = quiet(w.save(q.id, docBody(token(), { links: [`[[${t.stem}]]`] }), w.auth(), 120_000));
      await until(async () => (await w.content(q.id)).rev > qRev, 20_000, 'the save of Q commits while T is locked');
      await hold.release();
      assert.equal((await dirty).wire.status, 200, 'the save of Q answers 200');
      let seen = '';

      const capped = await checkpoint(
        'index_attempts reaches 3 and index_failed_rev = rev for P',
        async () => {
          const s = await w.state(p.id);
          seen = `rev ${s.rev}, indexed_rev ${s.indexedRev}, index_attempts ${s.attempts}, index_failed_rev ${s.failedRev}`;
          w.note('cap poll', seen);

          return s.attempts >= 3 && s.failedRev === s.rev ? s : undefined;
        },
        120_000,
        500,
      ).catch((error) => {
        if (error instanceof CheckpointError) assert.fail(`${error.message.replace('CHECKPOINT not reached: ', '')}; last state: ${seen}`);
        throw error;
      }); // the cap is the product's duty, not an interleaving

      w.note('capped', capped);
      assert.equal(capped.attempts, 3, 'the cap is 3 attempts');
      // Other dirty pages converge while P stays capped; P's counters do not change for 60 seconds.
      const sampled = [];
      const end = Date.now() + 60_000;
      let qConverged = false;

      while (Date.now() < end) {
        const s = await w.state(p.id);
        sampled.push({ attempts: s.attempts, retryAt: s.retryAt.toISOString(), failedRev: s.failedRev });
        assert.equal(s.attempts, capped.attempts, 'index_attempts did not change');
        assert.equal(s.retryAt.getTime(), capped.retryAt.getTime(), 'index_retry_at did not change');
        assert.equal(s.failedRev, capped.rev, 'index_failed_rev stays');

        if (!qConverged) qConverged = (await w.mismatches(q.id)).length === 0;
        await delay(2000);
      }

      w.note('60 s window', { samples: sampled.length, qConverged });
      assert.ok(qConverged, 'another dirty page converged while P was capped');
      // A later valid save resets the count and P converges.
      const good = await commit(p.id, bodyOf(token()));
      await w.afterSave(p.id, [good], {}, 'valid save after the cap');
      const reset = await w.state(p.id);
      assert.equal(reset.attempts, 0, 'a valid save resets index_attempts to 0');
      assert.notEqual(reset.failedRev, reset.rev, 'index_failed_rev is not the valid revision');
      // 50 pages: a valid save right after an invalid one. A late failure of the old attempt must not mark the valid revision.
      const pages = [];

      for (let i = 0; i < 50; i++) pages.push(await w.create(space, `Race page ${i}`, docBody(token())));
      await Promise.all(
        pages.map(async (page) => {
          await commitBad(page.id);
          await commit(page.id, docBody(token()));
        }),
      );

      for (const page of pages) await w.converges(page.id, {}, 120_000, page.path);
      await delay(15_000); // an old attempt's failure can land after the valid commit: give it the time to try
      const marked: string[] = [];

      for (const page of pages) {
        const s = await w.state(page.id);

        if (s.failedRev === s.rev) marked.push(`${page.path} rev ${s.rev}`);
      }

      assert.deepEqual(marked, [], 'index_failed_rev never equals the valid revision');

      for (const page of pages) await w.converges(page.id);
    },
  });

  return [
    capCase('P25_unparseable_body_stops_at_three_attempts_and_a_valid_save_resets_it_and_a_late_failure_never_marks_the_valid_revision', unparseable, 'rest'),
    capCase(
      'P25_front_matter_that_is_not_yaml_stops_at_three_attempts_and_a_valid_save_resets_it_and_a_late_failure_never_marks_the_valid_revision',
      badFrontMatter,
      'sql',
    ),
    {
      id: 'P26',
      name: 'P26_two_replicas_on_one_database_index_and_sweep_the_same_pages_and_every_page_converges',
      run: async () => {
        await w.stack.start(1);
        const bases = w.stack.replicas.map((r) => r.base);
        const space = await w.space('Replicas');
        const seqPage = await w.create(space, 'Sequence page', docBody('s0000base', { headings: 60 }));
        const others = [];

        for (let i = 0; i < 8; i++) others.push(await w.create(space, `Shared page ${i}`, docBody(token(), { headings: 20 })));
        let running = true;
        const regressions: string[] = [];
        const slowest = { ms: 0 };

        const seq = (title: string) => {
          const m = /Title s(\d{4})/.exec(title);

          return m ? Number(m[1]) : -1;
        };

        const note = (wire: Wire) => {
          slowest.ms = Math.max(slowest.ms, wire.ms);
        };

        const readers = bases.map(async (base) => {
          let high = -1;
          let reads = 0;

          while (running) {
            const wire = await w.meta(seqPage.id, w.auth(base));
            note(wire);
            reads++;
            const n = seq(String(wire.body?.title));

            if (n < high) regressions.push(`${base} showed save ${n} after save ${high}`);
            high = Math.max(high, n);
          }

          return reads;
        });

        const side = others.map((page, i) =>
          quiet(
            (async () => {
              for (let k = 0; running; k++) note((await w.save(page.id, docBody(token(), { headings: 20 }), w.auth(bases[(i + k) % 2]))).wire);
            })(),
          ),
        );

        for (let n = 1; n <= 40; n++)
          note((await w.save(seqPage.id, docBody(`s${String(n).padStart(4, '0')}${token('')}`, { headings: 60 }), w.auth(bases[n % 2]))).wire);
        running = false;
        const reads = await Promise.all(readers);
        await Promise.all(side);
        w.note('burst', { reads, regressions: regressions.slice(0, 5), slowestRequestMs: slowest.ms });
        assert.deepEqual(regressions, [], 'sequential reads never go back, on either replica');
        assert.ok(slowest.ms <= 30_000, `a request waited ${slowest.ms} ms`);

        for (const page of [seqPage, ...others]) {
          await w.converges(page.id, { base: bases[0] }, 90_000, `${page.path} read on replica 0`);
          await w.converges(page.id, { base: bases[1] }, 90_000, `${page.path} read on replica 1`);
        }
      },
    },
    {
      id: 'P28',
      name: 'P28_shutdown_with_twenty_index_runs_waiting_on_a_lock_exits_within_15_seconds_and_leaves_no_session',
      run: async () => {
        const space = await w.space('Shutdown');
        const pages = [];

        for (let i = 0; i < 20; i++) pages.push(await w.create(space, `Waiting page ${i}`, docBody(token())));

        for (const page of pages) await w.converges(page.id);

        const hold = await w.hold('pages_index of 20 pages', 'SELECT ctid::text AS ctid FROM pages_index WHERE id = ANY($1) FOR UPDATE', [
          pages.map((x) => x.id),
        ]);

        const saves = pages.map((page) => quiet(w.save(page.id, docBody(token()), w.auth(), 60_000)));

        // The pool is smaller than 20 connections: the other runs queue for a connection. Every save is still unanswered.
        const waiting = await checkpoint(
          'at least 8 backends of the server wait on the lock while all 20 saves are unanswered',
          async () => {
            const rows = (await blockedBy(w.pool, hold.pid)).filter((b) => b.app === w.stack.replicas[0].appName);

            return rows.length >= 8 ? rows : undefined;
          },
          4000,
          20,
        );

        w.note('checkpoint: waiting backends', { count: waiting.length, sample: waiting.slice(0, 3).map(describe) });
        const stopped = await w.stack.stop(0, 30_000);
        w.note('shutdown', stopped);
        assert.ok(!stopped.killed && stopped.ms <= 15_000, `the server needed ${stopped.ms} ms to exit${stopped.killed ? ' and had to be killed' : ''}`);
        let left: Awaited<ReturnType<typeof backends>> = [];
        await until(
          async () => {
            left = await backends(w.pool, `a.application_name = $1`, [w.stack.replicas[0].appName]);

            return left.length === 0;
          },
          5000,
          `psql shows sessions of the stopped server: ${left.map(describe).join(' | ')}`,
        );
        await Promise.all(saves);
      },
    },
  ];
}
