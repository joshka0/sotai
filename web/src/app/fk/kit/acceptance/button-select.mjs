// Button and select items of docs/foldkit/kit-failures.md that need a real browser (KB-*, KS-*).
import { HARNESS, equal, part, readout, settle, waitReady } from './runner.mjs';

export async function run(check) {
// ---------- Button ----------
await check('KB-01 a disabled button is not reachable with Tab', HARNESS, async page => {
  await waitReady(page);
  equal(await part(page, 'disabled').isDisabled(), true, 'disabled attribute');
  await part(page, 'ghost').focus();
  await page.keyboard.press('Tab');
  equal(await page.evaluate(() => document.activeElement?.getAttribute('data-part')), 'gated', 'the next stop after Skip skips the disabled button');
});
await check('KB-02 clicking a disabled button sends no message', HARNESS, async page => {
  await waitReady(page);
  await part(page, 'disabled').click({ force: true });
  await settle(page);
  equal(await readout(page, 'disabledClicks'), '0', 'messages sent by the disabled button');
});
await check('KB-03 a click sends its message once; the update decides a stale click', HARNESS, async page => {
  await waitReady(page);
  await part(page, 'gated').click();
  await settle(page);
  equal(await readout(page, 'clicks'), '1', 'clicks after one click');
  // Same task: the model becomes disabled, and a click arrives before the next render.
  await page.evaluate(() => { document.querySelector('#disable').click(); document.querySelector('[data-part=gated]').click(); });
  await settle(page);
  equal([await readout(page, 'clicks'), await readout(page, 'staleClicks')], ['1', '1'], 'clicks and staleClicks after a click in the frame before the render');
});
await check('KB-06 the button never submits a form', HARNESS, async page => {
  await waitReady(page);
  const before = page.url();
  await part(page, 'in-form').click();
  await settle(page);
  equal(await readout(page, 'submits'), '0', 'form submits');
  equal(page.url(), before, 'page url');
});

// ---------- Select ----------
await check('KS-01 the select has the role combobox and its label text as name', HARNESS, async page => {
  await waitReady(page);
  equal(await page.getByRole('combobox', { name: 'Space', exact: true }).count(), 1, 'comboboxes named Space');
  equal(await page.getByRole('combobox', { name: 'Locked space', exact: true }).count(), 1, 'comboboxes named Locked space');
});
await check('KS-02 the shown value follows the model without user input', HARNESS, async page => {
  await waitReady(page);
  const select = page.getByRole('combobox', { name: 'Space', exact: true });
  equal(await select.inputValue(), 'eng', 'initial value');
  await page.locator('#set-wiki').click(); await settle(page);
  equal(await select.inputValue(), 'wiki', 'value after the model changed');
  await page.locator('#set-eng').click(); await settle(page);
  equal(await select.inputValue(), 'eng', 'value after the model changed back');
  equal(await readout(page, 'spaceChanges'), '0', 'onChange messages sent by model changes');
});
await check('KS-03 a change sends onChange once, with the option value', HARNESS, async page => {
  await waitReady(page);
  await page.getByRole('combobox', { name: 'Space', exact: true }).selectOption('wiki'); await settle(page);
  equal([await readout(page, 'space'), await readout(page, 'spaceChanges')], ['wiki', '1'], 'space and spaceChanges');
});
await check('KS-04 a disabled select takes no change', HARNESS, async page => {
  await waitReady(page);
  const locked = page.getByRole('combobox', { name: 'Locked space', exact: true });
  equal(await locked.isDisabled(), true, 'disabled attribute');
  let rejected = false;
  await locked.selectOption('wiki', { timeout: 800 }).catch(() => { rejected = true; });
  equal(rejected, true, 'the browser refused the change');
  equal(await readout(page, 'disabledSpaceChanges'), '0', 'messages sent by the disabled select');
});
await check('KS-05 the chevron does not block a click on the control', HARNESS, async page => {
  await waitReady(page);

  const hit = await page.evaluate(() => {
    const select = document.querySelector('select.kit-select__control');
    const chevron = document.querySelector('.kit-select__indicator');
    const box = chevron.getBoundingClientRect();
    const at = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);

    return { hidden: chevron.getAttribute('aria-hidden'), pointerEvents: getComputedStyle(chevron).pointerEvents, hitIsSelect: at === select, x: box.x + box.width / 2, y: box.y + box.height / 2 };
  });

  equal([hit.hidden, hit.hitIsSelect], ['true', true], `chevron aria-hidden and hit test (pointer-events ${hit.pointerEvents})`);
  await page.mouse.click(hit.x, hit.y);
  equal(await page.evaluate(() => document.activeElement?.tagName), 'SELECT', 'a click on the chevron focuses the select');
});
await check('KS-06 an option label without a value can be selected', HARNESS, async page => {
  await waitReady(page);
  await page.getByRole('combobox', { name: 'Space', exact: true }).selectOption({ value: '' }); await settle(page);
  equal([await readout(page, 'space'), await readout(page, 'spaceChanges')], ['', '1'], 'space and spaceChanges');
  equal(await page.getByRole('combobox', { name: 'Space', exact: true }).inputValue(), '', 'shown value');
});
}
