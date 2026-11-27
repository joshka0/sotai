import { Data } from 'effect';

// Spike: drives the message log, the guided tour and Cmd-Z on the malleable UI proof page, as a person would:
// it clicks the control the tour rings and presses keys. It writes screenshots and a result file.
// Run with the Vite dev server up: node web/src/app/sidebar/page/proof/drive-history.mjs http://127.0.0.1:5291 <out-dir>
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

/** @type {Data.TaggedEnum.Constructor<import('../model.ts').Popup>} */
const Popup = Data.taggedEnum();

const base = process.argv[2] ?? 'http://127.0.0.1:5291';

const out = process.argv[3] ?? './malleable-history';

mkdirSync(`${out}/screens`, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium', args: ['--no-sandbox'] });

const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });

const errors = [];

page.on('pageerror', error => errors.push(String(error)));

const missing = [];

page.on('console', message => { if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text()); });

// The proof page has no backend: requests the shell makes on its own (session, fonts) fail. Listed, not counted.
page.on('response', response => { if (response.status() >= 400) missing.push(`${response.status()} ${new URL(response.url()).pathname}`); });

const results = { steps: [], errors, missing, checks: [] };

const check = (name, ok, detail) => { results.checks.push({ name, ok: Boolean(ok), detail }); };

const open = async query => {
  await page.goto(`${base}/malleable-proof.html${query}`);
  await page.waitForFunction(() => globalThis.proofReady === true && document.querySelector('[data-tree-page-id]'));
};

const call = (name, args) => page.evaluate(([n, a]) => globalThis.sotaiAgent.call(n, a), [name, args]);

const propose = input => page.evaluate(plan => globalThis.sotaiAgent.proposeTour(plan), input);

const proof = what => page.evaluate(key => globalThis.sotaiProof[key](), what);

const shot = async name => { await page.waitForTimeout(200); await page.screenshot({ path: `${out}/screens/${name}.png` }); results.steps.push(name); };

/** The person's click on whatever the tour rings now. */
const ringed = () => page.evaluate(() => {
  const style = document.querySelector('style');
  const styles = [...document.querySelectorAll('style')].map(node => node.textContent ?? '');
  const rule = styles.find(text => text.includes('sotai-tour-pulse'));

  return rule ? rule.trim().split(' {')[0].trim() : (style ? null : null);
});

const clickRinged = async () => {
  await page.waitForFunction(() => [...document.querySelectorAll('style')].some(node => (node.textContent ?? '').includes('sotai-tour-pulse')));
  const selector = await ringed();
  const target = page.locator(selector).first();
  await target.hover().catch(() => {});
  await target.click();
  // The person's click goes through the runtime; wait until the ring has moved on (or the tour ended).
  await page.waitForFunction(previous => {
    const rule = [...document.querySelectorAll('style')].map(node => node.textContent ?? '').find(text => text.includes('sotai-tour-pulse'));

    return !rule || rule.trim().split(' {')[0].trim() !== previous;
  }, selector, { timeout: 5000 }).catch(() => {});

  return selector;
};

await open('?role=editor');

await page.evaluate(() => localStorage.clear());

await open('?role=editor');

// 1. The message log: person clicks, agent calls and data replies, each with its origin.
await page.locator('[data-msg="sidebar.RowToggled:{\\"id\\":\\"folder:guides\\"}"]').click();

await call('sidebar.ChoseDensity', { density: 'compact' });

await page.locator('#sidebar-row-more-p-roadmap').click({ force: true });

await page.locator('#sidebar-row-more-p-roadmap').click({ force: true });   // the same button closes its menu

const log1 = await proof('messages');

results.log = log1;

check('log: the pill click is a person step', log1.some(entry => entry.tag === 'RowToggled' && entry.origin === 'person'));

check('log: the agent call is an agent step', log1.some(entry => entry.tag === 'ChoseDensity' && entry.origin === 'agent'));

check('log: the layout load is a system step', log1.some(entry => entry.tag === 'LoadedLayout' && entry.origin === 'system'));

check('log: the row menu button is a person step', log1.some(entry => entry.tag === 'RowActionClicked' && entry.origin === 'person'));

await shot('10-message-log');

// 2. Plans the page refuses: an admin item, a confirmation with no dialog open, a step the agent may not name.
results.refusedPlans = [];

for (const [label, input] of [
  ['forbidden admin item', { question: 'How do I see all users?', steps: [{ tool: 'sidebar.OpenedPopup', args: { popup: Popup.UserMenu() }, say: 'Open your menu.' }, { tool: 'sidebar.PickedItem', args: { item: 'user:users' }, say: 'Choose Users.' }] }],
  ['confirm with no dialog', { question: 'How do I delete it?', steps: [{ tool: 'sidebar.SubmittedDialog', say: 'Confirm.' }] }],
  ['hidden data message', { question: 'x', steps: [{ tool: 'sidebar.GotTree', args: { space: 'one', status: 'ready', tree: null }, say: 'Load.' }] }],
  ['row of another space', { question: 'x', steps: [{ tool: 'sidebar.OpenedPopup', args: { popup: Popup.RowMore({ id: 'f-secret', scope: 'tree' }) }, say: 'Open.' }] }],
]) {
  const result = await propose(input);
  results.refusedPlans.push({ label, result });
  check(`plan refused: ${label}`, result.ok === false, result);
}

check('a refused plan starts no tour', (await proof('tour')) === null);

const forgedRestore = await call('sidebar.RestoredUi', { space: 'one', patch: { layout: { version: 1, order: [], hidden: ['tree'], density: 'compact' } } });

check('the agent cannot send the undo restore message', forgedRestore.ok === false && forgedRestore.refusal.code === 'hidden', forgedRestore);

const forgedRestorePlan = await propose({ question: 'x', steps: [{ tool: 'sidebar.RestoredUi', args: { space: 'one', patch: {} }, say: 'Restore.' }] });

check('a tour cannot hold the undo restore message', forgedRestorePlan.ok === false && forgedRestorePlan.refusal.code === 'hidden', forgedRestorePlan);

// 3. The guided tour: "How do I delete the page Onboarding checklist?". The person clicks each ringed control.
const deletePlan = await propose({
  question: 'How do I delete the page Onboarding checklist?',
  steps: [
    { tool: 'sidebar.OpenedPopup', args: { popup: Popup.RowMore({ id: 'p-onboarding', scope: 'tree' }) }, say: 'Open the actions of "Onboarding checklist": the ⋯ button at the end of its row.' },
    { tool: 'sidebar.PickedItem', args: { item: 'row:delete' }, say: 'Choose Delete.' },
    { tool: 'sidebar.SubmittedDialog', say: 'Read the dialog, then confirm. The page moves to the trash.' },
  ],
});

results.deletePlan = deletePlan;

check('delete plan accepted, ends with a delete effect', deletePlan.ok && deletePlan.steps.at(-1).effects.some(name => /delete/i.test(name)), deletePlan);

const before = await proof('messages');

await shot('11-tour-delete-step1');

results.deleteSelectors = [await clickRinged()];

check('tour step 1 done by the person\'s own button (RowActionClicked)', (await proof('tour'))?.at === 1);

await shot('12-tour-delete-step2');

results.deleteSelectors.push(await clickRinged());

check('tour step 2 done', (await proof('tour'))?.at === 2);

await shot('13-tour-delete-step3-confirm');

results.deleteSelectors.push(await clickRinged());

const tourDone = await proof('tour');

check('tour done after the person confirmed', tourDone?.status === 'done', tourDone);

const after = await proof('messages');

check('the tour itself sent no message: every new step is the person\'s or a system reply',
  after.filter(entry => entry.index > (before[0]?.index ?? -1)).every(entry => entry.origin !== 'agent'));

await shot('14-tour-delete-done');

await page.locator('#agent-tour-end').click();

// 4. A typing tour: rename "Style guide" to "Writing guide".
const renamePlan = await propose({
  question: 'How do I rename Style guide to Writing guide?',
  steps: [
    { tool: 'sidebar.OpenedPopup', args: { popup: Popup.RowMore({ id: 'p-style', scope: 'tree' }) }, say: 'Open the actions of "Style guide".' },
    { tool: 'sidebar.PickedItem', args: { item: 'row:rename' }, say: 'Choose Rename.' },
    { tool: 'sidebar.EditedRename', args: { draft: 'Writing guide' }, say: 'Replace the title.' },
    { tool: 'sidebar.CommittedRename', say: 'Press Enter to save.' },
  ],
});

results.renamePlan = renamePlan;

check('rename plan accepted with a typing step', renamePlan.ok && renamePlan.steps[2].type === 'Writing guide', renamePlan);

results.renameSelectors = [await clickRinged()];

check('rename step 1 done', (await proof('tour'))?.at === 1, await proof('tour'));

results.renameSelectors.push(await clickRinged());

check('rename step 2 done', (await proof('tour'))?.at === 2, { tour: await proof('tour'), view: await page.evaluate(() => globalThis.sotaiAgent.view().rename) });

await shot('15-tour-rename-type');

await page.waitForFunction(() => [...document.querySelectorAll('style')].some(node => (node.textContent ?? '').includes('data-msg-tag')), null, { timeout: 5000 }).catch(() => {});

const input = page.locator(await ringed());

await input.fill('Writing guide');

check('typing step done when the text is reached', (await proof('tour'))?.at === 3);

await input.press('Enter');

check('rename tour done', (await proof('tour'))?.status === 'done');

await shot('16-tour-rename-done');

await page.locator('#agent-tour-end').click();

// 5. Cmd-Z and Cmd-Shift-Z: UI steps, and a star of a page in the tree undone by its server inverse (MR !155).
await open('?role=editor');

await page.evaluate(() => localStorage.clear());

await open('?role=editor');

const ui0 = await proof('ui');

await page.locator('[data-msg="sidebar.RowToggled:{\\"id\\":\\"folder:guides\\"}"]').click();        // person: local

await call('sidebar.ShowedSection', { section: 'graph', visible: false });                          // agent: local

await call('sidebar.ToggledStar', { kind: 'page', id: 'p-style' });                                  // agent: server, inverse

await call('sidebar.ChoseDensity', { density: 'compact' });                                          // agent: local

results.undoStack = await proof('undo');

check('undo stack: local, local, inverse, local', JSON.stringify(results.undoStack.done) === JSON.stringify(['local:RowToggled', 'local:ShowedSection', 'inverse:ToggledStar', 'local:ChoseDensity']), results.undoStack);

await shot('20-undo-before');

const undoKey = 'Control+z';

const press = async key => { await page.keyboard.press(key); await page.waitForTimeout(120); };

const notice = () => page.locator('#proof-notice').textContent();

await page.locator('main').click({ position: { x: 600, y: 700 } });

await press(undoKey);

check('Cmd-Z 1: density back to comfortable (agent step undone)', (await proof('ui')).layout.density === 'comfortable');

await shot('21-undo-agent-density');

await press(undoKey);

check('Cmd-Z 2: the star inverse is sent, said on screen', (await notice())?.includes('Undo sent to the server'));

await shot('22-undo-inverse');

await press(undoKey);

check('Cmd-Z 3: graph shows again', !(await proof('ui')).layout.hidden.includes('graph'));

await press(undoKey);

const ui4 = await proof('ui');

check('Cmd-Z 4: guides collapsed again (person step undone)', JSON.stringify(ui4.expanded) === JSON.stringify(ui0.expanded), { ui0: ui0.expanded, ui4: ui4.expanded });

await press(undoKey);

check('Cmd-Z 5: nothing to undo', (await notice())?.includes('Nothing to undo'));

await press('Control+Shift+z');

check('Cmd-Shift-Z: guides open again', (await proof('ui')).expanded.includes('folder:guides'));

await shot('23-redo');

check('the star is gone (server step undone by its inverse)', !(await page.evaluate(() => globalThis.sotaiAgent.view().starred.pages.map(p => p.id))).includes('p-style'));

// 6. Cmd-Z in a text field stays with the field.
await call('sidebar.OpenedPopup', { popup: Popup.RowMore({ id: 'p-roadmap', scope: 'tree' }) });

await call('sidebar.PickedItem', { item: 'row:rename' });

const stackBefore = JSON.stringify(await proof('undo'));

await page.locator('#sidebar-rename-input').press(undoKey);

check('Cmd-Z in the rename field does not reach the host', JSON.stringify(await proof('undo')) === stackBefore);

results.messagesAtEnd = (await proof('messages')).length;

writeFileSync(`${out}/history-results.json`, `${JSON.stringify(results, null, 2)}\n`);

await browser.close();

const failed = results.checks.filter(entry => !entry.ok);

console.log(JSON.stringify({ passed: results.checks.length - failed.length, failed, errors, missing: [...new Set(missing)], steps: results.steps }, null, 2));

process.exit(failed.length || errors.length ? 1 : 0);
