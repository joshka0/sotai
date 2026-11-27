// L25-L29: what Settings shows around a link: messages, a clean address, the reload, the double click, a failed list.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Case } from '../theme/evidence.ts';
import { email, sleep } from './world.ts';
import { LABEL, type LinkKit } from './linkKit.ts';

export function screenCases(k: LinkKit): Case[] {
  const { b, allFor, person, home, dialog, openSettings, linkButton, signedIn, linkInBrowser, alertIn } = k;

  return [
    { id: 'L25', name: 'a cancelled consent shows "Linking was cancelled." and writes no row', run: async () => {
      const actor = await person('cancel');
      const oid = randomUUID();
      const { path } = await home(actor);
      const page = await signedIn(actor, path);
      await linkInBrowser(page, { email: actor.email, oid, mode: 'cancel' });
      await b.shot(page, 'link-cancelled');
      assert.equal(await alertIn(page), 'Linking was cancelled.');
      assert.deepEqual(await allFor(oid), []);
    } },

    { id: 'L26', name: 'an unknown code shows the generic text with the code (80 characters at most, as text); the address loses the link parameters', run: async () => {
      const actor = await person('unknown-code');
      const { path } = await home(actor);
      const page = await b.page({ actor });
      const code = `quota_${'z'.repeat(200)}`;
      await b.goto(page, `${path}?keep=1&microsoftLink=failed&error=${code}&error_description=declined#top`);
      await dialog(page).waitFor();
      const text = await alertIn(page);
      assert.match(text, /^Couldn't link the Microsoft account \(code: (quota_z+)\)\.$/, text);
      const shown = /code: (\S+)\)/.exec(text)![1];
      assert.ok(shown.length <= 80 && code.startsWith(shown), `the code shown has ${shown.length} characters`);
      await page.waitForFunction(() => !location.search.includes('microsoftLink'));
      const url = new URL(page.url());

      for (const p of ['microsoftLink', 'error', 'error_description']) assert.equal(url.searchParams.has(p), false, `the address keeps ${p}`);
      assert.equal(url.pathname, path); assert.equal(url.searchParams.get('keep'), '1'); assert.equal(url.hash, '#top');
      const page2 = await b.page({ actor });
      await b.goto(page2, `${path}?microsoftLink=failed&error=${encodeURIComponent('<b>bold</b>')}`);
      await alertIn(page2);
      assert.equal(await dialog(page2).locator('[role="alert"] b').count(), 0, 'the code is markup, not text');
      await b.shot(page, 'link-unknown-code');
    } },

    { id: 'L27', name: 'a reload after the return shows no stale message', run: async () => {
      const actor = await person('reload');
      const { path } = await home(actor);
      const page = await signedIn(actor, path);
      await linkInBrowser(page, { email: email('elsewhere'), oid: randomUUID() });
      assert.match(await alertIn(page), /different email address/, 'control: the message shows after the return');
      await page.reload();
      await page.getByRole('button', { name: 'User menu', exact: true }).waitFor();
      await page.waitForTimeout(1500);
      assert.equal(await dialog(page).count(), 0, 'Settings opened again after the reload');
      assert.equal(await page.getByText(/different email address/).count(), 0, 'the message shows again');
    } },

    { id: 'L28', name: 'the button is disabled while the link starts; a double click sends one /link-social', run: async () => {
      const actor = await person('double-click');
      const { path } = await home(actor);
      const page = await signedIn(actor, path);
      let sent = 0;
      await page.route('**/api/auth/link-social', async (route) => { sent++; await sleep(2000); await route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'gate_held', message: 'held by the gate' }) }); });
      await openSettings(page);
      await linkButton(page).waitFor();
      await linkButton(page).dblclick();
      const starting = dialog(page).getByRole('button', { name: 'Opening Microsoft…' });
      await starting.waitFor();
      assert.equal(await starting.isDisabled(), true, 'the button is enabled while the link starts');
      await b.shot(page, 'link-starting');
      await linkButton(page).waitFor({ timeout: 10_000 });
      await page.waitForTimeout(500);
      assert.equal(sent, 1, `${sent} /link-social requests`);
    } },

    { id: 'L29', name: 'a failed /list-accounts hides the Microsoft row', run: async () => {
      const actor = await person('list-fails');
      const { path } = await home(actor);
      const page = await signedIn(actor, path);
      await openSettings(page);
      await linkButton(page).waitFor();
      assert.ok((await dialog(page).innerText()).includes(LABEL), 'control: the row shows when the list loads');
      await page.route('**/api/auth/list-accounts', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"gate"}' }));
      await page.reload();
      await page.getByRole('button', { name: 'User menu', exact: true }).waitFor();
      await openSettings(page);
      await page.waitForTimeout(1500);
      await b.shot(page, 'link-list-failed');
      assert.equal(await linkButton(page).count(), 0, 'the button shows');
      assert.equal((await dialog(page).innerText()).includes(LABEL), false, 'the row shows');
    } },
  ];
}
