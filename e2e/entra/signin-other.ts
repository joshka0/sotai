// S3 (Microsoft off), S4 (demo instance), and the first-account form (S5).

import assert from 'node:assert/strict';
import type { Case } from '../theme/evidence.ts';
import { note } from '../theme/evidence.ts';
import type { Ctx } from './types.ts';
import { BOOTSTRAP_EMAIL } from './stack.ts';
import { GERMAN, LOG_IN, MICROSOFT, TOGGLE, accent, alertText, bg, emailField, microsoftButton, screenText, untilFocused, visibleButtons } from './signinUi.ts';
import { PASSWORD, type World } from './world.ts';

export function freshCases(_w: World, c: Ctx): Case[] {
  const b = c.browser;

  return [
    { id: 'S3', name: 'Microsoft off: the form is open at once with Email focused and its Sign in button is the primary button', run: async () => {
      const page = await b.page();
      await b.goto(page, '/');
      await emailField(page).waitFor({ timeout: 10_000 });
      await b.shot(page, 'microsoft-off');
      await untilFocused(page, (f) => f.startsWith('input|email'), 'Email has focus');
      assert.equal(await microsoftButton(page).count(), 0, 'no Microsoft button without Entra');
      assert.equal(await page.getByRole('button', { name: TOGGLE }).count(), 0, 'no link that opens a form that is already open');
      const submit = page.locator('form button[type="submit"]');
      assert.equal((await submit.innerText()).trim(), 'Sign in');
      assert.equal(await bg(submit), await accent(page), 'the submit button is the primary button');
    } },
    { id: 'S5', name: 'the first-account form says "Sign in" and never "Log in" (title, pending and failure text; English and German)', run: async () => {
      for (const lang of ['en', 'de'] as const) {
        const page = await b.page({ lang });
        await b.goto(page, '/');
        await page.getByRole('heading', { level: 1 }).waitFor();
        const seen: string[] = [await screenText(page)];
        await page.getByRole('button', { name: lang === 'en' ? 'Create the first account' : GERMAN.firstAccount }).click();
        await page.getByRole('heading', { level: 1 }).waitFor();
        seen.push(await screenText(page));
        await page.route('**/api/auth/sign-up/email', async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
        await page.locator('form input').first().fill('Someone');
        await page.getByLabel('Email', { exact: true }).fill('someone.else@example.com'); // not the bootstrap address: the server refuses
        await page.locator('input[type="password"]').fill('long enough password 1');
        await page.locator('form button[type="submit"]').click();
        await page.waitForTimeout(400);
        seen.push(await screenText(page)); // pending
        await alertText(page);
        seen.push(await screenText(page)); // failure
        await b.shot(page, `first-account-failed-${lang}`);
        seen.forEach((t, i) => assert.doesNotMatch(t, LOG_IN, `${lang}, state ${i}: "${t.match(LOG_IN)?.[0]}"`));

        if (lang === 'en') assert.match(seen[0], /Sign in/, 'the sign-in screen says Sign in');
        note(`${lang}: ${seen.length} first-account states scanned`);
      }
    } },
    { id: 'S10', name: 'the first account is created with the bootstrap address and then signs in with its password', run: async () => {
      const page = await b.page();
      await b.goto(page, '/');
      await page.getByRole('button', { name: 'Create the first account' }).click();
      await page.getByLabel('Name').fill('First administrator');
      await page.getByLabel('Email', { exact: true }).fill(BOOTSTRAP_EMAIL);
      await page.locator('input[type="password"]').fill(PASSWORD);
      await page.locator('form button[type="submit"]').click();
      await page.waitForFunction(async () => (await (await fetch('/api/auth/state')).json()).user?.email === 'bootstrap@example.com');
      const again = await b.page();
      await b.goto(again, '/');
      await emailField(again).fill(BOOTSTRAP_EMAIL);
      await again.getByLabel('Password', { exact: true }).fill(PASSWORD);
      await again.locator('form button[type="submit"]').click();
      await again.waitForFunction(async () => (await (await fetch('/api/auth/state')).json()).user?.email === 'bootstrap@example.com');
    } },
  ];
}

export function demoCases(w: World, c: Ctx): Case[] {
  const b = c.browser;

  return [
    { id: 'S4', name: 'a demo instance with Microsoft on: the demo accounts and the open form are shown; one click signs in as a demo account', run: async () => {
      const names = ['Dana Demo', 'Omar Demo'];
      const accounts = [];

      for (const [i, name] of names.entries()) {
        const a = await w.localAccount(`demo${i}`);
        accounts.push({ email: a.email, password: PASSWORD, name, role: 'editor', description: `Demo account ${i + 1}` });
      }

      await c.stack.restart({ FOLIO_DEMO_MODE: '1', FOLIO_DEMO_ACCOUNTS: JSON.stringify(accounts) });
      const page = await b.page();
      await b.goto(page, '/');
      await microsoftButton(page).waitFor();
      await b.shot(page, 'demo-instance');

      for (const name of names) assert.equal(await page.getByRole('button', { name: `Sign in as ${name}` }).isVisible(), true, `${name} is hidden`);
      assert.equal(await emailField(page).isVisible(), true, 'the form is hidden on a demo instance');
      assert.equal(await page.getByLabel('Password', { exact: true }).isVisible(), true);
      assert.equal(await page.getByRole('button', { name: TOGGLE }).count(), 0, 'the form is open, so no link');
      assert.equal(await bg(microsoftButton(page)), await accent(page), 'Microsoft is still the one accent button');
      assert.deepEqual((await visibleButtons(page)).filter((t) => t === MICROSOFT || /^Sign in$/.test(t)), [MICROSOFT, 'Sign in']);
      await page.getByRole('button', { name: `Sign in as ${names[0]}` }).click();
      await page.waitForFunction(async (mail) => (await (await fetch('/api/auth/state')).json()).user?.email === mail, accounts[0].email);
    } },
  ];
}
