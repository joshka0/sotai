// Modal items (KM-*) on the harness page and on the Trash page (KP-01) that need a real browser.
import { HARNESS, TRASH, activeIn, equal, fail, part, waitReady } from './runner.mjs';

export async function run(check) {
  // ---------- Modal (the harness page and the Trash page share the same checks) ----------
  const modalTargets = [
    {
      label: 'harness',
      path: HARNESS,
      ready: waitReady,
      opener: (page) => part(page, 'open'),
      title: 'Delete forever?',
      description: 'This page cannot be restored.',
      viewport: { width: 1280, height: 800 },
    },
    {
      label: 'Trash page',
      path: TRASH,
      ready: (page) => page.getByText('Work plan').waitFor({ timeout: 90000 }),
      opener: (page) => page.getByRole('row', { name: /Work plan/ }).getByRole('button', { name: /Delete forever/ }),
      title: 'Delete forever?',
      description: /Work plan.*deleted permanently/,
      viewport: { width: 1280, height: 260 },
    },
  ];

  const panelSelector = '.modal__dialog';

  const dialogOpen = async (page, target) => {
    await target.opener(page).focus();
    await page.keyboard.press('Enter');
    await page.locator(panelSelector).first().waitFor({ timeout: 10000 });
    await page.waitForTimeout(450);
  };

  const prefix = (target) => (target.label === 'harness' ? '' : 'KP-01 ');

  for (const target of modalTargets) {
    const id = (text) => `${prefix(target)}${text} [${target.label}]`;
    await check(
      id('KM-01 the dialog has the role dialog, named by its title and described by its description'),
      target.path,
      async (page) => {
        await target.ready(page);
        await dialogOpen(page, target);
        equal(await page.getByRole('dialog', { name: target.title, description: target.description }).count(), 1, 'dialogs with that name and description');
      },
      target.viewport,
    );
    await check(
      id('KM-03 focus moves into the panel on open and Tab cannot leave the panel'),
      target.path,
      async (page) => {
        await target.ready(page);
        await dialogOpen(page, target);
        equal(await activeIn(page, panelSelector), true, 'focus inside the panel after open');
        const seen = [];

        for (let i = 0; i < 8; i++) {
          await page.keyboard.press('Tab');
          seen.push(await activeIn(page, panelSelector));
        }

        for (let i = 0; i < 4; i++) {
          await page.keyboard.press('Shift+Tab');
          seen.push(await activeIn(page, panelSelector));
        }

        equal(seen.every(Boolean), true, `focus stayed inside the panel on every Tab and Shift+Tab (${seen.map(Number).join('')})`);
      },
      target.viewport,
    );
    await check(
      id('KM-04 Escape closes the dialog and returns focus to the element that opened it'),
      target.path,
      async (page) => {
        await target.ready(page);
        await dialogOpen(page, target);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(450);
        equal(await page.locator(panelSelector).count(), 0, 'panels after Escape');
        equal(await target.opener(page).evaluate((el) => el === document.activeElement), true, 'focus is back on the opener');
      },
      target.viewport,
    );
    await check(
      id('KM-05 a click on the backdrop closes the dialog, a click in the panel does not'),
      target.path,
      async (page) => {
        await target.ready(page);
        await dialogOpen(page, target);
        const panel = page.locator(panelSelector).first();
        const box = await panel.boundingBox();
        await page.mouse.click(box.x + 24, box.y + 24);
        await page.waitForTimeout(450);
        equal(await page.locator(panelSelector).count(), 1, 'panels after a click in the panel');

        const outside = await page.evaluate(() => {
          const b = document.querySelector('.modal__dialog').getBoundingClientRect();

          return { x: Math.max(4, b.x / 2), y: 4 };
        });

        await page.mouse.click(outside.x, outside.y);
        await page.waitForTimeout(450);
        equal(await page.locator(panelSelector).count(), 0, 'panels after a click on the backdrop');
      },
      target.viewport,
    );
    await check(
      id('KM-07 the panel is painted above the backdrop'),
      target.path,
      async (page) => {
        await target.ready(page);
        await dialogOpen(page, target);

        const hit = await page.evaluate(() => {
          const panel = document.querySelector('.modal__dialog');
          const b = panel.getBoundingClientRect();
          const at = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);

          return { inPanel: !!at && panel.contains(at), onBackdrop: !!at?.closest('.modal__backdrop'), tag: at?.className?.toString().slice(0, 60) };
        });

        equal([hit.inPanel, hit.onBackdrop], [true, false], `element at the panel centre (${hit.tag})`);
      },
      target.viewport,
    );
    await check(
      id('KM-08 the page behind the dialog does not scroll while it is open'),
      target.path,
      async (page) => {
        await target.ready(page);

        // The Trash proof page mounts the page without the Shell's full-height containers: add them, as the Shell does.
        if (target.label !== 'harness') await page.addStyleTag({ content: 'body > div, body > div > div { height: 100%; }' });

        // The app never scrolls its window: each page scrolls in a container of its own. Check every scroll container.
        const scrollTops = () =>
          page.evaluate(() =>
            [...document.querySelectorAll('*')]
              .filter(
                (el) => el.scrollHeight - el.clientHeight > 50 && ['auto', 'scroll'].includes(getComputedStyle(el).overflowY) && !el.closest('.modal__dialog'),
              )
              .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}=${Math.round(el.scrollTop)}`),
          );

        const before = await scrollTops();

        if (before.length === 0) fail('precondition: the page has a scroll container with content to scroll');
        await dialogOpen(page, target);
        await page.mouse.move(24, 24);
        await page.mouse.wheel(0, 500);
        await page.waitForTimeout(300);
        await page.keyboard.press('PageDown');
        await page.waitForTimeout(300);
        equal(await scrollTops(), before, 'scroll positions after a wheel over the backdrop and PageDown while open');
        await page.keyboard.press('Escape');
        await page.waitForTimeout(450);
        await page.mouse.move(24, 24);
        await page.mouse.wheel(0, 500);
        await page.waitForTimeout(300);
        equal(
          (await scrollTops()).every((entry, i) => entry === before[i]),
          false,
          'control: the page scrolls once the dialog is closed',
        );
      },
      target.viewport,
    );
  }
}
