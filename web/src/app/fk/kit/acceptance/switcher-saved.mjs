// Switcher items about saved searches, the save dialog and delete (SW-18..SW-23) in a real browser: the native dialogs.
import { equal } from './runner.mjs';
import { HOST, box, expectOpen, hit, openSwitcher, palette, rowNamed, stubbed } from './switcher-stub.mjs';

const askDialog = page => page.getByRole('dialog', { name: 'Delete saved search?' });

const deleteButton = page => rowNamed(page, /Ops runbooks/).getByRole('button', { name: 'Delete saved search Ops runbooks' });

const deletes = page => page.stub.calls.filter(call => call.method === 'DELETE').map(call => call.path);

const searchCalls = page => page.stub.calls.filter(call => call.path.startsWith('/api/search'));

async function ask(page) {
  await openSwitcher(page);
  await rowNamed(page, /Ops runbooks/).waitFor({ timeout: 5000 });
  await deleteButton(page).click();
  await askDialog(page).waitFor({ timeout: 5000 }); await page.waitForTimeout(400);
}

export async function run(check) {
  await check('SW-18 saved searches lead the list while the box is empty and disappear when text is typed', HOST(), async page => {
    await openSwitcher(page); await rowNamed(page, /Ops runbooks/).waitFor({ timeout: 5000 });
    const headings = await palette(page).locator('[role=group]').evaluateAll(list => list.map(el => el.getAttribute('aria-label')));
    equal(headings[0], 'Saved searches', 'first group');
    await page.keyboard.type('zebra'); await page.waitForTimeout(800);
    equal(await rowNamed(page, /Ops runbooks/).count(), 0, 'saved rows while text is typed');
  }, undefined, stubbed());

  await check('SW-19 picking a saved search fills the box and runs it in its pinned space', HOST(), async page => {
    await openSwitcher(page); await rowNamed(page, /Ops runbooks/).click(); await page.waitForTimeout(800);
    equal(await box(page).inputValue(), 'tag:runbook', 'box value');
    equal(page.stub.calls.some(call => call.path === '/api/search?q=tag:runbook&space=ops'), true, 'a search pinned to ops');
    equal([await palette(page).getByRole('button', { name: 'Search in all spaces' }).count(), await page.evaluate(() => document.activeElement?.getAttribute('role'))], [1, 'combobox'], 'scope chip and focus in the box');
  }, undefined, stubbed());

  await check('SW-20 Delete asks first and does not run the search; Cancel leaves the switcher open', HOST(), async page => {
    await ask(page);
    equal([searchCalls(page).length, deletes(page)], [0, []], 'searches and deletes after Delete was pressed');
    await askDialog(page).getByRole('button', { name: 'Cancel' }).click(); await page.waitForTimeout(500);
    equal(await askDialog(page).count(), 0, 'ask dialog after Cancel');
    await expectOpen(page, true, 'switcher open after Cancel');
    equal(deletes(page), [], 'deletes after Cancel');
  }, undefined, stubbed());

  await check('SW-20 Escape in the delete dialog leaves the switcher open', HOST(), async page => {
    await ask(page);
    await page.keyboard.press('Escape'); await page.waitForTimeout(600);
    equal(await askDialog(page).count(), 0, 'ask dialog after Escape');
    await expectOpen(page, true, 'switcher open after Escape');
    equal(deletes(page), [], 'deletes after Escape');
  }, undefined, stubbed());

  await check('SW-20 Confirm deletes and refreshes the list', HOST(), async page => {
    await ask(page);
    await askDialog(page).getByRole('button', { name: 'Delete', exact: true }).click(); await page.waitForTimeout(800);
    equal(deletes(page), ['/api/me/saved-searches/s1'], 'DELETE requests');
    equal(await rowNamed(page, /Ops runbooks/).count(), 0, 'saved row after Confirm');
    equal(page.stub.calls.filter(call => call.method === 'GET' && call.path === '/api/me/saved-searches').length >= 2, true, 'the list was loaded again');
    await expectOpen(page, true, 'switcher open after Confirm');
  }, undefined, stubbed());

  await check('SW-20 a failed delete shows a toast and keeps the saved search', HOST(), async page => {
    await ask(page);
    await askDialog(page).getByRole('button', { name: 'Delete', exact: true }).click(); await page.waitForTimeout(800);
    const toasts = await page.evaluate(() => window.__probe.toasts);
    equal(toasts.map(toast => toast.tone), ['error'], 'toast tones');
    equal(await rowNamed(page, /Ops runbooks/).count(), 1, 'saved row after a failed delete');
  }, undefined, stubbed({ deleteStatus: 500 }));

  await check('SW-21 the delete button is reachable with the keyboard and its name includes the saved search name', HOST(), async page => {
    await openSwitcher(page); await rowNamed(page, /Ops runbooks/).waitFor({ timeout: 5000 });
    await box(page).focus();
    let reached = false;

    for (let i = 0; i < 12 && !reached; i++) {
      await page.keyboard.press('Tab');
      reached = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Delete saved search Ops runbooks');
    }

    equal(reached, true, 'Tab reached the delete button');
  }, undefined, stubbed());

  await check('SW-22 Save this search shows only after a finished search; SW-23 the dialog name starts as the query and saves with the scope', HOST(), async page => {
    await openSwitcher(page);
    await page.keyboard.type('zebra');
    equal(await rowNamed(page, /Save this search/).count(), 0, 'save row while the search runs');
    await rowNamed(page, /Save this search/).waitFor({ timeout: 5000 });
    await rowNamed(page, /Save this search/).click();
    const dialog = page.getByRole('dialog', { name: 'Save this search' }); await dialog.waitFor({ timeout: 5000 }); await page.waitForTimeout(400);
    equal(await dialog.getByRole('textbox').inputValue(), 'zebra', 'name field');
    await dialog.getByRole('textbox').fill(''); await page.waitForTimeout(250);
    equal(await dialog.getByRole('button', { name: 'Save', exact: true }).isDisabled(), true, 'Save with an empty name');
    await dialog.getByRole('textbox').fill('My zebras'); await page.waitForTimeout(250);
    await dialog.getByRole('button', { name: 'Save', exact: true }).click(); await page.waitForTimeout(800);
    equal(page.stub.calls.filter(call => call.method === 'POST' && call.path === '/api/me/saved-searches').map(call => call.body), [{ name: 'My zebras', query: 'zebra', space: null }], 'saved search body');
    equal((await page.evaluate(() => window.__probe.toasts)).map(toast => toast.text), ['Search saved'], 'toast');
  }, undefined, stubbed({ hits: () => [hit()] }));
}
