// Sign-in screen helpers: what the user sees, in the browser.

import assert from 'node:assert/strict';
import type { Page } from '@playwright/test';
import fs from 'node:fs';
import { z } from 'zod';

export const MICROSOFT = 'Sign in with Microsoft';

export const TOGGLE = 'Sign in with email and password';

const bundle = (file: string) => JSON.parse(fs.readFileSync(new URL(`../../web/src/app/i18n/${file}`, import.meta.url), 'utf8'));

/** The sign-in texts of German, the second language the S5 cases scan: read from the bundles the app ships. */
const SignInBundle = z.object({ auth: z.object({ login: z.object({ emailToggle: z.string(), firstAccount: z.string(), microsoft: z.string() }) }) });
const AppBundle = z.object({ auth: z.object({ password: z.string() }) });

export const GERMAN = (() => {
  const login = SignInBundle.parse(bundle('signIn/de.json')).auth.login;

  return { toggle: login.emailToggle, firstAccount: login.firstAccount, microsoft: login.microsoft, password: AppBundle.parse(bundle('de.json')).auth.password };
})();

export const transparent = (c: string) => c === 'rgba(0, 0, 0, 0)' || c === 'transparent';

export const microsoftButton = (page: Page) => page.getByRole('button', { name: MICROSOFT });

export const emailField = (page: Page) => page.getByLabel('Email', { exact: true });

export const bg = (loc: ReturnType<Page['locator']>) => loc.evaluate((el) => getComputedStyle(el).backgroundColor);

/** The colour of the accent token, as the browser paints it. */
export const accent = (page: Page) =>
  page.evaluate(() => {
    const probe = document.createElement('div');
    probe.className = 'bg-accent';
    document.body.appendChild(probe);
    const colour = getComputedStyle(probe).backgroundColor;
    probe.remove();

    return colour;
  });

/** The name of the focused element, or its label text. */
export const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;

    return el ? `${el.tagName.toLowerCase()}|${el.getAttribute('type') ?? ''}|${(el.textContent ?? '').trim()}|${el.getAttribute('aria-label') ?? ''}` : 'none';
  });

/** The visible buttons, with their accessible text. */
export const visibleButtons = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('button')]
      .filter((b) => b.getBoundingClientRect().width > 0 && getComputedStyle(b).visibility !== 'hidden')
      .map((b) => (b.textContent ?? '').trim()),
  );

export async function untilFocused(page: Page, test: (f: string) => boolean, what: string) {
  let last = 'none';

  for (let i = 0; i < 30; i++) {
    last = await focused(page);

    if (test(last)) return last;
    await page.waitForTimeout(100);
  }

  assert.fail(`${what}: the focus is on ${last}`);
}

/** The text of the alert that the sign-in screen shows. */
export async function alertText(page: Page): Promise<string> {
  const alert = page.getByRole('alert').first();
  await alert.waitFor({ state: 'visible' });

  return (await alert.innerText()).replace(/\s+/g, ' ').trim();
}

export const screenText = async (page: Page) => (await page.locator('body').innerText()).replace(/\s+/g, ' ');

export const LOG_IN = /log\s?in|einlogg/i;
