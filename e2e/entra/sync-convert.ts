// G2 and X3: an existing account meets the sync. G2: a local account with the work
// email is converted and keeps everything but its password and sessions. X3: an
// account that Microsoft sign-in made before the first run is managed from then on.

import assert from 'node:assert/strict';
import type { Case } from '../theme/evidence.ts';
import { note } from '../theme/evidence.ts';
import type { Ctx } from './types.ts';
import { found, okRun, settle, same } from './syncUtil.ts';
import { email, sleep, type World } from './world.ts';

export function convertCases(w: World, _c: Ctx): Case[] {
  const f = w.fake;

  return [
    { id: 'G2', name: 'a local account with the work email is converted: same id, grants and history; no password, no browser session', run: async () => {
      await settle(w);
      const mail = email('convert');
      const local = await w.localAccount('lena', mail);
      const space = w.ok(await w.http('/api/spaces', 'POST', { name: `Convert space ${mail.slice(8, 14)}` }, { cookie: w.admin.cookie }), 'space');
      w.ok(await w.http(`/api/nodes/${space.id}/grants/user/${local.id}`, 'PUT', { role: 'editor' }, { cookie: w.admin.cookie }), 'grant editor');
      const page = w.ok(await w.http('/api/pages', 'POST', { parent: space.id, title: 'Lena notes', kind: 'doc' }, { cookie: local.cookie }), 'page');
      w.ok(await w.http(`/api/pages/${page.id}`, 'PUT', { markdown: '# Lena notes\n\nWritten before the conversion.' }, { cookie: local.cookie }), 'write');
      const visibleBefore = (w.ok(await w.http('/api/spaces', 'GET', undefined, { cookie: local.cookie }), 'spaces').spaces as { slug: string }[]).map((s) => s.slug);
      assert.ok(visibleBefore.includes(space.slug), `control: the local account sees the space ${space.slug}; it sees ${visibleBefore.join(',')}`);
      const historyBefore = await w.count('SELECT count(*) n FROM page_change_history WHERE actor_id = $1', [local.id]);
      assert.ok(historyBefore > 0, 'control: the account has page history');
      assert.equal(await w.count("SELECT count(*) n FROM accounts WHERE user_id = $1 AND provider_id = 'credential'", [local.id]), 1, 'control: a password account row');

      const twin = w.graphUser('lena', { mail: mail.toUpperCase() });
      const run = await okRun(w, 'convert run');
      assert.equal(run.counts.convert, 1, JSON.stringify(run));
      assert.equal(run.counts.provision ?? 0, 0, 'the work email belongs to a local account: no second account');
      assert.deepEqual(run.refused, []);

      const synced = found(await w.scimUsers(), twin.id);
      assert.equal(synced?.id, local.id, 'the converted account keeps its id');
      assert.equal(await w.count('SELECT count(*) n FROM users WHERE lower(email) = $1', [mail]), 1, 'one account for the work email');
      assert.equal(await w.count("SELECT count(*) n FROM accounts WHERE user_id = $1 AND provider_id = 'credential'", [local.id]), 0, 'the password account row must be gone');
      assert.equal(await w.count('SELECT count(*) n FROM users WHERE id = $1 AND password_hash IS NOT NULL', [local.id]), 0, 'the password hash must be gone');
      assert.ok((await w.passwordLogin(mail)).status >= 400, 'the old password must not sign in any more');
      const begin = Date.now();
      let session = await w.session(local.cookie), rowsGoneAt: number | undefined;

      for (let i = 0; i < 80 && (session || rowsGoneAt === undefined); i++) {
        await sleep(250);
        session = await w.session(local.cookie);

        if (rowsGoneAt === undefined && (await w.count('SELECT count(*) n FROM sessions WHERE user_id = $1', [local.id])) === 0) rowsGoneAt = Date.now() - begin;
      }

      note(`after the run: session rows gone after ${rowsGoneAt ?? 'never'} ms; old cookie ${session ? 'still valid' : 'rejected'} at ${Date.now() - begin} ms`);
      assert.ok(!session, `the old browser session still works ${Date.now() - begin} ms after the run (session rows gone after ${rowsGoneAt ?? 'never'} ms)`);
      assert.equal(await w.count('SELECT count(*) n FROM page_change_history WHERE actor_id = $1', [local.id]), historyBefore, 'page history stays');

      const viaMicrosoft = await w.ssoHttp({ email: mail, oid: twin.id });
      assert.equal(viaMicrosoft.user?.id, local.id, 'Microsoft sign-in opens the same account');
      const visibleAfter = (w.ok(await w.http('/api/spaces', 'GET', undefined, { cookie: viaMicrosoft.cookie }), 'spaces').spaces as { slug: string }[]).map((s) => s.slug);
      assert.ok(visibleAfter.includes(space.slug), 'the grant survives the conversion');
      const audit = await w.rows("SELECT meta FROM audit_log WHERE action = 'user.converted' AND target = $1", [local.id]);
      assert.equal(audit.length, 1, 'one conversion audit row');
      assert.equal(audit[0].meta.via, 'graph', `audit says which transport ran: ${JSON.stringify(audit[0].meta)}`);
      assert.equal(audit[0].meta.actor, 'sync');
    } },

    { id: 'X3', name: 'an account that Microsoft sign-in made before the first run is managed afterwards: no repeated conversion, disabled when it leaves the scope', run: async () => {
      await settle(w);
      const mail = email('early');
      const twin = w.graphUser('early', { mail }, false);
      const first = await w.ssoHttp({ email: mail, oid: twin.id });
      assert.ok(first.user, 'control: the first Microsoft sign-in works before any run');
      f.assign(twin.id);
      await okRun(w, 'run after the sign-in');
      const row = found(await w.scimUsers(), twin.id);
      assert.ok(row, 'the sync must manage the account that signed in first (it must be a synced user)');
      assert.equal(row.id, first.user.id, 'same account');
      assert.equal(await w.count('SELECT count(*) n FROM users WHERE lower(email) = $1', [mail]), 1);
      const again = await okRun(w, 'second run');
      assert.deepEqual(again.counts, {}, `the second run applies ${JSON.stringify(again.counts)}`);
      f.unassign(twin.id);
      await okRun(w, 'run after unassigning');
      assert.equal(found(await w.scimUsers(), twin.id)?.active, false, 'a user who leaves the scope must be disabled');
      assert.ok(same(row.userName, mail));
    } },
  ];
}
