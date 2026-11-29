// Empty states, hints, the tour, and AI off, on the populated instance.

import assert from 'node:assert/strict';
import { z } from 'zod';
import type { Page, Locator } from '@playwright/test';
import { Actor, grant } from './api.ts';
import { visibleText } from './browser.ts';
import { note, save, Prerequisite } from '../theme/evidence.ts';
import { Gate, CREATE_ACTION, DEVELOPER_WORDS, INSTANCE_DECISION, AI_WORDS, HINTS, type Hint, mainControl, controlNames, oneSentence } from './gate.ts';

export function help(g: Gate) {
  const { http, browser, stack, c, s, u } = g;
  // Empty states
  g.test('E1', 'empty space home: name as heading, no developer words, New page for an editor', () =>
    g.withPage(u.member, async (page) => {
      await browser.goto(page, `/s/${s.empty}`);
      const heading = page.getByRole('main').getByRole('heading', { level: 1 }).first();
      await heading.waitFor();
      const text = await visibleText(page, 'main');
      note(text.slice(0, 500));
      await browser.shot(page, 'empty-space-editor');
      assert.equal((await heading.innerText()).trim(), 'Gate empty space', 'the heading is not the space name');
      assert.ok(!DEVELOPER_WORDS.test(text), `developer words: ${DEVELOPER_WORDS.exec(text)?.[0]}`);
      assert.equal((await mainControl(page, 'New page').count()) > 0, true, 'no main New page action for an editor');
    }),
  );

  for (const where of ['space', 'folder'])
    g.test('E2', `a viewer sees no create action on an empty ${where}`, async () => {
      await grant(g.admin, s.empty, u.waitA.id, 'viewer').catch(() => undefined);
      await g.withPage(u.waitA, async (page) => {
        await browser.goto(page, where === 'space' ? `/s/${s.empty}` : `/s/${s.closed}/d/${s.folder}`);
        await page.getByRole('main').waitFor();
        await page.waitForTimeout(1500);
        const controls = await controlNames(page.getByRole('main'));
        note(JSON.stringify(controls));
        assert.deepEqual(
          controls.filter((n) => CREATE_ACTION.test(n)),
          [],
          `a viewer is offered a create action on the empty ${where}`,
        );
      });
    });

  async function emptyState(page: Page, scope: Locator = page.locator('body')) {
    const state = scope.getByTestId('empty-state');
    await state.first().waitFor();
    assert.equal(await state.count(), 1, 'more than one empty state');
    const text = (await state.innerText()).trim();
    note(`empty state: ${text}`);
    assert.ok(oneSentence(text), `the empty state is not one sentence: "${text}"`);
  }

  g.test('E3', 'empty space says what belongs there', () =>
    g.withPage(u.member, async (page) => {
      await browser.goto(page, `/s/${s.empty}`);
      await emptyState(page, page.getByRole('main'));
    }),
  );
  g.test('E3', 'empty folder says what belongs there', () =>
    g.withPage(u.member, async (page) => {
      await browser.goto(page, `/s/${s.closed}/d/${s.folder}`);
      await emptyState(page, page.getByRole('main'));
    }),
  );
  g.test('E3', 'a search with no result says what belongs there', () =>
    g.withPage(u.member, async (page) => {
      await browser.goto(page, `/s/${s.closed}`);
      await page.getByRole('main').waitFor();
      await page.keyboard.press('Control+k');
      const dialog = page.getByRole('dialog', { name: 'Quick switcher' });
      await dialog.getByRole('combobox').fill('zzqx no such page 4821');
      await page.waitForTimeout(1500);
      await emptyState(page, dialog);
    }),
  );
  g.test('E3', 'empty trash says what belongs there', () =>
    g.withPage(g.admin, async (page) => {
      await browser.goto(page, '/trash');
      await emptyState(page, page.getByRole('main'));
    }),
  );
  g.screenChecks(
    'empty space home',
    async (page) => {
      await browser.goto(page, `/s/${s.empty}`);
      await page.getByRole('main').getByRole('heading', { level: 1 }).first().waitFor();
    },
    () => u.member,
  );

  // Hints
  async function openFor(page: Page, hint: Hint) {
    if (hint === 'ask-ai') {
      await browser.goto(page, `/s/${s.closed}`);
      await g.reveal(page, 'Ask AI');
      await page.getByRole('button', { name: 'Ask AI', exact: true }).first().click();
    }

    if (hint === 'graph') await browser.goto(page, `/s/${s.closed}/graph`);

    if (hint === 'table') await browser.goto(page, `/s/${s.closed}/p/${s.table}`);
  }

  for (const hint of HINTS)
    g.test('H2', `first ${hint} opens a one-time hint`, async () =>
      g.withPage(await g.hintUser('h2'), async (page) => {
        await openFor(page, hint);
        const el = page.locator(`[data-hint="${hint}"]`);
        await el.waitFor();
        g.hintTexts.push(await el.innerText());
        await browser.shot(page, `hint-${hint}`);
      }),
    );

  for (const hint of HINTS)
    g.test('H4', `${hint} hint takes no focus, hides nothing, blocks nothing`, async () =>
      g.withPage(await g.hintUser('h4'), async (page) => {
        await openFor(page, hint);
        const el = page.locator(`[data-hint="${hint}"]`);
        await el.waitFor();

        const facts = await el.evaluate((hintEl) => {
          const target = hintEl.getAttribute('data-hint-target');
          const control = target ? document.querySelector<HTMLElement>(target) : null;
          const r = control?.getBoundingClientRect();
          const top = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;

          return {
            target,
            found: !!control,
            visible: !!r && r.width > 0 && r.height > 0,
            covered: !!top && hintEl.contains(top),
            focusInHint: hintEl.contains(document.activeElement),
            modal: !!document.querySelector('[aria-modal="true"]'),
            inert: !!document.querySelector('main[inert], main [inert], [inert] main'),
          };
        });

        note(JSON.stringify(facts));
        assert.ok(facts.found && facts.visible, 'the explained control is not on screen');
        assert.ok(!facts.covered, 'the hint hides the control it explains');
        assert.ok(!facts.focusInHint, 'the hint took focus');
        assert.ok(!facts.modal && !facts.inert, 'the hint blocks input to the page');
      }),
    );

  for (const hint of HINTS)
    g.test('H3', `dismissed ${hint} hint stays dismissed after reload, sign-out and another browser`, async () => {
      const user = await g.hintUser(`h3${hint}`);
      await g.withPage(user, async (page) => {
        await openFor(page, hint);
        const el = page.locator(`[data-hint="${hint}"]`);
        await el.waitFor();
        await el.getByRole('button', { name: 'Dismiss tip', exact: true }).click();
        await el.waitFor({ state: 'detached' });
        const state = await user.state();
        const dismissed = z.array(z.string()).parse(state.user?.dismissedHints);
        note(`dismissedHints: ${JSON.stringify(dismissed)}`);
        assert.ok(dismissed.includes(hint), 'the dismissal is not stored for the user');
        await page.reload();
        await openFor(page, hint);
        await page.waitForTimeout(1500);
        assert.equal(await el.count(), 0, 'the hint is back after reload');
        await page.request.post(browser.url('/api/auth/sign-out'), { headers: { Origin: stack.base }, data: {} });
      });
      const again = new Actor(http, http.cookieOf((await http.signIn(user.email)).headers), user.email, user.id);
      await g.withPage(
        again,
        async (page) => {
          await openFor(page, hint);
          await page.waitForTimeout(1500);
          assert.equal(await page.locator(`[data-hint="${hint}"]`).count(), 0, 'the hint is back in another browser after sign-in');
        },
        'dark',
      );
    });
  // A hint shows once per user, so each screen check has its own user.
  g.screenChecks(
    'open hint',
    async (page) => {
      await openFor(page, 'table');
      await page.locator('[data-hint="table"]').waitFor();
    },
    (combo) => g.hintUser(combo),
  );

  // Tour
  async function startFromMenu(page: Page) {
    await browser.goto(page, `/s/${s.closed}`);
    await g.reveal(page, 'User menu');
    await page.getByRole('button', { name: 'User menu', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Take the tour', exact: true }).click();
    await page.locator('.driver-popover').waitFor();
  }

  g.test('H5', 'the tour starts from the user menu', () =>
    g.withPage(u.member, async (page) => {
      await startFromMenu(page);
      await browser.shot(page, 'tour-menu');
    }),
  );
  g.test('H5', 'the tour starts from Cmd-K', () =>
    g.withPage(u.member, async (page) => {
      await browser.goto(page, `/s/${s.closed}`);
      await page.getByRole('main').waitFor();
      await page.keyboard.press('Control+k');
      const dialog = page.getByRole('dialog', { name: 'Quick switcher' });
      await dialog.getByRole('combobox').fill('tour');
      await dialog
        .getByRole('option', { name: /Take the tour/ })
        .first()
        .click();
      await page.locator('.driver-popover').waitFor();
    }),
  );
  g.test('H5', 'the tour has no other entry point and never starts by itself', () =>
    g.withPage(u.member, async (page) => {
      for (const route of ['/', `/s/${s.closed}`, `/s/${s.closed}/p/${s.table}`, `/s/${s.empty}`]) {
        await browser.goto(page, route);
        await page.waitForTimeout(1500);
        const entries = (await controlNames(page.locator('body'))).filter((n) => /tour/i.test(n));
        note(`${route}: ${JSON.stringify(entries)}`);
        assert.equal(await page.locator('.driver-popover:visible').count(), 0, `the tour started by itself on ${route}`);
        assert.deepEqual(entries, [], `${route} has another tour entry point`);
      }
    }),
  );

  // Both viewports: on a phone the sidebar drawer can cover a highlighted element.
  for (const viewport of ['desktop', 'phone'] as const)
    g.test('H6', `tour steps are on screen and not covered, at most six, Escape ends it, focus returns (${viewport})`, () =>
      g.withPage(
        u.member,
        async (page) => {
          await startFromMenu(page);
          const steps: { title: string; text: string; target: unknown }[] = [];

          for (let i = 0; i < 8; i++) {
            const popover = page.locator('.driver-popover');

            if (!(await popover.isVisible())) break;

            const target = await page.evaluate(() => {
              const el = document.querySelector('.driver-active-element');

              if (!el) return null;
              const r = el.getBoundingClientRect();
              // Ask what the page itself shows at the target's centre. During a tour, Driver.js hides its overlay
              // and popover behind pointer-events, sets pointer-events: none on the page (body.driver-active) and
              // raises the target (.driver-active-element); elementFromPoint would then always return the target.
              // So hide the tour layers and drop both classes for the probe, then restore them.
              const tour = [...document.querySelectorAll<HTMLElement>('.driver-overlay, .driver-popover')];
              const saved = tour.map((t) => t.style.visibility);
              tour.forEach((t) => {
                t.style.visibility = 'hidden';
              });
              const roots = [document.documentElement, document.body].filter((n) => n.classList.contains('driver-active'));
              roots.forEach((n) => n.classList.remove('driver-active'));
              el.classList.remove('driver-active-element');
              const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
              el.classList.add('driver-active-element');
              roots.forEach((n) => n.classList.add('driver-active'));
              tour.forEach((t, k) => {
                t.style.visibility = saved[k];
              });

              return {
                inView: r.width > 0 && r.height > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth,
                covered: !(hit && (hit === el || el.contains(hit))),
                hit: hit ? `${hit.tagName.toLowerCase()}${hit.className ? '.' + String(hit.className).split(' ').join('.') : ''}` : null,
              };
            });

            steps.push({
              title: await page
                .locator('.driver-popover-title')
                .innerText()
                .catch(() => ''),
              text: await page
                .locator('.driver-popover-description')
                .innerText()
                .catch(() => ''),
              target,
            });
            const next = page.locator('.driver-popover-next-btn');

            if (!(await next.isVisible())) break;
            await next.click();
            await page.waitForTimeout(400);
          }

          g.tourTexts.push(...steps.flatMap((st) => [st.title, st.text]));
          save(c.folder, 'H6-steps.json', steps);
          assert.ok(steps.length >= 1 && steps.length <= 6, `the tour has ${steps.length} steps`);
          steps.forEach((st, i) => assert.ok(st.target === null || (st.target as { inView: boolean }).inView, `step ${i + 1} points at an element off screen`));
          steps.forEach((st, i) =>
            assert.ok(
              st.target === null || !(st.target as { covered: boolean }).covered,
              `step ${i + 1} points at an element another element covers (${(st.target as { hit: string | null } | null)?.hit})`,
            ),
          );
          await startFromMenu(page);
          await page.keyboard.press('Escape');
          await page.locator('.driver-popover').waitFor({ state: 'detached', timeout: 4000 });
          const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName ?? 'none');
          note(`focus after Escape: ${focused}`);
          assert.equal(focused, 'User menu', 'focus did not return to the User menu button');
        },
        'light',
        viewport,
      ),
    );
  g.test('H7', 'tour and hints name no API key, provider or model', async () => {
    if (!g.tourTexts.length && !g.hintTexts.length) throw new Prerequisite('no tour step or hint was shown (H2, H6)');
    const text = [...g.tourTexts, ...g.hintTexts].join('\n');
    note(text.slice(0, 1200));
    assert.ok(!INSTANCE_DECISION.test(text), `instance decision named: ${INSTANCE_DECISION.exec(text)?.[0]}`);
  });
  g.screenChecks('open tour step', startFromMenu, () => u.member);

  // AI off is the instance runtime selection (ADR 0016).
  g.test('H7', 'with AI off, no Ask AI control, AI hint or AI tour step', async () => {
    await g.admin.json('/api/admin/assistant/runtime', 'PUT', { runtime: 'off' });
    const user = await g.inviteUser('ai.off@example.com', [{ node: s.closed, role: 'editor' }]);
    await g.withPage(user, async (page) => {
      for (const route of [`/s/${s.closed}`, `/s/${s.closed}/p/${s.table}`, `/s/${s.closed}/graph`]) {
        await browser.goto(page, route);
        await page.waitForTimeout(1500);
        assert.equal(await page.getByRole('button', { name: 'Ask AI', exact: true }).count(), 0, `${route} shows Ask AI with AI off`);
        assert.equal(await page.locator('[data-hint="ask-ai"]').count(), 0, `${route} shows the AI hint with AI off`);
      }

      await startFromMenu(page);
      const texts: string[] = [];

      for (let i = 0; i < 8 && (await page.locator('.driver-popover').isVisible()); i++) {
        texts.push(await page.locator('.driver-popover').innerText());
        const next = page.locator('.driver-popover-next-btn');

        if (!(await next.isVisible())) break;
        await next.click();
        await page.waitForTimeout(400);
      }

      note(texts.join(' | ').slice(0, 1000));
      assert.ok(!texts.some((t) => AI_WORDS.test(t)), 'a tour step names AI with AI off');
    });
  });
}
