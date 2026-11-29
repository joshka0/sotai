// Compares hover and keyboard focus, and walks keyboard behaviour, on web/kit-proof.html. Usage: node states.mjs <url>. Remove with the proof page.
import { chromium } from '@playwright/test';

const url = process.argv[2];

const b = await chromium.launch();

const p = await b.newPage({ viewport: { width: 1280, height: 800 } });

await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });

await p.locator('#foldkit [data-part=primary]').waitFor({ timeout: 90000 });

const PROPS = ['color', 'backgroundColor', 'outlineStyle', 'outlineWidth', 'outlineColor', 'boxShadow'];

const read = (l) => l.evaluate((e, P) => Object.fromEntries(P.map((k) => [k, getComputedStyle(e)[k]])), PROPS);

const same = (name, r, f) => {
  const d = PROPS.filter((k) => r[k] !== f[k]).map((k) => `${k}: ${r[k]} | ${f[k]}`);
  console.log(`${d.length ? 'DIFF' : 'same'} ${name}${d.length ? '\n     ' + d.join('\n     ') : ''}`);
};

const targets = {
  'button primary': '[data-part=primary]',
  'button secondary': '[data-part=secondary]',
  'button danger': '[data-part=danger]',
  'tab idle': '.tabs__tab:not([data-selected=true])',
  'tab selected': '.tabs__tab[data-selected=true]',
};

for (const [name, s] of Object.entries(targets)) {
  const states = {};

  for (const root of ['#react', '#foldkit']) {
    const l = p.locator(`${root} ${s}`).first();
    await p.mouse.move(0, 0);
    await l.hover();
    await p.waitForTimeout(350);
    states[root] = await read(l);
  }

  same(`hover ${name}`, states['#react'], states['#foldkit']);
  await p.mouse.move(0, 0);
}

const select = { r: p.locator('#react select'), f: p.locator('#foldkit select') };

await select.r.hover();

await p.waitForTimeout(250);

const sr = await read(select.r);

await select.f.hover();

await p.waitForTimeout(250);

same('hover select', sr, await read(select.f));

await p.mouse.move(0, 0);

// Keyboard focus: tab from the element before each target.
const focusVia = async (root, s) => {
  const l = p.locator(`${root} ${s}`).first();
  await l.evaluate((e) => {
    e.setAttribute('tabindex', e.getAttribute('tabindex') ?? '0');
    const stop = document.createElement('button');
    stop.id = 'stop';
    e.parentElement.insertBefore(stop, e);
    stop.focus();
  });
  await p.keyboard.press('Tab');
  await p.waitForTimeout(300);
  const v = await read(l);
  const focused = await l.evaluate((e) => e === document.activeElement);
  await p.locator('#stop').evaluate((e) => e.remove());

  return { v, focused };
};

for (const [name, s] of Object.entries({ 'button primary': '[data-part=primary]', 'tab selected': '.tabs__tab[data-selected=true]', select: 'select' })) {
  const r = await focusVia('#react', s);
  const f = await focusVia('#foldkit', s);
  console.log(`focused react=${r.focused} foldkit=${f.focused}`);
  same(`focus ${name}`, r.v, f.v);
}

// Keyboard behaviour, Foldkit side next to React side.
const tabsWalk = async (root) => {
  const l = p.locator(`${root} .tabs__tab[data-selected=true]`);
  await l.focus();
  await p.keyboard.press('ArrowRight');
  await p.waitForTimeout(200);
  const sel = await p.locator(`${root} .tabs__tab[data-selected=true]`).innerText();
  const foc = await p.evaluate(() => document.activeElement?.textContent);
  await p.keyboard.press('ArrowLeft');
  await p.waitForTimeout(200);

  return `arrow right selected=${sel} focus=${foc}`;
};

console.log('tabs react  ', await tabsWalk('#react'));

console.log('tabs foldkit', await tabsWalk('#foldkit'));

const menuWalk = async (root) => {
  const t = p.locator(root).getByRole('button', { name: 'More' });
  await t.focus();
  await p.keyboard.press('Enter');
  await p.waitForTimeout(350);
  const open = await p.getByRole('menuitem').count();
  const a = await p.evaluate(() => document.activeElement?.getAttribute('role') + ':' + (document.activeElement?.textContent ?? '').slice(0, 12));
  await p.keyboard.press('ArrowDown');
  await p.waitForTimeout(150);

  const d = await p.evaluate(
    () => document.activeElement?.textContent?.slice(0, 12) + ' active=' + (document.activeElement?.getAttribute('aria-activedescendant') ?? ''),
  );

  await p.keyboard.press('Escape');
  await p.waitForTimeout(350);
  const back = await t.evaluate((e) => e === document.activeElement);

  return `items=${open} first=${a} afterDown=${d} escapeReturnsFocus=${back}`;
};

console.log('menu react  ', await menuWalk('#react'));

console.log('menu foldkit', await menuWalk('#foldkit'));

const modalWalk = async (root) => {
  const o = p.locator(`${root} [data-part=open]`);
  await o.focus();
  await p.keyboard.press('Enter');
  await p.locator('.modal__dialog').first().waitFor();
  await p.waitForTimeout(450);
  const roleName = await p.getByRole('dialog').count();
  const inside = async () => p.evaluate(() => !!document.activeElement?.closest('.modal__dialog'));
  const first = await inside();
  const seen = [];

  for (let i = 0; i < 6; i++) {
    await p.keyboard.press('Tab');
    await p.waitForTimeout(60);
    seen.push(await inside());
  }

  await p.keyboard.press('Escape');
  await p.waitForTimeout(450);
  const closed = (await p.locator('.modal__dialog').count()) === 0;
  const back = await o.evaluate((e) => e === document.activeElement);

  return `dialogs=${roleName} focusInside=${first} trapped=${seen.every(Boolean)} escapeCloses=${closed} focusReturns=${back}`;
};

console.log('modal react  ', await modalWalk('#react'));

console.log('modal foldkit', await modalWalk('#foldkit'));

const backdrop = async (root) => {
  await p.locator(`${root} [data-part=open]`).click();
  await p.locator('.modal__dialog').first().waitFor();
  await p.waitForTimeout(400);
  await p.mouse.click(8, 8);
  await p.waitForTimeout(450);
  const closed = (await p.locator('.modal__dialog').count()) === 0;

  if (!closed) await p.keyboard.press('Escape');
  await p.waitForTimeout(300);

  return closed;
};

console.log('backdrop closes react', await backdrop('#react'), 'foldkit', await backdrop('#foldkit'));

await b.close();
