// Command palette items (KC-*) that need a real browser: focus, key walks, hit testing, scrolling, IME, a 390px screen.
// The scene test (../command.scene.test.ts) owns the rendered roles, picks and the empty state.
import { HARNESS, activeIn, equal, fail, part, readout, waitReady } from './runner.mjs';

const PANEL = '.kit-command';

const ORDER = ['Work plan', 'Release notes', 'Onboarding guide', 'Incident review'];

const active = (page) =>
  page.evaluate(() => {
    const selected = [...document.querySelectorAll('.kit-command [role=option][aria-selected=true]')];

    return selected.length === 1 ? selected[0].querySelector('.truncate').textContent : `${selected.length} selected`;
  });

const press = async (page, key, times = 1) => {
  for (let i = 0; i < times; i++) {
    await page.keyboard.press(key);
    await page.waitForTimeout(80);
  }
};

const input = (page) => page.locator(`${PANEL} input[role=combobox]`);

async function openPalette(page, mode) {
  await waitReady(page);

  if (mode) await page.locator(`#palette-${mode}`).click();
  await part(page, 'palette').focus();
  await page.keyboard.press('Enter');
  await page.locator(PANEL).waitFor({ timeout: 10000 });
  await page.waitForTimeout(450);
}

export async function run(check) {
  await check(
    'KC-01 the palette has the role dialog with the given name; the box is an expanded combobox whose aria-controls names the list',
    HARNESS,
    async (page) => {
      await openPalette(page);
      equal(await page.getByRole('dialog', { name: 'Quick switcher' }).count(), 1, 'dialogs named Quick switcher');
      const box = page.locator(PANEL).getByRole('combobox', { name: 'Search pages' });
      equal(await box.count(), 1, 'comboboxes named Search pages');
      equal(await box.getAttribute('aria-expanded'), 'true', 'aria-expanded');
      equal(
        await box.evaluate((el) => document.getElementById(el.getAttribute('aria-controls') ?? '')?.getAttribute('role') ?? null),
        'listbox',
        'role of the element aria-controls names',
      );
    },
  );

  await check('KC-02 focus is in the box on open and stays there during arrow keys; Tab cannot leave the palette', HARNESS, async (page) => {
    await openPalette(page);
    equal(await input(page).evaluate((el) => el === document.activeElement), true, 'focus in the box after open');
    await press(page, 'ArrowDown', 3);
    await press(page, 'ArrowUp', 1);
    equal(await input(page).evaluate((el) => el === document.activeElement), true, 'focus in the box after arrow keys');
    const seen = [];

    for (let i = 0; i < 6; i++) {
      await press(page, 'Tab');
      seen.push(await activeIn(page, PANEL));
    }

    for (let i = 0; i < 3; i++) {
      await press(page, 'Shift+Tab');
      seen.push(await activeIn(page, PANEL));
    }

    equal(seen.every(Boolean), true, `focus stayed inside the palette (${seen.map(Number).join('')})`);
  });

  await check('KC-03 ArrowDown and ArrowUp walk all groups and wrap; Home and End go to the ends', HARNESS, async (page) => {
    await openPalette(page);
    equal(await active(page), ORDER[0], 'active item at open');
    const down = [];

    for (let i = 0; i < 5; i++) {
      await press(page, 'ArrowDown');
      down.push(await active(page));
    }

    equal(down, [ORDER[1], ORDER[2], ORDER[3], ORDER[0], ORDER[1]], 'ArrowDown walk across Recent and Pages, wrapping');
    await press(page, 'Home');
    equal(await active(page), ORDER[0], 'Home');
    await press(page, 'ArrowUp');
    equal(await active(page), ORDER[3], 'ArrowUp from the first wraps to the last');
    await press(page, 'Home');
    await press(page, 'End');
    equal(await active(page), ORDER[3], 'End');
  });

  await check('KC-04 aria-activedescendant names the active item; no items, no attribute', HARNESS, async (page) => {
    await openPalette(page);

    const named = () =>
      input(page).evaluate((el) => {
        const target = document.getElementById(el.getAttribute('aria-activedescendant') ?? '');

        return target ? `${target.getAttribute('role')}:${target.getAttribute('aria-selected')}:${target.querySelector('.truncate').textContent}` : null;
      });

    equal(await named(), 'option:true:Work plan', 'element named by aria-activedescendant at open');
    await press(page, 'ArrowDown', 2);
    equal(await named(), 'option:true:Onboarding guide', 'after two ArrowDown');
    equal(await active(page), 'Onboarding guide', 'the only selected item');
    await page.keyboard.type('zzz');
    await page.waitForTimeout(200);
    equal(await input(page).getAttribute('aria-activedescendant'), null, 'aria-activedescendant with no items');
  });

  await check('KC-05 Enter sends the active item once and closes nothing; Enter with no items sends nothing', HARNESS, async (page) => {
    await openPalette(page);
    await press(page, 'ArrowDown');
    await press(page, 'Enter');
    equal(await readout(page, 'picked'), 'p2', 'picked after one Enter');
    equal(await page.locator(PANEL).count(), 1, 'the palette is still open');
    await page.keyboard.type('zzz');
    await page.waitForTimeout(200);
    await press(page, 'Enter');
    equal(await readout(page, 'picked'), 'p2', 'picked after Enter with no items');
  });

  await check('KC-06 a click sends the item once; moving the pointer over an item makes it active', HARNESS, async (page) => {
    await openPalette(page);
    const row = (name) => page.locator(`${PANEL} [role=option]`).filter({ hasText: name });
    await row('Incident review').hover();
    await page.waitForTimeout(150);
    equal(await active(page), 'Incident review', 'active item under the pointer');
    await row('Onboarding guide').click();
    await page.waitForTimeout(150);
    equal(await readout(page, 'picked'), 'p3', 'picked after one click');
  });

  await check('KC-07 a new query makes the first item active; an active index past a shorter list never names a missing item', HARNESS, async (page) => {
    await openPalette(page);
    await press(page, 'ArrowDown', 2);
    equal(await active(page), 'Onboarding guide', 'precondition: third item active');
    await page.keyboard.type('i');
    await page.waitForTimeout(200);
    equal(
      [await readout(page, 'query'), await active(page)],
      ['i', 'Onboarding guide'],
      'query and active item after typing i (list: Onboarding guide, Incident review)',
    );
    await page.keyboard.press('Backspace');
    await page.waitForTimeout(150);
    await press(page, 'ArrowDown', 3);
    await page.keyboard.type('in');
    await page.waitForTimeout(200);
    equal(await active(page), 'Onboarding guide', 'first item active after a query change from a later item');
  });
  await check('KC-07 the active index past the end of a shorter list names an existing item', HARNESS, async (page) => {
    await openPalette(page, 'long');
    await press(page, 'End');
    equal(await active(page), 'Long page 60', 'precondition: last of 60 active');
    await page.evaluate(() => document.querySelector('#palette-short').click());
    await page.waitForTimeout(300);

    const state = await input(page).evaluate((el) => ({
      named: !!document.getElementById(el.getAttribute('aria-activedescendant') ?? ''),
      options: document.querySelectorAll('.kit-command [role=option]').length,
    }));

    equal(state, { named: true, options: 2 }, 'aria-activedescendant resolves, list shrank to 2');
    equal(await active(page), 'Release notes', 'exactly one selected item, the last of the shorter list');
  });

  await check('KC-08 the clear button empties the box and returns focus to it', HARNESS, async (page) => {
    await openPalette(page);
    const clear = page.locator(PANEL).getByRole('button', { name: 'Clear' });
    equal(await clear.count(), 0, 'clear buttons with an empty box');
    await page.keyboard.type('wor');
    await page.waitForTimeout(200);
    equal(await clear.count(), 1, 'clear buttons with text');
    await clear.click();
    await page.waitForTimeout(250);
    equal([await input(page).inputValue(), await readout(page, 'query')], ['', ''], 'box and query after clear');
    equal(await input(page).evaluate((el) => el === document.activeElement), true, 'focus in the box after clear');
    equal(await clear.count(), 0, 'clear buttons after clear');
  });

  await check('KC-09 Escape and a backdrop click close the palette and return focus to the opener; a click in it does not', HARNESS, async (page) => {
    await openPalette(page);
    const box = await page.locator(PANEL).boundingBox();
    await page.mouse.click(box.x + 4, box.y + 4);
    await page.waitForTimeout(400);
    equal(await page.locator(PANEL).count(), 1, 'palettes after a click inside');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(450);
    equal(await page.locator(PANEL).count(), 0, 'palettes after Escape');
    equal(await part(page, 'palette').evaluate((el) => el === document.activeElement), true, 'focus on the opener after Escape');
    await page.keyboard.press('Enter');
    await page.locator(PANEL).waitFor();
    await page.waitForTimeout(450);
    await page.mouse.click(8, 8);
    await page.waitForTimeout(450);
    equal(await page.locator(PANEL).count(), 0, 'palettes after a backdrop click');
    equal(await part(page, 'palette').evaluate((el) => el === document.activeElement), true, 'focus on the opener after a backdrop click');
  });

  await check('KC-12 the active item scrolls into view in a long list, and the page behind does not scroll', HARNESS, async (page) => {
    await openPalette(page, 'long');

    const scrollTops = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('*')]
          .filter((el) => el.scrollHeight - el.clientHeight > 50 && ['auto', 'scroll'].includes(getComputedStyle(el).overflowY) && !el.closest('.kit-command'))
          .map((el) => `${el.className.toString().split(' ')[0]}=${Math.round(el.scrollTop)}`),
      );

    const before = await scrollTops();

    if (before.length === 0) fail('precondition: the page behind has a scroll container');
    await press(page, 'ArrowDown', 30);

    const visible = await page.evaluate(() => {
      const list = document.querySelector('.kit-command__list');
      const item = document.querySelector('.kit-command [role=option][aria-selected=true]');
      const l = list.getBoundingClientRect();
      const i = item.getBoundingClientRect();

      return { inView: i.top >= l.top - 1 && i.bottom <= l.bottom + 1, scrolled: list.scrollTop > 0 };
    });

    equal(visible, { inView: true, scrolled: true }, 'active item 31 inside the list viewport, list scrolled');
    await press(page, 'End');
    await page.locator('.kit-command__list').hover();
    await page.mouse.wheel(0, 1500);
    await page.waitForTimeout(250);
    await page.mouse.move(8, 8);
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(250);
    equal(await scrollTops(), before, 'scroll positions of the page behind after wheels over the list and the backdrop');
  });

  // KC-13 is three checks, so one failure does not hide the others. A real IME is not available: the browser's own
  // composition is driven through the DevTools protocol (Input.imeSetComposition), and the keydowns an IME sends while
  // composing are dispatched as events with isComposing=true and keyCode 229.
  const composing = async (page) => {
    await openPalette(page);
    const client = await page.context().newCDPSession(page);
    await input(page).focus();
    // Composing text that still matches items, so a moved active item or a pick would be visible.
    await client.send('Input.imeSetComposition', { text: 'w', selectionStart: 1, selectionEnd: 1 });
    await page.waitForTimeout(250);
    equal([await input(page).inputValue(), await active(page)], ['w', 'Work plan'], 'precondition: box value and active item while composing');

    return client;
  };

  const composingKeys = (page) =>
    input(page).evaluate((el) => {
      const result = {};

      for (const key of ['ArrowDown', 'ArrowUp', 'Enter']) {
        const event = new KeyboardEvent('keydown', { key, isComposing: true, keyCode: 229, bubbles: true, cancelable: true });
        el.dispatchEvent(event);
        result[key] = event.defaultPrevented;
      }

      return result;
    });

  await check('KC-13 keydown during an IME composition is not prevented', HARNESS, async (page) => {
    await composing(page);
    equal(await composingKeys(page), { ArrowDown: false, ArrowUp: false, Enter: false }, 'defaultPrevented of ArrowDown, ArrowUp and Enter while composing');
  });
  await check('KC-13 arrow keys and Enter during an IME composition move nothing and pick nothing', HARNESS, async (page) => {
    await composing(page);
    await composingKeys(page);
    await page.waitForTimeout(150);
    equal([await active(page), await readout(page, 'picked')], ['Work plan', ''], 'active item and picks after keys during composition');
  });
  await check('KC-13 a composed and committed CJK text reaches the box and the query', HARNESS, async (page) => {
    const client = await composing(page);
    await client.send('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 });
    await input(page).fill('');
    await page.waitForTimeout(200);
    await client.send('Input.imeSetComposition', { text: 'にほ', selectionStart: 2, selectionEnd: 2 });
    await page.waitForTimeout(250);
    equal(await input(page).inputValue(), 'にほ', 'box value while composing Japanese');
    await client.send('Input.insertText', { text: '日本' });
    await page.waitForTimeout(250);
    equal([await input(page).inputValue(), await readout(page, 'query')], ['日本', '日本'], 'box value and query after the commit');
  });

  await check(
    'KC-14 the palette is painted above its backdrop and fits a 390px screen with no horizontal scroll',
    HARNESS,
    async (page) => {
      await openPalette(page);

      const hit = await page.evaluate(() => {
        const panel = document.querySelector('.kit-command');
        const b = panel.getBoundingClientRect();
        const at = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
        const list = panel.querySelector('.kit-command__list');

        return {
          inPanel: !!at && panel.contains(at),
          onBackdrop: !!at?.closest('.kit-command__backdrop'),
          left: Math.round(b.left),
          right: Math.round(b.right),
          panelOverflow: panel.scrollWidth - panel.clientWidth,
          listOverflow: list.scrollWidth - list.clientWidth,
          pageOverflow: document.documentElement.scrollWidth - innerWidth,
        };
      });

      equal([hit.inPanel, hit.onBackdrop], [true, false], 'element at the panel centre');
      equal(hit.left >= 0 && hit.right <= 390, true, `panel inside 0..390 (left ${hit.left}, right ${hit.right})`);
      equal([hit.panelOverflow, hit.listOverflow], [0, 0], 'horizontal overflow of the panel and its list');
    },
    { width: 390, height: 800 },
  );
}
