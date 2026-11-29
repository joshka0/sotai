// Compares the React kit and the Foldkit kit on web/kit-proof.html. Usage: node compare.mjs <url> <output dir>. Remove with the proof page.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [url, out] = process.argv.slice(2);

mkdirSync(out, { recursive: true });

const PROPS = [
  'height',
  'fontSize',
  'fontWeight',
  'color',
  'backgroundColor',
  'borderTopColor',
  'borderTopWidth',
  'borderTopLeftRadius',
  'paddingLeft',
  'paddingRight',
  'boxShadow',
  'opacity',
];

const read = (locator) =>
  locator.evaluate((el, props) => {
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();

    return { width: Math.round(box.width), ...Object.fromEntries(props.map((p) => [p, style[p]])) };
  }, PROPS);

const browser = await chromium.launch();

const rows = [];

const errors = [];

for (const theme of ['light', 'dark']) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, colorScheme: theme });
  page.on('pageerror', (e) => errors.push(`${theme}: ${e.message}`));
  await page.goto(url, { timeout: 240_000, waitUntil: 'domcontentloaded' });
  await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
  await page.locator('#foldkit [data-part=primary]').waitFor({ timeout: 90_000 });
  await page.locator('#react [data-part=primary]').waitFor({ timeout: 60_000 });

  const compare = async (name, selector, foldkitSelector = selector) => {
    const r = await read(page.locator(`#react ${selector}`).first());
    const f = await read(page.locator(`#foldkit ${foldkitSelector}`).first());

    const diffs = Object.keys(r)
      .filter((k) => r[k] !== f[k])
      .map((k) => `${k}: ${r[k]} | ${f[k]}`);

    rows.push({ theme, name, match: diffs.length === 0, diffs });
  };

  for (const part of ['primary', 'secondary', 'danger', 'disabled', 'small']) await compare(`button ${part}`, `[data-part=${part}]`);
  await compare('select', 'select', '.kit-select__control');
  await compare('tab selected', '.tabs__tab[data-selected=true]');
  await compare('tab idle', '.tabs__tab:not([data-selected=true])');
  await compare('tab list', '.tabs__list');
  await page.screenshot({ path: `${out}/${theme}-rest.png` });

  await page.locator('#react').getByRole('button', { name: 'More' }).click();
  const reactItem = page.getByRole('menuitem', { name: 'Rename' });
  await reactItem.waitFor();
  const reactPanel = await read(page.locator('.popover, [data-slot=popover]').first()).catch(() => null);
  const reactRead = await read(reactItem);
  await page.screenshot({ path: `${out}/${theme}-menu-react.png` });
  await page.keyboard.press('Escape');
  await page.locator('#foldkit').getByRole('button', { name: 'More' }).click();
  const foldItem = page.locator('#foldkit, body').getByRole('menuitem', { name: 'Rename' }).first();
  await foldItem.waitFor();
  const foldRead = await read(foldItem);
  const foldPanel = await read(page.getByRole('menu').first());
  await page.screenshot({ path: `${out}/${theme}-menu-foldkit.png` });

  const mi = Object.keys(reactRead)
    .filter((k) => reactRead[k] !== foldRead[k] && k !== 'width')
    .map((k) => `${k}: ${reactRead[k]} | ${foldRead[k]}`);

  rows.push({ theme, name: 'menu item', match: mi.length === 0, diffs: mi });

  if (reactPanel) {
    const mp = ['backgroundColor', 'borderTopLeftRadius', 'boxShadow']
      .filter((k) => reactPanel[k] !== foldPanel[k])
      .map((k) => `${k}: ${reactPanel[k]} | ${foldPanel[k]}`);

    rows.push({ theme, name: 'menu panel', match: mp.length === 0, diffs: mp });
  }

  await page.keyboard.press('Escape');

  const dialogParts = ['.modal__heading', '.modal__body', '.modal__footer', '.modal__close-trigger'];

  const openModal = async (root) => {
    await page.locator(`${root} [data-part=open]`).click();
    await page.locator('.modal__dialog').first().waitFor();
    await page.waitForTimeout(400);
  };

  const readDialog = async () => {
    const o = { dialog: await read(page.locator('.modal__dialog').first()) };

    for (const p of dialogParts) o[p] = await read(page.locator(p).first());

    return o;
  };

  await openModal('#react');
  const rd = await readDialog();
  await page.screenshot({ path: `${out}/${theme}-modal-react.png` });
  await page.keyboard.press('Escape');
  await page.locator('.modal__dialog').first().waitFor({ state: 'detached' });
  await openModal('#foldkit');
  const fd = await readDialog();
  await page.screenshot({ path: `${out}/${theme}-modal-foldkit.png` });
  await page.keyboard.press('Escape');

  for (const key of Object.keys(rd)) {
    const diffs = Object.keys(rd[key])
      .filter((k) => rd[key][k] !== fd[key][k])
      .map((k) => `${k}: ${rd[key][k]} | ${fd[key][k]}`);

    rows.push({ theme, name: `modal ${key}`, match: diffs.length === 0, diffs });
  }

  await page.close();
}

await browser.close();

writeFileSync(`${out}/compare.json`, JSON.stringify({ rows, errors }, null, 2));

for (const row of rows) console.log(`${row.match ? 'same' : 'DIFF'} ${row.theme} ${row.name}${row.match ? '' : `\n     ${row.diffs.join('\n     ')}`}`);

console.log(`${rows.filter((r) => r.match).length}/${rows.length} same; page errors: ${errors.length}`);

errors.slice(0, 5).forEach((e) => console.log(e));
