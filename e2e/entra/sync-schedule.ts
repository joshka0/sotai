// G15 and the 404 half of G12: the scheduled run, and an instance without Entra.
// The default interval of the gate's servers is 0 (see stack.ts), so these three
// instances set their own.

import assert from 'node:assert/strict';
import type { Case } from '../theme/evidence.ts';
import { note } from '../theme/evidence.ts';
import type { Ctx } from './types.ts';
import { found } from './syncUtil.ts';
import { sleep, type World } from './world.ts';

const runs = (w: World) =>
  w.rows<{ started_at: Date; trigger: string; outcome: string }>('SELECT started_at, trigger, outcome FROM entra_sync_runs ORDER BY id');

async function waitFor<A>(what: string, ms: number, probe: () => Promise<A | undefined>): Promise<A> {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(2000)) {
    const v = await probe();

    if (v !== undefined) return v;
  }

  assert.fail(`${what}: not seen within ${ms / 1000} s`);
}

export const scheduleGroups = [
  {
    name: 'schedule-every-minute',
    ids: ['G15'],
    env: { ENTRA_SYNC_INTERVAL_MINUTES: '1' },
    cases: (w: World, _c: Ctx): Case[] => [
      {
        id: 'G15',
        name: 'with ENTRA_SYNC_INTERVAL_MINUTES=1 the scheduled run repeats about every 60 s and applies the directory',
        run: async () => {
          const user = w.graphUser('scheduled');

          const two = await waitFor('two scheduled runs', 170_000, async () => {
            const r = (await runs(w)).filter((x) => x.trigger === 'schedule');

            return r.length >= 2 ? r : undefined;
          });

          const gap = two[1].started_at.getTime() - two[0].started_at.getTime();
          assert.ok(gap >= 50_000 && gap <= 75_000, `scheduled runs ${gap} ms apart, expected about 60 000`);
          assert.ok(
            two.every((r) => r.outcome === 'ok'),
            JSON.stringify(two),
          );
          assert.ok(found(await w.scimUsers(), user.id), 'the scheduled run provisioned the assigned user');
          note(`two scheduled runs ${gap} ms apart`);
        },
      },
    ],
  },
  {
    name: 'schedule-zero',
    ids: ['G15'],
    env: { ENTRA_SYNC_INTERVAL_MINUTES: '0' },
    cases: (w: World, c: Ctx): Case[] => [
      {
        id: 'G15',
        name: 'with ENTRA_SYNC_INTERVAL_MINUTES=0 nothing runs by itself (75 s watched)',
        run: async () => {
          const user = w.graphUser('never-scheduled');
          await sleep(75_000);
          assert.equal((await runs(w)).length, 0, 'a run happened with the schedule off');
          assert.equal(found(await w.scimUsers(), user.id), undefined, 'the user was provisioned without a run');
          assert.ok(!/\[entra-sync\]/.test(c.stack.log().replace(/\[entra-sync\] scheduled every/g, '')), 'the server logged a run');
        },
      },
    ],
  },
  {
    name: 'schedule-no-entra',
    ids: ['G15', 'G12'],
    env: {
      ENTRA_TENANT_ID: null,
      ENTRA_CLIENT_ID: null,
      ENTRA_CLIENT_SECRET: null,
      ENTRA_ISSUER: null,
      ENTRA_GRAPH_URL: null,
      ENTRA_SYNC_INTERVAL_MINUTES: '1',
    },
    cases: (w: World, c: Ctx): Case[] => [
      {
        id: 'G12',
        name: 'without Entra configuration the endpoints answer 404 to an admin',
        run: async () => {
          for (const method of ['GET', 'POST']) {
            const wire = await w.http('/api/admin/entra-sync', method, method === 'POST' ? {} : undefined, { cookie: w.admin.cookie });
            assert.equal(wire.status, 404, `${method} answered ${wire.status} ${wire.text.slice(0, 120)}`);
          }
        },
      },
      {
        id: 'G15',
        name: 'without Entra configuration a 1 minute interval runs nothing (75 s watched)',
        run: async () => {
          await sleep(75_000);
          assert.equal((await runs(w)).length, 0, 'a run was stored without Entra');
          assert.ok(!c.stack.log().includes('[entra-sync]'), 'the server logged sync activity without Entra');
        },
      },
    ],
  },
];
