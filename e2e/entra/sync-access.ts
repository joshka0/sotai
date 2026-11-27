// G12 (who may call the endpoints), X1 (the run log), X2 (the last 20 runs).

import assert from 'node:assert/strict';
import type { Case } from '../theme/evidence.ts';
import { note } from '../theme/evidence.ts';
import type { Ctx } from './types.ts';
import { okRun, settle } from './syncUtil.ts';
import type { World } from './world.ts';

export function accessCases(w: World, c: Ctx): Case[] {
  const f = w.fake;

  return [
    { id: 'G12', name: 'only an instance admin with a browser session can read or run the sync', run: async () => {
      await settle(w);
      const member = await w.localAccount('plainmember');
      const pat = w.ok(await w.http('/api/me/tokens', 'POST', { name: 'Entra gate', scopes: ['read', 'write'] }, { cookie: w.admin.cookie }), 'admin PAT').token as string;
      const runs = () => w.count('SELECT count(*) n FROM entra_sync_runs');
      const before = await runs();

      const cases: [string, { cookie?: string; token?: string }, number[]][] = [
        ['anonymous', {}, [401]],
        ['member with a session', { cookie: member.cookie }, [403]],
        ['admin with a personal access token only', { token: pat }, [401, 403]],
      ];

      for (const [who, auth, statuses] of cases) {
        for (const method of ['GET', 'POST']) {
          const wire = await w.http('/api/admin/entra-sync', method, method === 'POST' ? {} : undefined, auth);
          assert.ok(statuses.includes(wire.status), `${who} ${method}: status ${wire.status}, expected ${statuses}`);
          assert.ok(!/outcome|startedAt|counts/.test(wire.text), `${who} ${method} leaked sync data`);
        }
      }

      assert.equal(await runs(), before, 'a refused call must not run the sync');
      assert.equal((await w.http('/api/admin/entra-sync', 'GET', undefined, { cookie: w.admin.cookie })).status, 200, 'control: the admin can read');

      for (const applyHeld of ['yes', true, 'F'.repeat(64)]) { // the old boolean body is no confirmation any more; the digest is 64 lower-case hex characters
        assert.equal((await w.http('/api/admin/entra-sync', 'POST', { applyHeld }, { cookie: w.admin.cookie })).status, 400, `applyHeld ${JSON.stringify(applyHeld)}: a bad body is a 400, not a run`);
      }

      assert.equal(await runs(), before, 'a bad body must not run the sync');
    } },

    { id: 'X1', name: 'run log lines name the outcome and counts, and carry no name or email of a directory user', run: async () => {
      await settle(w);

      for (const label of ['Ångström', 'Žofia Nováková']) w.graphUser(label.toLowerCase().replace(/[^a-z]/g, ''), { displayName: label });
      await okRun(w, 'log run');
      const log = c.stack.log();
      const lines = log.split('\n').filter((l) => l.includes('[entra-sync]'));
      assert.ok(lines.length >= 3, `expected one log line per run, saw ${lines.length}`);
      assert.ok(lines.some((l) => /ok/.test(l)), 'a line names the outcome');
      const secrets = [...f.users.values()].flatMap((u) => [u.mail, u.userPrincipalName, u.displayName]).filter((s): s is string => !!s && s.length > 3);
      const leaks = secrets.filter((s) => log.toLowerCase().includes(s.toLowerCase()));
      assert.deepEqual(leaks, [], `the server log carries directory data: ${leaks.slice(0, 3).join(' | ')}`);
      note(`${lines.length} run lines in the server log, ${secrets.length} names and emails checked`);
    } },

    { id: 'X2', name: 'the run table keeps the last 20 runs', run: async () => {
      await settle(w);

      for (let i = 0; i < 24; i++) await w.runSync();
      const rows = await w.rows('SELECT id FROM entra_sync_runs ORDER BY id');
      assert.equal(rows.length, 20, `${rows.length} runs kept`);
      assert.equal(rows.at(-1).id - rows[0].id, 19, 'the newest 20 runs are the ones kept');
    } },
  ];
}
