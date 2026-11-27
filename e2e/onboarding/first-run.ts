// Static repository checks, then a first run: browser sign-up, the start screen and Start blank.

import assert from 'node:assert/strict';
import { z } from 'zod';
import type { Page } from '@playwright/test';
import { BOOTSTRAP_EMAIL } from './stack.ts';
import { Actor, PASSWORD, createSpace, adminSpaces } from './api.ts';
import { visibleText } from './browser.ts';
import { removedText, usedKeys, tourLibrary } from './static.ts';
import { note } from '../theme/evidence.ts';
import { Gate, CHOICES, AI_WORDS, startScreen, choose, accessibleNames, mainControl, noUnaskedTour } from './gate.ts';

export function firstRun(g: Gate) {
  const { http, browser, stack, c, s, u } = g;
  // ---- Static repository checks ----
  g.phase('repository', async () => undefined);
  g.test('S1', 'no removed wizard keys or "Everything lives in Git" text', async () => removedText(c.folder));
  g.test('S1', 'every onboarding key exists in every locale', async () => usedKeys(c.folder));
  g.test('H8', 'tour library is Driver.js 1.10.2 (MIT), no new AGPL/GPL dependency', async () => tourLibrary(c.folder));

  // ---- First run, browser sign-up, start blank ----
  let signupPage: Page | undefined;
  g.phase('first run', async () => {
    await g.fresh('first-run');
    const page = await browser.page(null);
    signupPage = page;
    await browser.goto(page, '/');
    await page.getByRole('button', { name: 'Create the first account', exact: true }).click();
    await page.getByLabel('Name', { exact: true }).fill('Gate Admin');
    await page.getByLabel('Email', { exact: true }).fill(BOOTSTRAP_EMAIL);
    await page.getByLabel('Password (at least 8 characters)', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Create and sign in', exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('input[type="password"]'), undefined, { timeout: 20_000 });
    const cookie = (await page.context().cookies(stack.base)).map((k) => `${k.name}=${k.value}`).join('; ');
    g.admin = new Actor(http, cookie, BOOTSTRAP_EMAIL);
    g.admin.id = z.string().parse((await g.admin.state()).user?.id);
  });
  g.test('H1', 'first-admin sign-up opens no tour, feature or AI screen', async () => {
    assert.ok(signupPage);

    try {
      await noUnaskedTour(signupPage);
      await browser.shot(signupPage, 'after-signup');
    } finally {
      await signupPage.context().close();
    }
  });
  g.test('A1', 'one start screen with exactly three choices, no steps, features or AI', () =>
    g.withPage(g.admin, async (page) => {
      await browser.goto(page, '/');
      await startScreen(page).waitFor();
      await browser.shot(page, 'start-screen');
      const names = await accessibleNames(startScreen(page).getByRole('radiogroup'), ['radio']);
      note(`choices: ${JSON.stringify(names)}`);
      assert.equal(await startScreen(page).getByRole('radiogroup').count(), 1, 'one choice group');
      assert.deepEqual(
        names.map((n) => CHOICES.find((choice) => n.startsWith(choice)) ?? n),
        CHOICES,
        'exactly import, start blank, use a template',
      );
      assert.equal(await page.getByRole('progressbar').count(), 0, 'the start screen has a step counter');
      const text = await visibleText(page);
      note(text.slice(0, 600));
      assert.ok(!/step \d+ of \d+/i.test(text), 'the start screen names a step count');
      assert.ok(!AI_WORDS.test(text), 'the start screen has AI text');
      assert.ok(!/works offline|in real time|data tables and forms|whiteboards and diagrams/i.test(text), 'the start screen has a feature list');
    }),
  );
  g.test('X2', 'start screen opens with focus on its heading', () =>
    g.withPage(g.admin, async (page) => {
      await browser.goto(page, '/');
      await startScreen(page).waitFor();
      const focused = await browser.focusOnHeading(page);
      note(`focus: ${focused}`);
      assert.match(focused, /^H1:/, 'focus is not on the start screen heading');
    }),
  );
  g.test('X1', 'choice group: one tab stop, arrow keys, visible focus', () =>
    g.withPage(g.admin, async (page) => {
      await browser.goto(page, '/');
      await startScreen(page).waitFor();
      // The focused element, as the accessibility tree sees it: a radio inside the choice group, named by its label.
      const focusedRadio = page.getByRole('radiogroup').getByRole('radio').and(page.locator(':focus'));
      const inGroup = async () => ((await focusedRadio.count()) ? ((await accessibleNames(focusedRadio, ['radio']))[0] ?? '') : '');
      let entered = '';

      for (let i = 0; i < 20 && !entered; i++) {
        await page.keyboard.press('Tab');
        entered = await inGroup();
      }

      assert.ok(entered, 'Tab never reaches the choice group');

      // The input is hidden under HeroUI's styled control; the ring is drawn on that control, in the focused radio's row.
      const ring = await page.evaluate(() => {
        const row = document.activeElement!.closest('label')!;
        const s = getComputedStyle(row.querySelector('[data-slot="radio-control"]') ?? document.activeElement!);

        return { outline: `${s.outlineStyle} ${s.outlineWidth}`, shadow: s.boxShadow };
      });

      note(`focus style: ${JSON.stringify(ring)}`);
      assert.ok(!/^none|0px$/.test(ring.outline) || ring.shadow !== 'none', 'the focused choice shows no visible focus');
      await page.keyboard.press('Tab');
      assert.equal(await inGroup(), '', 'the choice group has more than one tab stop');
      await page.keyboard.press('Shift+Tab');
      const back = await inGroup();
      assert.ok(back, 'Shift+Tab does not return to the group');
      await page.keyboard.press('ArrowDown');
      const moved = await inGroup();
      const checked = String(await focusedRadio.isChecked());
      note(`entered=${entered} back=${back} moved=${moved} checked=${checked}`);
      assert.ok(moved && moved !== back, 'arrow keys do not move between choices');
      assert.equal(checked, 'true', 'arrow keys do not select the focused choice');
    }),
  );
  g.screenChecks(
    'start screen',
    async (page) => {
      await browser.goto(page, '/');
      await startScreen(page).waitFor();
    },
    () => g.admin,
  );
  g.test('X2', 'a choice panel opens with focus on its heading', () =>
    g.withPage(g.admin, async (page) => {
      await browser.goto(page, '/');
      await choose(page, 'Start blank');
      await page.getByRole('textbox', { name: 'Space name', exact: true }).waitFor();
      const focused = await browser.focusOnHeading(page);
      note(`focus: ${focused}`);
      assert.match(focused, /^H1:/, 'focus is not on the panel heading');
    }),
  );

  for (const how of ['back', 'reload', 'sign-out'] as const)
    g.test('A7', `leaving the start screen by ${how} creates nothing`, async () => {
      const actor = how === 'sign-out' ? new Actor(http, http.cookieOf((await http.signIn(BOOTSTRAP_EMAIL)).headers), BOOTSTRAP_EMAIL) : g.admin;
      await g.withPage(actor, async (page) => {
        await browser.goto(page, '/');
        await page.waitForTimeout(300);
        await browser.goto(page, '/');
        await choose(page, how === 'sign-out' ? 'Use a template' : 'Start blank');

        if (how === 'back') await page.goBack();

        if (how === 'reload') await page.reload();

        if (how === 'sign-out') {
          const r = await page.request.post(browser.url('/api/auth/sign-out'), { headers: { Origin: stack.base }, data: {} });
          note(`sign-out ${r.status()}`);
          await page.reload();
        }

        await page.waitForTimeout(1500);
      });
      const after = await g.counts();
      note(JSON.stringify(after));
      assert.equal(after.spaces, 0, `leaving by ${how} created a space`);
      assert.equal(after.content, 0, `leaving by ${how} created a page`);
    });
  g.test('A3', 'start blank creates exactly one space and lands on its home with New page', () =>
    g.withPage(g.admin, async (page) => {
      await browser.goto(page, '/');
      await choose(page, 'Start blank');
      await page.getByRole('textbox', { name: 'Space name', exact: true }).fill('Gate blank space');
      await page.getByRole('button', { name: 'Create space', exact: true }).click();
      const slug = await browser.onSpaceHome(page);
      await browser.shot(page, 'blank-space-home');
      const after = await g.counts();
      note(JSON.stringify(after));
      assert.equal(after.spaces, 1, 'start blank must create exactly one space');
      assert.deepEqual(after.slugs, [slug]);
      assert.ok(await mainControl(page, 'New page').first().isEnabled(), 'the new space home has no New page action');
    }),
  );
  g.test('A2', 'no start screen once the instance has a space', async () => {
    if (!(await adminSpaces(g.admin)).length) {
      await createSpace(g.admin, 'Gate prerequisite space');
      note('A3 made no space; created one through POST /api/spaces');
    }

    const other = await g.inviteUser('second.user@example.com');

    for (const [who, actor] of [
      ['admin', g.admin],
      ['invited user', other],
    ] as const)
      await g.withPage(actor, async (page) => {
        await browser.goto(page, '/');
        await page.waitForTimeout(2500);
        assert.equal(await startScreen(page).count(), 0, `the start screen appears to the ${who}`);
        assert.equal(await page.getByRole('radio', { name: 'Start blank' }).count(), 0, `the ${who} is offered Start blank`);
      });
  });
}
