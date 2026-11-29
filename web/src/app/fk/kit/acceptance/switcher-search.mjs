// Switcher search items (SW-07..SW-14, SW-24) in a real browser: the debounce, stale answers, kinds, errors, recents.
import { equal } from './runner.mjs';
import { HOST, RECENTS, box, expectOpen, hit, openSwitcher, outs, palette, rowNamed, searches, stubbed } from './switcher-stub.mjs';

const KINDS = ['board', 'pdf', 'office', 'form', 'base', 'folder', 'table'];

const kindHits = () => KINDS.map(kind => hit({ id: `k-${kind}`, title: `Page ${kind}`, kind, snippet: `snippet ${kind}` }));

export async function run(check) {
  await check('SW-07 one request for a typed word after the debounce, also when typing fast', HOST(), async page => {
    await openSwitcher(page);
    await page.keyboard.type('runbook', { delay: 15 });
    await page.waitForTimeout(900);
    equal(searches(page), ['/api/search?q=runbook&space='], 'search requests');
  }, undefined, stubbed());

  await check('SW-07 a stale answer never replaces a newer one', HOST(), async page => {
    await openSwitcher(page);
    await page.keyboard.type('a'); await page.waitForTimeout(330);
    await page.keyboard.type('b'); await page.waitForTimeout(1200);
    equal(searches(page), ['/api/search?q=a&space=', '/api/search?q=ab&space='], 'both requests went out');
    equal(await rowNamed(page, /^Result for ab/).count(), 1, 'the newer answer is shown');
    equal(await rowNamed(page, /^Result for a\b(?!b)/).count(), 0, 'the older answer is not shown');
  }, undefined, stubbed({ delays: { a: 700 }, hits: q => [hit({ id: `h-${q}`, title: `Result for ${q}` })] }));

  await check('SW-04 the first hit is highlighted when results arrive, so Enter right after typing opens the top hit', HOST(), async page => {
    await openSwitcher(page);
    await page.keyboard.type('zebra'); await rowNamed(page, /^Zebra notes/).waitFor({ timeout: 5000 });
    await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    equal(await page.evaluate(() => window.__probe.navigations), ['/s/ops/p/top'], 'navigations after Enter');
  }, undefined, stubbed({ hits: () => [hit({ id: 'top', title: 'Zebra notes', space: 'ops' }), hit({ id: 'second', title: 'Zebra plan' })] }));

  await check('SW-08 emptying the box removes the hits at once, without waiting for the debounce', HOST(), async page => {
    await openSwitcher(page);
    await page.keyboard.type('zebra'); await rowNamed(page, /^Zebra notes/).waitFor({ timeout: 5000 });
    await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.press('Backspace'); await page.waitForTimeout(150);
    equal(await rowNamed(page, /^Zebra notes/).count(), 0, 'hits 150 ms after the box was emptied (the debounce is 200 ms)');
    await page.waitForTimeout(500);
    equal(searches(page).filter(path => path.includes('q=&')).length, 0, 'no search for the empty box');
  }, undefined, stubbed());

  await check('SW-09 a search runs in every space and each hit names its space, falling back to the slug', HOST(), async page => {
    await openSwitcher(page);
    await page.keyboard.type('runbook'); await rowNamed(page, /^Shared FAQ/).waitFor({ timeout: 5000 });
    await page.waitForTimeout(500);
    equal(searches(page).every(path => path.endsWith('&space=')), true, 'every search ran in every space');
    equal(searches(page).includes('/api/search?q=runbook&space='), true, 'the typed word was searched');
    equal(await rowNamed(page, /^Runbook.*Operations Handbook/).count(), 1, 'hit naming its space');
    equal(await rowNamed(page, /^Shared FAQ.*shared-one/).count(), 1, 'hit falling back to the slug');
    equal(await palette(page).innerText().then(text => /undefined|null/.test(text)), false, 'no undefined or null text');
  }, undefined, stubbed({ hits: () => [hit({ id: 'h1', title: 'Runbook', space: 'ops' }), hit({ id: 'h3', title: 'Shared FAQ', space: 'shared-one' })] }));

  await check('SW-10 a hit opens its page in its own space and closes the switcher', HOST(), async page => {
    await openSwitcher(page);
    await page.keyboard.type('runbook'); await rowNamed(page, /^Runbook.*Operations Handbook/).click();
    await page.waitForTimeout(600);
    equal(await page.evaluate(() => window.__probe.navigations), ['/s/ops/p/h1'], 'navigations');
    equal([await outs(page), await palette(page).count()], ['Closed', 0], 'the root was told, the switcher is gone');
  }, undefined, stubbed({ hits: () => [hit({ id: 'h1', title: 'Runbook', space: 'ops' })] }));

  await check('SW-11 every page kind shows its own icon and none is dropped', HOST(), async page => {
    await openSwitcher(page);
    await page.keyboard.type('page'); await rowNamed(page, /^Page table/).waitFor({ timeout: 5000 });

    const icons = await page.evaluate(kinds => kinds.map(kind => {
      const row = [...document.querySelectorAll('.kit-command [role=option]')].find(el => el.textContent.startsWith(`Page ${kind}`));

      return row ? (row.querySelector('svg')?.innerHTML ?? '') : null;
    }), KINDS);

    equal(icons.map(icon => icon === null ? 'missing' : icon === '' ? 'empty' : 'icon'), KINDS.map(() => 'icon'), 'a row with an icon for each kind');
    equal(new Set(icons).size, KINDS.length, 'distinct icons for the kinds');
  }, undefined, stubbed({ hits: kindHits }));

  await check('SW-13 a query that finds nothing shows exactly one empty state; Enter after it opens Save this search', HOST(), async page => {
    await openSwitcher(page);
    await page.keyboard.type('nothing'); await page.locator('[data-testid=empty-state]').waitFor({ timeout: 5000 });
    equal(await page.locator('[data-testid=empty-state]').count(), 1, 'empty states');
    await page.keyboard.press('Enter');
    await page.getByRole('dialog', { name: 'Save this search' }).waitFor({ timeout: 5000 });
  }, undefined, stubbed({ hits: () => [] }));

  await check('SW-14 a failed search shows no stale hits and does not crash', HOST(), async page => {
    await openSwitcher(page);
    await page.keyboard.type('zebra'); await rowNamed(page, /^Zebra notes/).waitFor({ timeout: 5000 });
    await page.route('**/api/search*', route => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"down"}' }));
    await page.keyboard.type('x'); await page.waitForTimeout(1200);
    equal(await rowNamed(page, /^Zebra notes/).count(), 0, 'stale hit after the failed search');
    await expectOpen(page, true, 'switcher still open');
    equal(await box(page).inputValue(), 'zebrax', 'box value');
  }, undefined, stubbed());

  await check('SW-24 recents show only after validation, and a page that fails validation leaves the list and localStorage', HOST(), async page => {
    await openSwitcher(page);
    await rowNamed(page, /Old runbook/).waitFor({ timeout: 5000 });
    equal([await rowNamed(page, /Team roster/).count(), await rowNamed(page, /Deleted page/).count()], [1, 0], 'valid and invalid recents');
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('sotai:recents') ?? '[]').map(page => `${page.space}:${page.id}`));
    equal(kept, ['ops:r9', 'demo:r1'], 'recents left in localStorage');
  }, undefined, stubbed());

  await check('SW-24 before validation answers, no recent shows', HOST(), async page => {
    await openSwitcher(page);
    equal(await rowNamed(page, /Old runbook/).count(), 0, 'recents before the validation answer');
    await rowNamed(page, /Old runbook/).waitFor({ timeout: 5000 });
  }, undefined, stubbed({ validateDelay: 1500 }));

  await check('SW-24 a failed validation shows no recents and removes nothing', HOST(), async page => {
    await openSwitcher(page); await page.waitForTimeout(1200);
    equal(await rowNamed(page, /Old runbook/).count(), 0, 'recents after a failed validation');
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('sotai:recents') ?? '[]').length);
    equal(kept, RECENTS.length, 'recents left in localStorage');
  }, undefined, stubbed({ validateStatus: 500 }));
}
