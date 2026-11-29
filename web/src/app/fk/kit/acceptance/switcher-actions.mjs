// Switcher action items (SW-26..SW-28, SW-32) in a real browser, with the root replaced by the host's recording.
import { equal } from './runner.mjs';
import { HOST, openSwitcher, outs, palette, rowNamed, stubbed } from './switcher-stub.mjs';

const stub = stubbed();

const EDITOR = `?memberships=${encodeURIComponent('{"demo":"editor"}')}`;

const VIEWER = `?memberships=${encodeURIComponent('{"demo":"viewer"}')}`;

const mode = (page, value) => page.evaluate(v => { window.__probe.createMode = v; }, value);

export async function run(check) {
  await check('SW-26 editors get the create actions, viewers do not; theme, help and tour show for everyone', HOST(EDITOR), async page => {
    await openSwitcher(page);
    equal(await rowNamed(page, /Create a page|Create a data table|Create a form|New base|New task board/).count(), 5, 'create actions for an editor');
    equal([await rowNamed(page, /Toggle theme/).count(), await rowNamed(page, /Tips/).count(), await rowNamed(page, /Take the tour/).count()], [1, 1, 1], 'theme, help and tour');
  }, undefined, stub);
  await check('SW-26 a viewer gets no create action', HOST(VIEWER), async page => {
    await openSwitcher(page);
    equal(await rowNamed(page, /Create a page|Create a data table|Create a form|New base|New task board/).count(), 0, 'create actions for a viewer');
    equal([await rowNamed(page, /Toggle theme/).count(), await rowNamed(page, /Tips/).count(), await rowNamed(page, /Take the tour/).count()], [1, 1, 1], 'theme, help and tour');
  }, undefined, stub);

  await check('SW-27 a create action creates the page at the space root and opens it', HOST(EDITOR), async page => {
    await openSwitcher(page); await rowNamed(page, /Create a page/).click(); await page.waitForTimeout(600);
    equal(await page.evaluate(() => window.__probe.createRequests), [{ space: 'demo', kind: 'doc', locale: 'en' }], 'create requests');
    equal(await page.evaluate(() => window.__probe.navigations), ['/s/demo/p/created'], 'navigations');
    equal([await outs(page), await palette(page).count()], ['Closed', 0], 'the root was told once and the switcher is gone');
  }, undefined, stub);
  // One create per page load: a successful create closes the switcher.
  await check('SW-27 offline a create says so and still opens the page', HOST(EDITOR), async page => {
    await openSwitcher(page); await mode(page, 'local'); await rowNamed(page, /Create a page/).click(); await page.waitForTimeout(600);
    equal((await page.evaluate(() => window.__probe.toasts)).map(toast => toast.tone), ['info'], 'toast tones');
    equal(await page.evaluate(() => window.__probe.navigations), ['/s/demo/p/created'], 'navigations');
  }, undefined, stub);
  await check('SW-27 an unsupported kind offline shows a toast and opens nothing', HOST(EDITOR), async page => {
    await openSwitcher(page); await mode(page, 'offline'); await rowNamed(page, /Create a data table/).click(); await page.waitForTimeout(600);
    equal((await page.evaluate(() => window.__probe.toasts)).map(toast => toast.tone), ['error'], 'toast tones');
    equal(await page.evaluate(() => window.__probe.navigations), [], 'navigations');
  }, undefined, stub);
  await check('SW-27 a failed create shows a toast, opens nothing, and the next create works', HOST(EDITOR), async page => {
    await openSwitcher(page); await mode(page, 'fail'); await rowNamed(page, /Create a form/).click(); await page.waitForTimeout(600);
    equal([(await page.evaluate(() => window.__probe.toasts)).map(toast => toast.tone), await page.evaluate(() => window.__probe.navigations)], [['error'], []], 'toasts and navigations after the failure');
    await mode(page, 'ok'); await rowNamed(page, /Create a page/).click(); await page.waitForTimeout(600);
    equal(await page.evaluate(() => window.__probe.navigations), ['/s/demo/p/created'], 'navigations after the retry');
  }, undefined, stub);

  await check('SW-28 the theme action names the current mode and asks the shell to cycle it', HOST(), async page => {
    await openSwitcher(page);
    equal(await rowNamed(page, /Toggle theme \(now: (System|Light|Dark)\)/).count(), 1, 'theme action naming a mode');
    await rowNamed(page, /Toggle theme/).click(); await page.waitForTimeout(600);
    equal([await outs(page), await palette(page).count()], ['CycleTheme', 0], 'outs and the switcher');
  }, undefined, stub);

  await check('SW-32 Help closes the switcher and asks the root to open its dialog', HOST(), async page => {
    await openSwitcher(page); await rowNamed(page, /Tips/).click(); await page.waitForTimeout(600);
    equal([await outs(page), await palette(page).count()], ['OpenOverlay:help:', 0], 'outs and the switcher');
  }, undefined, stub);
}
