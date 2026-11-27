// FAILURES.md items 1-5: concurrent saves of one page.

import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { type World, token, until } from './client.ts';
import { type Case } from './evidence.ts';
import { docBody, tokensOf } from './fixtures.ts';
import { connect } from './collab.ts';

export function concurrentCases(w: World): Case[] {
  return [
    {
      id: 'P01',
      name: 'P01_two_concurrent_saves_leave_the_index_of_the_body_that_committed_last',
      run: async () => {
        const space = await w.space();
        const page = await w.create(space, 'Quarterly plan', docBody(token()));

        for (let rep = 0; rep < 50; rep++) {
          // A large body (slow to parse) is sent first and a small one a few milliseconds later, so the older save indexes last.
          const [a, b] = [token(), token()];
          const slowFirst = rep % 2 === 0;
          const big = (t: string) => docBody(t, { headings: 400 });
          const first = w.save(page.id, slowFirst ? big(a) : docBody(a));
          await delay((rep % 5) * 4);
          const second = w.save(page.id, slowFirst ? docBody(b) : big(b));
          const [ra, rb] = await Promise.all([first, second]);
          assert.equal(ra.wire.status, 200, `rep ${rep}: first save`);
          assert.equal(rb.wire.status, 200, `rep ${rep}: second save`);
          const stored = (await w.content(page.id)).body;
          const losers = [a, b].filter((t) => !stored.includes(`zq${t}`)).map((t) => `zq${t}`);
          w.note(`rep ${rep}`, { pending: [ra.pending, rb.pending], losers: losers.length });
          await w.afterSave(page.id, [ra, rb], { absentWords: losers }, `rep ${rep}`);
        }
      },
    },
    {
      id: 'P02',
      name: 'P02_collab_flush_and_rest_put_of_one_page_leave_an_index_that_converges',
      run: async () => {
        const space = await w.space();
        const page = await w.create(space, 'Shared notes', docBody(token()));
        const live = await connect(w, page.id);

        for (let rep = 0; rep < 25; rep++) {
          const [edit, put] = [token('c'), token('r')];
          live.insert(live.ytext.length, `\nCollab paragraph zq${edit} ^blk${edit}\n`);
          const saved = await w.save(page.id, docBody(put));
          assert.equal(saved.wire.status, 200, `rep ${rep}: REST save`);
          // The collab flush is debounced: wait until the room's text is stored, then the index must follow.
          const settled = (await w.content(page.id)).rev;
          await until(
            async () => {
              const stored = (await w.content(page.id)).body;

              return stored.includes(live.text.trim()) && live.text.includes('Title');
            },
            30_000,
            `rep ${rep}: the room's text reaches the stored body`,
          );
          w.note(`rep ${rep}`, { revAtResponse: settled, revAfter: (await w.content(page.id)).rev, pending: saved.pending });
          await w.converges(page.id, {}, 90_000, `rep ${rep}`);
        }
      },
    },
    {
      id: 'P03',
      name: 'P03_property_saves_and_body_saves_run_together_and_the_index_pairs_one_committed_body',
      run: async () => {
        const space = await w.space();
        const page = await w.create(space, 'Release checklist', docBody(token()));

        for (let rep = 0; rep < 40; rep++) {
          const t = [token(), token()];
          const owner = [`owner-${token('o')}`, `owner-${token('p')}`];
          const lag = (n: number) => delay((rep * 7 + n * 3) % 11);

          const calls = await Promise.all([
            w.save(page.id, docBody(t[0], { headings: 150 })),
            lag(1).then(() => w.setProps(page.id, { owner: owner[0], reviewed: rep })),
            lag(2).then(() => w.save(page.id, docBody(t[1], { headings: 2 }))),
            lag(3).then(() => w.setProps(page.id, { owner: owner[1], reviewed: rep + 100 })),
          ]);

          const saves = [calls[0], calls[2]];

          for (const [i, c] of calls.entries())
            assert.ok(
              (i % 2 === 0 ? (c as any).wire.status : (c as any).status) === 200,
              `rep ${rep}: call ${i} answered ${JSON.stringify((c as any).wire?.status ?? (c as any).status)}`,
            );
          w.note(`rep ${rep}`, { fm: await w.frontMatter(page.id), pending: saves.map((x) => (x as any).pending) });
          await w.afterSave(page.id, saves as any, {}, `rep ${rep} (stored rev ${(await w.content(page.id)).rev})`);
        }
      },
    },
    {
      id: 'P04',
      name: 'P04_metadata_polled_during_a_save_burst_never_pairs_the_title_of_one_body_with_the_parts_of_another',
      run: async () => {
        const space = await w.space();
        const page = await w.create(space, 'Burst target', docBody(token(), { headings: 40 }));
        let running = true;
        const torn: string[] = [];
        let polls = 0;

        const poller = async () => {
          while (running) {
            const wire = await w.meta(page.id).catch(() => undefined);

            if (!wire) continue;
            polls++;

            if (wire.status === 200) {
              const seen = tokensOf(wire.body);

              if (seen.size > 1) torn.push(`${[...seen]} in one response (title "${wire.body.title}")`);
            }

            await delay(5);
          }
        };

        const pollers = [poller(), poller()];

        const writer = async () => {
          for (let i = 0; i < 15; i++) assert.equal((await w.save(page.id, docBody(token(), { headings: 40 }))).wire.status, 200);
        };

        await Promise.all([writer(), writer(), writer()]);
        running = false;
        await Promise.all(pollers);
        w.note('polls', { polls, torn: torn.slice(0, 5) });
        assert.ok(polls > 50, `the pollers must overlap the burst (made ${polls} polls)`);
        assert.deepEqual(torn, [], 'no metadata response mixes two bodies');
      },
    },
    {
      id: 'P05',
      name: 'P05_sequential_title_reads_during_a_save_burst_never_go_back_to_an_earlier_commit',
      run: async () => {
        const space = await w.space();
        const page = await w.create(space, 'Sequence target', docBody('sbase0000', { headings: 80 }));
        let running = true;
        const trace: Array<{ via: string; reader: number; title: string }> = [];
        let reads = 0;

        const reader = async (id: number) => {
          let tick = 0;

          while (running) {
            const viaMeta = tick++ % 2 === 0;
            const title = viaMeta ? (await w.meta(page.id)).body?.title : (await w.tree(space.slug)).find((n) => n.id === page.id)?.title;
            reads++;
            trace.push({ via: viaMeta ? 'meta' : 'tree', reader: id, title: String(title) });
          }
        };

        const readers = [reader(0), reader(1)];

        const writer = async (name: string) => {
          for (let i = 0; i < 20; i++)
            assert.equal((await w.save(page.id, docBody(`s${name}${String(i).padStart(3, '0')}${token('')}`, { headings: 80 }))).wire.status, 200);
        };

        await Promise.all([writer('a'), writer('b')]);
        running = false;
        await Promise.all(readers);
        // "Later save" is the later commit: read every version's title to learn its revision.
        const history = w.ok(await w.http(`/api/pages/${page.id}/history`, 'GET', undefined, w.auth()), 'history').history as Array<{ rev: number }>;
        const revOf = new Map<string, number>();

        for (const { rev } of history) {
          const body = String(w.ok(await w.http(`/api/pages/${page.id}/history/${rev}`, 'GET', undefined, w.auth()), 'version').body);
          const title = /^# (.+)$/m.exec(body)?.[1];

          if (title) revOf.set(title, rev);
        }

        const regressions: string[] = [];

        for (const reader of [0, 1]) {
          let high = -1;

          for (const r of trace.filter((x) => x.reader === reader)) {
            const rev = revOf.get(r.title);

            if (rev === undefined) continue;

            if (rev < high) regressions.push(`reader ${reader}: ${r.via} showed "${r.title}" (rev ${rev}) after rev ${high}`);
            high = Math.max(high, rev);
          }
        }

        w.note('reads', {
          reads,
          versions: history.length,
          known: [...new Set(trace.map((t) => t.title))].filter((t) => revOf.has(t)).length,
          regressions: regressions.slice(0, 5),
        });
        assert.ok(reads > 20, `the readers must overlap the burst (made ${reads} reads)`);
        assert.deepEqual(regressions, [], 'a read never shows an earlier commit than a read before it');
        await w.converges(page.id);
      },
    },
  ];
}
