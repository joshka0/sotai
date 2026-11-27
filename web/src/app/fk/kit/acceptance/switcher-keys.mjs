// Switcher items about opening, keys, the scope chip and the list's roles (SW-01..06, SW-15, SW-31, SW-34), in a real browser.
import { equal } from './runner.mjs';
import { HOST, box, expectOpen, focusedIsBox, openSwitcher, outs, palette, rowNamed, searches, stubbed } from './switcher-stub.mjs';

const stub = stubbed();

const selectedName = page => page.evaluate(() => document.querySelector('.kit-command [role=option][aria-selected=true]')?.textContent ?? null);

export async function run(check) {
  await check('SW-01 opening with a query puts the query in the box, focus in the box and the caret after the query', HOST(), async page => {
    await openSwitcher(page, '#open-tag');
    equal(await box(page).inputValue(), 'tag:runbook', 'box value');
    equal(await focusedIsBox(page), true, 'focus in the box');
    equal(await box(page).evaluate(el => [el.selectionStart, el.selectionEnd]), [11, 11], 'caret after the query');
    await page.waitForTimeout(500);
    equal(searches(page).includes('/api/search?q=tag:runbook&space='), true, 'the given query was searched');
  }, undefined, stub);

  await check('SW-01 opening empty puts focus in the box', HOST(), async page => {
    await openSwitcher(page);
    equal([await focusedIsBox(page), await box(page).inputValue()], [true, ''], 'focus and value');
  }, undefined, stub);

  await check('SW-02 on open nothing is highlighted, so Enter picks nothing', HOST(), async page => {
    await openSwitcher(page);
    equal(await selectedName(page), null, 'highlighted row');
    await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    equal([await page.evaluate(() => window.__probe.navigations), await outs(page)], [[], ''], 'navigations and outs after Enter');
    await expectOpen(page, true, 'switcher open');
  }, undefined, stub);

  await check('SW-03 arrow keys move the highlight while focus stays in the box, and Enter runs the highlighted row', HOST(), async page => {
    await openSwitcher(page);
    await page.keyboard.press('ArrowDown'); await page.waitForTimeout(100);
    const first = await selectedName(page);
    await page.keyboard.press('ArrowDown'); await page.waitForTimeout(100);
    const second = await selectedName(page);
    equal([first !== null, second !== null, first !== second, await focusedIsBox(page)], [true, true, true, true], 'two different rows highlighted, focus in the box');
    await page.keyboard.press('ArrowUp'); await page.waitForTimeout(100);
    equal(await selectedName(page), first, 'ArrowUp returns to the first row');
    await rowNamed(page, /Team roster/).hover(); await page.waitForTimeout(100);
    await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    equal(await page.evaluate(() => window.__probe.navigations), ['/s/demo/p/r1'], 'navigation of the highlighted recent');
  }, undefined, stub);

  await check('SW-05 Escape clears the text first; Escape with an empty box closes the switcher', HOST(), async page => {
    await openSwitcher(page);
    await page.keyboard.type('abc'); await page.waitForTimeout(300);
    await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    equal(await box(page).inputValue(), '', 'box value after the first Escape');
    await expectOpen(page, true, 'switcher open after the first Escape');
    equal(await focusedIsBox(page), true, 'focus in the box after clearing');
    await page.keyboard.press('Escape'); await page.waitForTimeout(600);
    await expectOpen(page, false, 'switcher open after the second Escape');
    equal(await outs(page), 'Closed', 'the root was told once');
  }, undefined, stub);

  await check('SW-06 the clear button shows only while the box has text, empties it and keeps focus in the box', HOST(), async page => {
    await openSwitcher(page);
    const clear = palette(page).getByRole('button', { name: 'Clear search' });
    equal(await clear.count(), 0, 'clear buttons while empty');
    await page.keyboard.type('abc'); await page.waitForTimeout(300);
    equal(await clear.count(), 1, 'clear buttons with text');
    await clear.click(); await page.waitForTimeout(300);
    equal([await box(page).inputValue(), await clear.count(), await focusedIsBox(page)], ['', 0, true], 'box, clear buttons and focus after clear');
  }, undefined, stub);

  await check('SW-15 the Only chip is a real button right after the box in the Tab order; operator chips are not in it', HOST(), async page => {
    await openSwitcher(page);
    const only = palette(page).getByRole('button', { name: 'Only Demo Wiki' });
    equal([await only.count(), await only.evaluate(el => el.tagName)], [1, 'BUTTON'], 'chip');
    await box(page).focus(); await page.keyboard.press('Tab');
    equal(await page.evaluate(() => document.activeElement?.textContent), 'Only Demo Wiki', 'first Tab stop after the box');
    const stops = [];

    for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); stops.push(await page.evaluate(() => document.activeElement?.textContent ?? '')); }

    equal(stops.filter(text => /^(tag:|kind:|status:|in:|prop:|"phrase"|-word)$/.test(text)), [], 'operator chips reached by Tab');
  }, undefined, stub);

  await check('SW-31 a click on an operator inserts it and keeps focus in the box', HOST(), async page => {
    await openSwitcher(page);
    await palette(page).getByRole('button', { name: 'tag:' }).click(); await page.waitForTimeout(300);
    equal([await box(page).inputValue(), await focusedIsBox(page)], ['tag:', true], 'value and focus after the first operator');
    await palette(page).getByRole('button', { name: 'kind:' }).click(); await page.waitForTimeout(300);
    equal([await box(page).inputValue(), await focusedIsBox(page), await box(page).evaluate(el => el.selectionStart)], ['tag: kind:', true, 10], 'value, focus and caret at the end');
  }, undefined, stub);

  await check('SW-31 the phrase operator sets the caret inside its quotes', HOST(), async page => {
    await openSwitcher(page);
    await palette(page).getByRole('button', { name: '"phrase"' }).click(); await page.waitForTimeout(500);
    equal([await box(page).inputValue(), await box(page).evaluate(el => el.selectionStart)], ['""', 1], 'value and caret');
  }, undefined, stub);

  await check('SW-34 the list is a listbox of options, not a menu', HOST(), async page => {
    await openSwitcher(page);
    equal([await palette(page).getByRole('listbox').count(), await page.getByRole('menu').count(), await page.getByRole('menuitem').count()], [1, 0, 0], 'listboxes, menus, menuitems');
  }, undefined, stub);
}
