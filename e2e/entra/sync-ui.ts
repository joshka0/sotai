// G14: the Entra sync block in the admin People tab, driven as an admin would.

import assert from 'node:assert/strict';
import type { Case } from '../theme/evidence.ts';
import type { Ctx } from './types.ts';
import { BOOTSTRAP_EMAIL } from './stack.ts';
import { found } from './syncUtil.ts';
import type { World } from './world.ts';

export function uiCases(w: World, c: Ctx): Case[] {
  const b = c.browser;
  const f = w.fake;

  return [
    { id: 'G14', name: 'the admin People tab shows the last run, the last good run, refused and held items, Sync now and Apply held changes', run: async () => {
      const users = Array.from({ length: 12 }, (_, i) => w.graphUser(`ui-${i}`, { displayName: `Person Number${String.fromCharCode(65 + i)}` }));
      const twin = w.graphUser('admin-twin', { mail: BOOTSTRAP_EMAIL });
      const page = await b.page({ actor: w.admin, width: 1280 });
      await b.goto(page, '/admin/access?tab=people');
      const block = page.getByRole('region', { name: 'Entra sync' });
      await block.waitFor();
      assert.match(await block.innerText(), /No sync has run yet/);
      await b.shot(page, 'before-first-run');

      await block.getByRole('button', { name: 'Sync now' }).click();
      await block.getByText(/Last run: Finished/).waitFor();
      let text = await block.innerText();
      assert.match(text, /12 added/, `the last run shows what it applied: ${text}`);
      assert.match(text, /Last good run: /);
      const status = await w.syncStatus();
      assert.equal(status.last.refused.length, 1);
      const reason = status.last.refused[0].reason.replaceAll('_', ' ');
      assert.ok(text.includes('Sotai refused these changes'), `the refused item is listed: ${text}`);
      assert.ok(text.toLowerCase().includes(reason.toLowerCase()), `the refusal shows its reason "${reason}": ${text}`);
      await b.shot(page, 'after-first-run-with-refusal');

      users.slice(0, 11).forEach((u) => { u.accountEnabled = false; }); // 11 removals: over the cap of 10
      await block.getByRole('button', { name: 'Sync now' }).click();
      await block.getByText(/Last run: Held/).waitFor();
      text = await block.innerText();

      for (const u of users.slice(0, 11)) assert.ok(text.includes(u.displayName!), `held list names ${u.displayName}: ${text}`);
      assert.ok(!text.includes(users[11].displayName!), 'the user who is not held is not listed');
      await block.getByRole('button', { name: 'Apply held changes' }).waitFor();
      await b.shot(page, 'held');
      const all = await w.scimUsers();
      assert.ok(users.slice(0, 11).every((u) => found(all, u.id)?.active), 'a held run applied something');

      await block.getByRole('button', { name: 'Apply held changes' }).click();
      await block.getByText(/Last run: Finished/).waitFor();
      assert.equal(await block.getByRole('button', { name: 'Apply held changes' }).count(), 0, 'the button goes after the plan is applied');
      const after = await w.scimUsers();
      assert.ok(users.slice(0, 11).every((u) => found(after, u.id)?.active === false), 'Apply held changes disabled the held users');
      assert.equal(found(after, users[11].id)?.active, true);
      void twin; void f;
      await b.shot(page, 'after-apply');
    } },
  ];
}
