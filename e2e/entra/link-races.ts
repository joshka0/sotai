// L23, L24: two link callbacks at once, on one server or one on each of two servers.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Case } from '../theme/evidence.ts';
import { note } from '../theme/evidence.ts';
import { sleep } from './world.ts';
import { type LinkKit } from './linkKit.ts';

export function raceCases(k: LinkKit): Case[] {
  const { entraOf, allFor, person, linkHttp, barrier, second, outcome, refusedWith } = k;

  return [
    { id: 'L23', name: 'two link callbacks of one user with two oids, fired together (one server, or one on each of two servers), leave exactly one entra row (8 rounds)', run: async () => {
      // A callback holds the authorization queue for its whole run, so the two callbacks meet at the queue and the
      // advisory lock: both are sent at once, after both flows have their code from Microsoft.
      const other = await second();
      const outcomes: string[] = [];

      for (let round = 0; round < 8; round++) {
        const actor = await person(`race-self-${round}`);
        const x = randomUUID(), y = randomUUID();
        const meet = barrier(2), offset = round % 4 === 3 ? 3 : 0;

        const done = await Promise.all([
          linkHttp(actor, { email: actor.email, oid: x }, { beforeCallback: meet }),
          linkHttp(actor, { email: actor.email, oid: y }, { beforeCallback: async () => { await meet(); await sleep(offset); }, ...(round % 2 ? { callbackBase: other } : {}) }),
        ]);

        const rows = await entraOf(actor.id);
        outcomes.push(done.map((d) => outcome(d).error ?? outcome(d).link ?? `${d.status} at ${d.landed.pathname}`).join('/'));
        assert.equal(rows.length, 1, `round ${round}: ${rows.length} entra rows (${outcomes.at(-1)})`);
        assert.equal(done.filter((d) => outcome(d).link === 'done').length, 1, `round ${round}: ${outcomes.at(-1)}`);
        const loser = done.find((d) => outcome(d).link !== 'done')!;
        refusedWith(loser, 'microsoft_already_linked', `round ${round}: the second link`);
      }

      note(`outcomes: ${outcomes.join(', ')}; odd rounds sent the second callback to the second server`);
    } },

    { id: 'L24', name: 'two users who link one oid, callbacks fired together (one server, or one on each of two servers): one row; the loser ends with an error (8 rounds)', run: async () => {
      const other = await second();
      const outcomes: string[] = [];

      for (let round = 0; round < 8; round++) {
        const alex = await person(`race-a-${round}`), blair = await person(`race-b-${round}`);
        const oid = randomUUID();
        const meet = barrier(2), offset = round % 4 === 3 ? 3 : 0;

        const done = await Promise.all([
          linkHttp(alex, { email: alex.email, oid }, { beforeCallback: meet }),
          linkHttp(blair, { email: blair.email, oid }, { beforeCallback: async () => { await meet(); await sleep(offset); }, ...(round % 2 ? { callbackBase: other } : {}) }),
        ]);

        const rows = await allFor(oid);
        outcomes.push(done.map((d) => outcome(d).error ?? outcome(d).link ?? `${d.status} at ${d.landed.pathname}`).join('/'));
        assert.equal(rows.length, 1, `round ${round}: ${rows.length} rows for the oid (${outcomes.at(-1)})`);
        const winners = done.filter((d) => outcome(d).link === 'done');
        assert.equal(winners.length, 1, `round ${round}: ${winners.length} links ended with success (${outcomes.at(-1)})`);
        const winner = done[0] === winners[0] ? alex : blair;
        assert.equal(rows[0].user_id, winner.id, `round ${round}: the row belongs to the loser`);
        const loser = done.find((d) => d !== winners[0])!;
        assert.equal(outcome(loser).link, 'failed', `round ${round}: the loser did not come back with an error: ${loser.landed.href} (${loser.status})`);
        assert.ok(outcome(loser).error, `round ${round}: the loser has no error code`);
      }

      note(`outcomes: ${outcomes.join(', ')}; odd rounds sent the second callback to the second server`);
    } },

  ];
}
