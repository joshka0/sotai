// FAILURES.md items 6 and 7: a burst of property and body saves must not stall the pool.

import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { type World, type Wire, token } from './client.ts';
import { type Case } from './evidence.ts';
import { docBody } from './fixtures.ts';
import { makeKind, kindConverges } from './kinds.ts';

type Burst = { bodySave: (i: number) => Promise<Wire>; propSave: (i: number) => Promise<Wire> };

/** 30 property saves mixed with 30 body saves of one page; a read of another page is timed during the burst. */
async function burst(w: World, space: { slug: string }, page: string, ops: Burst) {
  const other = await w.create(space, 'Unrelated page', docBody(token()));
  // The watcher reads another page in a tight loop (no delay), so a fast burst is still overlapped.
  let running = true;
  const reads: Array<{ start: number; ms: number }> = [];

  const watcher = (async () => {
    while (running) {
      const start = Date.now();

      try {
        await w.http(`/api/pages/${other.id}`, 'GET', undefined, w.auth(), 5000);
      } catch {
        /* a timeout is recorded with its length below */
      }

      reads.push({ start, ms: Date.now() - start });
    }
  })();

  while (reads.length < 3) await delay(5); // the loop is running before the burst starts
  const started = Date.now();
  let lastAnswer = 0;

  const track = <T>(p: Promise<T>) =>
    p.then((r) => {
      lastAnswer = Math.max(lastAnswer, Date.now());

      return r;
    });

  const wires = await Promise.all(Array.from({ length: 60 }, (_, i) => track(i % 2 === 0 ? ops.propSave(i / 2) : ops.bodySave((i - 1) / 2))));
  running = false;
  await watcher;
  const slowest = Math.max(...wires.map((r) => r.ms));
  // A read that overlaps the burst: it starts before the last save answers and ends after the burst began.
  const during = reads.filter((r) => r.start <= lastAnswer && r.start + r.ms >= started);
  const slowestDuring = Math.max(0, ...during.map((r) => r.ms));
  w.note('burst', {
    elapsedMs: lastAnswer - started,
    slowestRequestMs: slowest,
    otherPageReads: reads.length,
    readsDuringBurst: during.length,
    slowestReadDuringBurstMs: slowestDuring,
    statuses: wires.map((r) => r.status),
  });
  wires.forEach((r, i) => assert.ok(r.status < 500, `request ${i} answered ${r.status} ${r.text.slice(0, 160)}`));
  assert.ok(slowest <= 30_000, `a request took ${slowest} ms`);
  assert.ok(
    during.length >= 1,
    `at least one read of another page must overlap the burst (the burst took ${lastAnswer - started} ms; ${reads.length} reads in all)`,
  );
  assert.ok(slowestDuring < 5000, `a read of another page took ${slowestDuring} ms during the burst`);
}

export function poolCases(w: World): Case[] {
  return [
    {
      id: 'P06',
      name: 'P06_thirty_property_saves_and_thirty_body_saves_of_one_document_finish_and_leave_other_pages_readable',
      run: async () => {
        const space = await w.space();
        const page = await w.create(space, 'Property burst', docBody(token()));
        await burst(w, space, page.id, {
          bodySave: async (i) => (await w.save(page.id, docBody(token(), { headings: 5 }))).wire,
          propSave: (i) => w.setProps(page.id, { owner: `owner-${i}`, round: i }),
        });
        await w.converges(page.id);
      },
    },
    {
      id: 'P07',
      name: 'P07_burst_of_property_and_body_saves_of_a_board_does_not_stall_the_pool',
      run: async () => {
        const space = await w.space();
        const board = await makeKind(w, space, 'board', 'Burst board');

        const svg = () =>
          `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="40" viewBox="0 0 100 40"><text x="5" y="20">Roadmap ${token()}</text></svg>`;

        await burst(w, space, board.id, {
          bodySave: () => w.http(`/api/pages/${board.id}`, 'PUT', { svg: svg() }, w.auth()),
          propSave: (i) => w.setProps(board.id, { owner: `owner-${i}`, round: i }),
        });
        await kindConverges(w, board, { found: [board.t] });
      },
    },
    {
      id: 'P07',
      name: 'P07_burst_of_property_and_row_saves_of_a_data_table_does_not_stall_the_pool',
      run: async () => {
        const space = await w.space();
        const table = await makeKind(w, space, 'table', 'Burst table');
        await burst(w, space, table.id, {
          bodySave: (i) => w.http(`/api/tables/${table.id}/rows`, 'POST', { rows: [{ item: `Row ${i} zq${token()}` }] }, w.auth()),
          propSave: (i) => w.setProps(table.id, { owner: `owner-${i}`, round: i }),
        });
        await kindConverges(w, table, { found: [table.t] });
      },
    },
  ];
}
