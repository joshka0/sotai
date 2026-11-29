// S1, S2, S5, S10 (password half): the sign-in screen of an instance with Microsoft on.

import assert from 'node:assert/strict';
import type { Case } from '../theme/evidence.ts';
import { note } from '../theme/evidence.ts';
import type { Ctx } from './types.ts';
import { BOOTSTRAP_EMAIL } from './stack.ts';
import { GERMAN, LOG_IN, MICROSOFT, TOGGLE, accent, alertText, bg, emailField, microsoftButton, screenText, transparent, untilFocused, visibleButtons } from './signinUi.ts';
import { PASSWORD, type World } from './world.ts';

export function mainCases(w: World, c: Ctx): Case[] {
  const b = c.browser;

  return [
    { id: 'S1', name: 'Microsoft on: only the Microsoft button and the link show; the Microsoft button is the one accent button and has focus', run: async () => {
      const page = await b.page();
      await b.goto(page, '/');
      await microsoftButton(page).waitFor();
      await b.shot(page, 'microsoft-on-first-view');
      assert.deepEqual(await visibleButtons(page), [MICROSOFT, TOGGLE], 'the visible buttons before the user asks for the form');
      assert.equal(await emailField(page).count(), 0, 'the email field is not on the screen');
      assert.equal(await page.getByLabel('Password', { exact: true }).count(), 0, 'the password field is not on the screen');
      await untilFocused(page, (f) => f.startsWith('button|') && f.includes(MICROSOFT), 'the Microsoft button has focus');
      const colour = await bg(microsoftButton(page));
      assert.equal(colour, await accent(page), `the Microsoft button is filled with the accent colour, not ${colour}`);
      const link = await bg(page.getByRole('button', { name: TOGGLE }));
      assert.ok(transparent(link) || link !== colour, `the link button must not look primary (${link})`);
      assert.match(await page.getByRole('heading', { level: 1 }).innerText(), /^Sign in to /);
    } },

    { id: 'S2', name: 'the link opens the form and focuses Email; a failed password sign-in keeps the form open; Microsoft stays the only accent button', run: async () => {
      const page = await b.page();
      await b.goto(page, '/');
      await page.getByRole('button', { name: TOGGLE }).click();
      await emailField(page).waitFor();
      await untilFocused(page, (f) => f.startsWith('input|email'), 'Email has focus after the link');
      assert.equal(await page.getByLabel('Password', { exact: true }).isVisible(), true);
      const submit = page.locator('form button[type="submit"]');
      assert.equal((await submit.innerText()).trim(), 'Sign in');
      assert.notEqual(await bg(submit), await accent(page), 'the form button must not be a second primary button');
      assert.equal(await bg(microsoftButton(page)), await accent(page), 'Microsoft is still the accent button');
      await emailField(page).fill(BOOTSTRAP_EMAIL);
      await page.getByLabel('Password', { exact: true }).fill('a wrong password 1');
      await submit.click();
      const message = await alertText(page);
      assert.match(message, /sign in|password/i, `a failed sign-in says so: ${message}`);
      assert.equal(await emailField(page).isVisible(), true, 'the form closed after a failed attempt');
      assert.equal(await emailField(page).inputValue(), BOOTSTRAP_EMAIL);
      assert.equal(await page.getByLabel('Password', { exact: true }).isVisible(), true);
      await b.shot(page, 'failed-password');
    } },

    { id: 'S10', name: 'the bootstrap admin signs in with the password through the opened form', run: async () => {
      const page = await b.page();
      await b.goto(page, '/');
      await page.getByRole('button', { name: TOGGLE }).click();
      await emailField(page).fill(BOOTSTRAP_EMAIL);
      await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
      await page.locator('form button[type="submit"]').click();
      await microsoftButton(page).waitFor({ state: 'detached' });
      const me = await page.evaluate(async () => (await (await fetch('/api/auth/state')).json()).user?.email);
      assert.equal(me, BOOTSTRAP_EMAIL, 'the browser has the admin session');
      await b.shot(page, 'admin-signed-in');
    } },

    { id: 'S5', name: 'no "Log in" text on the sign-in screen in any state, in English and German', run: async () => {
      for (const lang of ['en', 'de'] as const) {
        const page = await b.page({ lang });
        await b.goto(page, '/');
        await microsoftButton(page).or(page.getByRole('button', { name: /Microsoft/ })).first().waitFor();
        const seen: string[] = [await screenText(page)];
        await page.getByRole('button', { name: lang === 'en' ? TOGGLE : GERMAN.toggle }).click();
        await emailField(page).waitFor();
        seen.push(await screenText(page));
        await page.route('**/api/auth/sign-in/email', async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
        await emailField(page).fill(BOOTSTRAP_EMAIL);
        await page.getByLabel(lang === 'en' ? 'Password' : GERMAN.password, { exact: false }).fill('a wrong password 2');
        await page.locator('form button[type="submit"]').click();
        await page.waitForTimeout(400);
        seen.push(await screenText(page)); // the pending text
        await page.getByRole('alert').first().waitFor();
        seen.push(await screenText(page)); // the failure text
        await page.goto(new URL('/?error=weird_code', b.base).href);
        await page.getByRole('alert').first().waitFor();
        seen.push(await screenText(page));
        seen.forEach((t, i) => assert.doesNotMatch(t, LOG_IN, `${lang}, state ${i}: "${t.match(LOG_IN)?.[0]}" in ${t.slice(0, 200)}`));

        if (lang === 'de') assert.ok(seen[0].includes(GERMAN.microsoft), 'the German screen is in German');
        note(`${lang}: ${seen.length} screen states scanned for "log in"`);
      }
    } },
  ];
}
