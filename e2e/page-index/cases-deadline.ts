// FAILURES.md items 19, 23 and 24: the save deadline, a failure in the middle of the index transaction, a paused database.

import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { type World, token, until, checkpoint } from './client.ts';
import { type Case } from './evidence.ts';
import { docBody, tokensOf } from './fixtures.ts';
import { connect } from './collab.ts';
import { blockedBy, describe } from './locks.ts';

const quiet = <T>(p: Promise<T>) => {
  p.catch(() => undefined);

  return p;
};

export function deadlineCases(w: World): Case[] {
  return [
    {
      id: 'P19',
      name: 'P19_blocked_index_makes_rest_and_mcp_saves_answer_pending_within_3_seconds_and_collab_persist_without_waiting',
      run: async () => {
        const { t, p, bodyOf } = await w.linkedPair('Deadline');
        const pat = await w.pat(w.admin);
        const hold = await w.lockIndexRow(t.id);
        // REST save
        const restToken = token();
        const rest = await w.save(p.id, bodyOf(restToken));
        w.note('REST save', { status: rest.wire.status, ms: rest.ms, pending: rest.pending });
        assert.equal(rest.wire.status, 200, 'REST save answers 200');
        assert.ok(rest.ms <= 3000, `REST save answered after ${rest.ms} ms`);
        assert.equal(rest.pending, true, 'REST save answers indexPending: true');
        assert.ok((await w.content(p.id)).body.includes(`zq${restToken}`), 'the REST body is committed');
        // MCP update
        const mcpToken = token();
        const mcp = await w.mcp(pat, 'sotai_update_page', { id: p.id, markdown: bodyOf(mcpToken) });
        w.note('MCP update', { isError: mcp.isError, ms: mcp.ms, indexPending: mcp.structured?.indexPending });
        assert.equal(mcp.isError, false, `MCP sotai_update_page failed: ${mcp.text.slice(0, 200)}`);
        assert.ok(mcp.ms <= 3000, `MCP update answered after ${mcp.ms} ms`);
        assert.equal(mcp.structured?.indexPending, true, 'MCP update answers indexPending: true');
        assert.ok((await w.content(p.id)).body.includes(`zq${mcpToken}`), 'the MCP body is committed');
        // collab edit: persists without waiting for the index
        const live = await connect(w, p.id);
        const marker = token('c');
        live.insert(live.ytext.length, `\nCollab paragraph zq${marker}\n`);
        await until(async () => (await w.content(p.id)).body.includes(`zq${marker}`), 20_000, 'the collab edit is persisted while indexing is blocked');
        // release: P converges without a further write
        const rev = (await w.content(p.id)).rev;
        await hold.release();
        await w.converges(p.id, {}, 90_000, 'after the lock is released');
        assert.equal((await w.content(p.id)).rev, rev, 'no further write was needed');
      },
    },
    {
      id: 'P23',
      name: 'P23_failure_midway_through_the_index_transaction_shows_no_part_of_the_new_body_and_converges_after',
      run: async () => {
        const space = await w.space('Midway');
        const oldToken = token();
        const page = await w.create(space, 'Midway page', docBody(oldToken, { headings: 3 }));
        await w.converges(page.id);
        const hold = await w.lockHeadingRow(page.id);
        const newToken = token();
        let running = true;
        const leaks: string[] = [];
        let polls = 0;

        const poller = (async () => {
          while (running) {
            const wire = await w.meta(page.id).catch(() => undefined);

            if (!wire) {
              await delay(50);
              continue;
            } // the server may drop a connection while the backend is terminated

            polls++;

            if (wire.status === 200) {
              const seen = tokensOf(wire.body);

              if (seen.has(newToken) || JSON.stringify(wire.body.properties).includes(newToken))
                leaks.push(`new body visible: tokens ${[...seen]} title "${wire.body.title}"`);

              if (!seen.has(oldToken) && seen.size) leaks.push(`neither body: tokens ${[...seen]}`);
            }

            if ((await w.search(`zq${newToken}`, space.slug).catch(() => [])).some((h) => h.id === page.id)) leaks.push('search finds the new body');
            await delay(10);
          }
        })();

        try {
          const save = quiet(w.save(page.id, docBody(newToken, { headings: 3 }), w.auth(), 60_000));

          const writer = await checkpoint(
            'the index writer waits on a page_headings row of P after it started writing',
            async () => (await blockedBy(w.pool, hold.pid)).find((b) => b.xid && /page_headings/i.test(b.query)),
            10_000,
            10,
          );

          w.note('checkpoint: writer', { backend: describe(writer) });
          const killed = (await w.pool.query('SELECT pg_terminate_backend($1) AS ok', [writer.pid])).rows[0].ok;
          assert.equal(killed, true, 'the backend was terminated');
          // The process must stay up: sample its health for 4 seconds (an uncaught pool error kills it a moment later).
          const samples: boolean[] = [];

          for (let i = 0; i < 16; i++) {
            samples.push(
              await w.http('/api/health', 'GET', undefined, {}, 5000).then(
                (r) => r.status === 200,
                () => false,
              ),
            );
            await delay(250);
          }

          w.note('server health after the termination', { samples: samples.map(Number).join('') });
          assert.ok(samples.every(Boolean), 'the server process survives the termination of an index backend');
          await save;
          // The lock is still held: the new body must stay invisible while the retries fail on it.
          await delay(3000);
        } finally {
          running = false;
          await poller;
        }

        w.note('polls', { polls, leaks: leaks.slice(0, 5) });
        assert.ok(polls > 20, `the poller must overlap the failure (made ${polls} polls)`);
        assert.deepEqual(leaks, [], 'while the lock is held no metadata or search response shows any part of the new body');
        await hold.release();
        await w.converges(page.id, { absentWords: [`zq${oldToken}`] }, 90_000, 'after the lock is released');
      },
    },
    {
      id: 'P24',
      name: 'P24_index_converges_after_postgres_is_paused_for_5_seconds_under_a_blocked_save',
      run: async () => {
        const { p, bodyOf } = await w.linkedPair('Paused');
        const hold = await w.lockIndexRow(p.id);
        const save = quiet(w.save(p.id, bodyOf(token()), w.auth(), 120_000));
        const waiting = await checkpoint('the save of P is blocked on its pages_index row', async () => (await blockedBy(w.pool, hold.pid))[0], 10_000, 10);
        w.note('checkpoint: blocked backend', { backend: describe(waiting) });
        w.stack.pause();

        try {
          await delay(5000);
        } finally {
          w.stack.unpause();
        }

        await hold.release();
        const saved = await save;
        w.note('save after the pause', { status: saved.wire.status, ms: saved.ms, pending: saved.pending });
        assert.equal(saved.wire.status, 200, `the save answered ${saved.wire.status} ${saved.wire.text.slice(0, 200)}`);
        await w.converges(p.id, {}, 90_000, 'after Postgres resumed');
      },
    },
  ];
}
