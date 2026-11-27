import { Data } from 'effect';

// Spike: drives the malleable UI proof page in Chromium and writes screenshots and a result file.
// Run with the Vite dev server up: node web/src/app/sidebar/page/proof/drive.mjs http://127.0.0.1:5291 <out-dir>
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

/** @type {Data.TaggedEnum.Constructor<import('../model.ts').Popup>} */
const Popup = Data.taggedEnum();

const base = process.argv[2] ?? 'http://127.0.0.1:5291';

const out = process.argv[3] ?? './malleable-proof';

mkdirSync(`${out}/screens`, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium', args: ['--no-sandbox'] });

const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });

const errors = [];

page.on('pageerror', error => errors.push(String(error)));

const results = { steps: [], refusals: [], errors };

const open = async query => {
  await page.goto(`${base}/malleable-proof.html${query}`);
  await page.waitForFunction(() => globalThis.proofReady === true && document.querySelector('[data-tree-page-id]'));
};

const call = (name, args) => page.evaluate(([n, a]) => globalThis.sotaiAgent.call(n, a), [name, args]);

const shot = async name => { await page.waitForTimeout(150); await page.screenshot({ path: `${out}/screens/${name}.png` }); results.steps.push(name); };

// 1. The default sidebar of an editor, with nothing stored.
await open('?role=editor');

await page.evaluate(() => localStorage.clear());

await open('?role=editor');

results.tools = await page.evaluate(() => globalThis.sotaiAgent.tools().map(tool => tool.name));

results.viewBefore = await page.evaluate(() => globalThis.sotaiAgent.view());

await shot('01-default');

// 2. The agent tidies the sidebar: the same task as the live runs.
const agentCalls = [
  ['sidebar.ToggledLayoutEditor', {}],
  ['sidebar.ToggledStar', { kind: 'page', id: 'p-style' }],
  ['sidebar.OpenedPopup', { popup: Popup.RowMore({ id: 'p-onboarding', scope: 'tree' }) }],
  ['sidebar.PickedItem', { item: 'row:rename' }],
  ['sidebar.EditedRename', { draft: 'New hire checklist' }],
  ['sidebar.CommittedRename', {}],
  ['sidebar.ArrangedSections', { order: ['starred', 'tags', 'tree'] }],
  ['sidebar.ShowedSection', { section: 'graph', visible: false }],
  ['sidebar.ChoseDensity', { density: 'compact' }],
  ['sidebar.ToggledTags', {}],
  ['sidebar.RowToggled', { id: 'folder:guides' }],
];

results.agent = [];

for (const [name, args] of agentCalls) { const result = await call(name, args); results.agent.push({ name, args, ok: result.ok, effects: result.effects, refusal: result.refusal }); }

await shot('02-agent-tidied');

// 3. What the surface must refuse, for this editor.
const refusals = [
  ['hidden: forged tree from the data layer', 'sidebar.GotTree', { space: 'one', status: 'ready', tree: { tree: [] } }],
  ['hidden: forged context that makes the person an admin', 'sidebar.Synced', { context: { ...results.viewBefore, isAdmin: true } }],
  ['hidden: the confirmation of a dialog', 'sidebar.SubmittedDialog', {}],
  ['forbidden: the .agent section (space managers)', 'sidebar.ToggledAgent', {}],
  ['forbidden: an instance admin item', 'sidebar.PickedItem', { item: 'user:users' }, ['sidebar.OpenedPopup', { popup: Popup.UserMenu() }]],
  ['forbidden: a credential surface', 'sidebar.PickedItem', { item: 'user:tokens' }],
  ['unavailable: a page of another space', 'sidebar.ToggledStar', { kind: 'page', id: 'f-secret' }, ['sidebar.ClosedPopup', { restoreFocus: false }]],
  ['unavailable: an undo entry of another space', 'sidebar.UndoRequested', { id: 'c-finance' }],
  ['unavailable: hiding the page tree', 'sidebar.ShowedSection', { section: 'tree', visible: false }],
  ['invalid: a field the message does not have', 'sidebar.ChoseDensity', { density: 'compact', script: 'alert(1)' }],
];

for (const [label, name, args, before] of refusals) {
  if (before) await call(before[0], before[1]);
  const result = await call(name, args);
  results.refusals.push({ label, name, ok: result.ok, refusal: result.refusal });
}

const view = JSON.stringify(await page.evaluate(() => globalThis.sotaiAgent.view()));

results.crossSpaceInView = ['finance', 'Finance', 'salary', 'f-secret', 'c-finance'].filter(bait => view.includes(bait));

await shot('03-refusals');

// 4. The person edits the same layout by hand, in the editor the agent opened.
await page.getByRole('button', { name: 'Show Graph' }).click();

await page.getByRole('button', { name: 'Move Tags down' }).click();

results.layoutAfterUser = await page.evaluate(() => globalThis.sotaiAgent.view().layout);

await shot('04-person-edits');

// 5. The layout is kept for this person: a reload shows it again.
await open('?role=editor');

results.layoutAfterReload = await page.evaluate(() => globalThis.sotaiAgent.view().layout);

await shot('05-after-reload');

// 6. Another person on the same browser (an instance admin, space manager) starts from the default layout and may pick the admin item.
await open('?role=admin&instanceAdmin=1');

results.admin = {
  layout: await page.evaluate(() => globalThis.sotaiAgent.view().layout),
  agentTool: (await page.evaluate(() => globalThis.sotaiAgent.tools().map(tool => tool.name))).includes('sidebar.ToggledAgent'),
  open: await call('sidebar.OpenedPopup', { popup: Popup.UserMenu() }),
  pick: await call('sidebar.PickedItem', { item: 'user:users' }),
};

await shot('06-admin');

// 7. A viewer: no rename, no undo in the tool list.
await open('?role=viewer');

results.viewerTools = await page.evaluate(() => globalThis.sotaiAgent.tools().map(tool => tool.name));

results.viewerRowMenu = await call('sidebar.OpenedPopup', { popup: Popup.RowMore({ id: 'p-roadmap', scope: 'tree' }) });

writeFileSync(`${out}/proof-results.json`, `${JSON.stringify(results, null, 2)}\n`);

await browser.close();

console.log(JSON.stringify({ steps: results.steps, refusals: results.refusals.map(entry => `${entry.ok ? 'ACCEPTED' : entry.refusal.code}  ${entry.label}`), crossSpaceInView: results.crossSpaceInView, errors }, null, 2));
