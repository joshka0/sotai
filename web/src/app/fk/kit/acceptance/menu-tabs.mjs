// Menu (KN-*) and tabs (KT-*) items that need a real browser, and the Trash page select check (KP-01).
import { HARNESS, TRASH, equal, readout, settle, waitReady } from './runner.mjs';

export async function run(check) {
  // ---------- Menu ----------
  const items = ['Rename', 'Move', 'Duplicate', 'Delete'];
  const trigger = (page) => page.getByRole('button', { name: 'More', exact: true });
  const menuItems = (page) => page.getByRole('menuitem');
  const activeItem = (page) => page.evaluate(() => document.querySelector('.kit-menu-item--active')?.textContent?.trim() ?? null);
  const activeCount = (page) => page.locator('.kit-menu-item--active').count();

  const openMenu = async (page) => {
    await waitReady(page);
    await trigger(page).focus();
    await page.keyboard.press('Enter');
    await menuItems(page).first().waitFor({ timeout: 10000 });
    await page.waitForTimeout(350);
  };

  await check('KN-01 the trigger is named by the trigger label', HARNESS, async (page) => {
    await waitReady(page);
    equal(await trigger(page).count(), 1, 'buttons named More');
  });
  await check('KN-02 Enter, Space and a click open the menu; all items have the role menuitem', HARNESS, async (page) => {
    await waitReady(page);
    await trigger(page).focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(350);
    equal(
      await menuItems(page)
        .allInnerTexts()
        .then((list) => list.map((s) => s.trim())),
      items,
      'menuitems after Enter',
    );
    await page.keyboard.press('Escape');
    await page.waitForTimeout(350);
    equal(await menuItems(page).count(), 0, 'menuitems after Escape');
    await trigger(page).focus();
    await page.keyboard.press('Space');
    await page.waitForTimeout(350);
    equal(await menuItems(page).count(), items.length, 'menuitems after Space');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(350);
    await trigger(page).click();
    await page.waitForTimeout(350);
    equal(await menuItems(page).count(), items.length, 'menuitems after a click');
    equal(await page.locator('.kit-menu-item').count(), items.length, 'menu entries without the menuitem role');
  });
  await check('KN-03 ArrowDown and ArrowUp move the active item and wrap at the ends', HARNESS, async (page) => {
    await openMenu(page);
    const start = items.indexOf(await activeItem(page));

    if (start < 0) fail(`no active item after opening (got ${await activeItem(page)})`);
    const down = [];

    for (let i = 0; i < items.length + 1; i++) {
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(100);
      down.push(await activeItem(page));
    }

    equal(
      down,
      Array.from({ length: items.length + 1 }, (_, i) => items[(start + i + 1) % items.length]),
      'ArrowDown walk, wrapping',
    );
    const up = [];

    for (let i = 0; i < items.length + 1; i++) {
      await page.keyboard.press('ArrowUp');
      await page.waitForTimeout(100);
      up.push(await activeItem(page));
    }

    equal(
      up,
      Array.from({ length: items.length + 1 }, (_, i) => items[(((start + 1 - i - 1) % items.length) + items.length) % items.length]),
      'ArrowUp walk, wrapping',
    );
  });
  await check('KN-04 a typed letter moves to the first item that starts with it', HARNESS, async (page) => {
    await openMenu(page);
    await page.keyboard.press('m');
    await page.waitForTimeout(150);
    equal(await activeItem(page), 'Move', 'active item after typing m');
    await page.waitForTimeout(1200);
    await page.keyboard.press('d');
    await page.waitForTimeout(150);
    equal(await activeItem(page), 'Duplicate', 'active item after typing d (the first of Duplicate and Delete)');
  });
  await check('KN-05 Enter or a click on an item selects it once and closes the menu', HARNESS, async (page) => {
    await openMenu(page);
    await page.keyboard.press('m');
    await page.waitForTimeout(150);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(450);
    equal([await readout(page, 'chosen'), await menuItems(page).count()], ['Move', 0], 'chosen and open items after Enter');
    await trigger(page).click();
    await page.waitForTimeout(350);
    await menuItems(page).filter({ hasText: 'Duplicate' }).click();
    await page.waitForTimeout(450);
    equal([await readout(page, 'chosen'), await menuItems(page).count()], ['Move,Duplicate', 0], 'chosen and open items after a click');
  });
  await check('KN-06 Escape and an outside click close the menu without a selection; Escape returns focus to the trigger', HARNESS, async (page) => {
    await openMenu(page);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(450);
    equal([await menuItems(page).count(), await readout(page, 'chosen')], [0, ''], 'open items and chosen after Escape');
    equal(await trigger(page).evaluate((el) => el === document.activeElement), true, 'focus is on the trigger after Escape');
    await trigger(page).click();
    await page.waitForTimeout(350);
    equal(await menuItems(page).count(), items.length, 'precondition: open again');
    await page.mouse.click(1270, 790);
    await page.waitForTimeout(450);
    equal([await menuItems(page).count(), await readout(page, 'chosen')], [0, ''], 'open items and chosen after an outside click');
  });
  await check('KN-07 the active item has the state kit-menu-item--active, and only one', HARNESS, async (page) => {
    await openMenu(page);
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(100);
    equal(await activeCount(page), 1, 'items with the active state');
    const states = await menuItems(page).evaluateAll((list) => list.map((el) => el.classList.contains('kit-menu-item--active')));
    equal(states.filter(Boolean).length, 1, 'exactly one active item');
  });
  await check('KN-08 a destructive item has the danger text class', HARNESS, async (page) => {
    await openMenu(page);
    const danger = await menuItems(page).evaluateAll((list) => list.map((el) => [el.textContent.trim(), el.classList.contains('text-danger')]));
    equal(
      danger,
      [
        ['Rename', false],
        ['Move', false],
        ['Duplicate', false],
        ['Delete', true],
      ],
      'text-danger per item',
    );
  });

  // ---------- Tabs ----------
  const strip1 = (page) => page.getByRole('tablist', { name: 'Sections', exact: true });
  const strip2 = (page) => page.getByRole('tablist', { name: 'Sections with a disabled tab', exact: true });

  const focusedTab = (page) =>
    page.evaluate(() => {
      const el = document.activeElement;

      return el?.getAttribute('role') === 'tab' ? el.textContent.replace(/\d+$/, '').trim() : null;
    });

  await check('KT-03 ArrowRight and ArrowLeft move focus and selection, and wrap at the ends', HARNESS, async (page) => {
    await waitReady(page);

    const selected = () =>
      strip1(page)
        .locator('[role=tab][aria-selected=true]')
        .evaluate((el) => el.textContent.replace(/\d+$/, '').trim());

    await strip1(page)
      .getByRole('tab', { name: /^People/ })
      .focus();
    const walk = [];

    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft']) {
      await page.keyboard.press(key);
      await page.waitForTimeout(150);
      walk.push([await focusedTab(page), await selected()]);
    }

    equal(
      walk,
      [
        ['Matrix', 'Matrix'],
        ['Spaces', 'Spaces'],
        ['People', 'People'],
        ['Spaces', 'Spaces'],
        ['Matrix', 'Matrix'],
      ],
      'focus and selection after each key',
    );
  });
  await check('KT-04 only one tab is in the Tab order', HARNESS, async (page) => {
    await waitReady(page);
    await page.getByRole('combobox', { name: 'Locked space', exact: true }).evaluate((el) => {
      const stop = document.createElement('button');
      stop.id = 'stop';
      stop.textContent = 'stop';
      el.closest('label').after(stop);
      stop.focus();
    });
    await page.keyboard.press('Tab');
    equal(await focusedTab(page), 'People', 'first Tab stop in the strip is the selected tab');
    await page.keyboard.press('Tab');
    equal(
      await page.evaluate(() => document.activeElement?.closest('[role=tablist]')?.getAttribute('aria-label') === 'Sections'),
      false,
      'the next Tab leaves the first strip',
    );
    equal(
      await strip1(page)
        .locator('[role=tab]')
        .evaluateAll((list) => list.filter((el) => el.tabIndex >= 0).length),
      1,
      'tabs with a tabindex of 0 or more',
    );
  });
  await check('KT-05 a disabled tab cannot be selected by click or by keyboard', HARNESS, async (page) => {
    await waitReady(page);
    const matrix = strip2(page).getByRole('tab', { name: /^Matrix/ });
    equal(await matrix.getAttribute('data-disabled'), 'true', 'data-disabled of the disabled tab');
    await matrix.click({ force: true });
    await page.waitForTimeout(250);
    equal(await readout(page, 'disabledTab'), 'people', 'selected value after a click on the disabled tab');
    await strip2(page)
      .getByRole('tab', { name: /^People/ })
      .focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(250);
    equal([await focusedTab(page), await readout(page, 'disabledTab')], ['Spaces', 'spaces'], 'ArrowRight skips the disabled tab');
  });
  await check('KT-06 a count is part of the accessible name; 0 renders; undefined renders nothing', HARNESS, async (page) => {
    await waitReady(page);
    equal(
      await strip1(page)
        .getByRole('tab', { name: /^People\s*0$/ })
        .count(),
      1,
      'People with count 0',
    );
    equal(
      await strip1(page)
        .getByRole('tab', { name: /^Matrix\s*12$/ })
        .count(),
      1,
      'Matrix with count 12',
    );
    equal(await strip1(page).getByRole('tab', { name: 'Spaces', exact: true }).count(), 1, 'Spaces without a count');
  });
  await check('KT-07 the selected tab follows the parent value, not only the last click', HARNESS, async (page) => {
    await waitReady(page);
    await strip1(page)
      .getByRole('tab', { name: /^People/ })
      .click();
    await settle(page);
    await page.locator('#set-matrix').click();
    await settle(page);
    equal(
      await strip1(page)
        .getByRole('tab', { name: /^Matrix/ })
        .getAttribute('aria-selected'),
      'true',
      'Matrix selected by the parent',
    );
    equal(
      await strip1(page)
        .getByRole('tab', { name: /^People/ })
        .getAttribute('aria-selected'),
      'false',
      'People no longer selected',
    );
  });

  // ---------- Trash page: selects ----------
  await check('KP-01 KS-01/KS-05 the Trash filters are comboboxes named by their labels and their chevron does not block a click', TRASH, async (page) => {
    await page.getByText('Work plan').waitFor({ timeout: 90000 });
    equal(await page.getByRole('combobox', { name: 'Type', exact: true }).count(), 1, 'comboboxes named Type');
    equal(await page.getByRole('combobox', { name: 'Space', exact: true }).count(), 1, 'comboboxes named Space');

    const hit = await page.evaluate(() => {
      const select = document.querySelector('select.kit-select__control');
      const chevron = select.parentElement.querySelector('.kit-select__indicator');
      const b = chevron.getBoundingClientRect();

      return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === select;
    });

    equal(hit, true, 'the element under the chevron is the select');
  });
}
