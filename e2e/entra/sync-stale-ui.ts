// C1 in the admin People tab: Apply held changes after the directory changed shows the admin that nothing was applied.

import assert from 'node:assert/strict';
import type { Locator } from '@playwright/test';
import type { Case } from '../theme/evidence.ts';
import type { Ctx, Group } from './types.ts';
import { found, okRun } from './syncUtil.ts';
import type { World } from './world.ts';

async function appears(what: string, wait: Promise<unknown>, block: Locator) {
  try { await wait; } catch { assert.fail(`${what}; the block shows: ${(await block.innerText()).replaceAll('\n', ' | ').slice(0, 700)}`); }
}

function uiCases(w: World, c: Ctx): Case[] {
  const b = c.browser;

  return [{ id: 'C1', name: 'a held run without a hold reason tells the admin that the directory changed and that nothing was applied, and Apply held changes then applies the new plan', run: async () => {
    const users = Array.from({ length: 14 }, (_, i) => w.graphUser(`stale-ui-${i}`, { displayName: `Held Person ${String.fromCharCode(65 + i)}` }));
    await okRun(w, 'provision 14 users');
    users.slice(0, 11).forEach((u) => { u.accountEnabled = false; });
    const page = await b.page({ actor: w.admin, width: 1280 });
    await b.goto(page, '/admin/access?tab=people');
    const block = page.getByRole('region', { name: 'Entra sync' });
    await block.waitFor();
    await block.getByRole('button', { name: 'Sync now' }).click();
    await appears('no held run', block.getByRole('button', { name: 'Apply held changes' }).waitFor({ timeout: 20_000 }), block);
    const first = await block.innerText();
    assert.match(first, /Last run: Held/);
    assert.ok(!/directory changed/i.test(first), `control: a held run with a reason does not say the directory changed: ${first}`);

    users[0].accountEnabled = true; // the fresh plan removes 10 users: below the cap, so it has no hold reason
    await block.getByRole('button', { name: 'Apply held changes' }).click();
    await appears('the admin is not told that the directory changed', block.getByText(/directory changed/i).waitFor({ timeout: 20_000 }), block);
    const text = await block.innerText();
    assert.match(text, /nothing was applied/i, `the admin is told that nothing was applied: ${text}`);
    assert.match(text, /Last run: Held/);
    assert.ok(!/more removals than/i.test(text), 'the block gives a cap reason for a plan below the cap');

    for (const u of users.slice(1, 11)) assert.ok(text.includes(u.displayName!), `the new plan lists ${u.displayName}: ${text}`);
    assert.ok(!text.includes(users[0].displayName!), 'the user who is enabled again is not listed');
    assert.equal(await block.getByRole('button', { name: 'Apply held changes' }).count(), 1, 'the admin can apply the new plan');
    const untouched = await w.scimUsers();
    assert.ok(users.every((u) => found(untouched, u.id)?.active), 'the old confirmation changed the wiki');
    await b.shot(page, 'held-no-reason');

    await block.getByRole('button', { name: 'Apply held changes' }).click();
    await appears('the new plan is not applied', block.getByText(/Last run: Finished/).waitFor({ timeout: 20_000 }), block);
    const after = await w.scimUsers();
    assert.ok(users.slice(1, 11).every((u) => found(after, u.id)?.active === false), 'the shown plan disabled its users');
    assert.equal(found(after, users[0].id)?.active, true);
    await b.shot(page, 'after-apply');
  } }];
}

export const staleUiGroups: Group[] = [{ name: 'fix2-stale-ui', ids: ['C1'], browser: true, cases: uiCases }];
