import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { API } from './api.ts';
import { presence } from './presence.ts';
import { type Fixture, type Mode } from './fixtures.ts';
import { ChromeObserver } from './chrome-observer.ts';
import { note, save, sha, Prerequisite } from './evidence.ts';

export class BrowserGate {
  browser: Browser | undefined;
  contexts: BrowserContext[] = [];
  initial = new Map<string, { text: string; title: string; issues: string[] } | Prerequisite>();
  initialLogos = new Map<string, boolean | Prerequisite>();
  readonly observer: ChromeObserver;
  constructor(
    readonly api: API,
    readonly folder: string,
  ) {
    this.observer = new ChromeObserver(folder);
  }
  async open() {
    this.browser = await chromium.launch({ headless: true });
  }
  async context(mode: Mode, authenticated = true) {
    assert.ok(this.browser);
    const context = await this.browser.newContext({ colorScheme: mode, locale: 'en-US', viewport: { width: 1440, height: 1000 } });
    this.contexts.push(context);
    await context.addInitScript('window.__name = (value) => value');
    await context.addInitScript((mode) => {
      if (localStorage.getItem('sotai:theme') === null) localStorage.setItem('sotai:theme', JSON.stringify(mode));
      localStorage.setItem('i18nextLng', 'en');
    }, mode);

    if (authenticated)
      await context.addCookies(
        this.api.cookie.split('; ').map((cookie) => {
          const i = cookie.indexOf('=');

          return { name: cookie.slice(0, i), value: cookie.slice(i + 1), url: this.api.stack.base };
        }),
      );
    context.setDefaultTimeout(5000);
    context.setDefaultNavigationTimeout(20_000);

    return context;
  }
  async page(mode: Mode, authenticated = true) {
    const context = await this.context(mode, authenticated);

    return context.newPage();
  }
  async goto(page: Page, route: string, ready: string) {
    const response = await page.goto(new URL(route, this.api.stack.base).href);
    assert.equal(response?.status(), 200, `${ready} document response`);
    await page.locator(ready).first().waitFor({ state: 'visible' });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
  }
  async beforeAccount(f: Fixture) {
    for (const mode of ['light', 'dark'] as const) {
      const page = await this.page(mode, false);
      await this.goto(page, '/', 'input[type="email"]');

      for (const name of ['sign-in', 'first-account']) {
        if (name === 'first-account') await page.getByRole('button', { name: 'Create the first account', exact: true }).click();
        await page.locator('input').first().focus();
        const issues = await this.observer.sample(page, f, mode, name);
        this.initial.set(`${f.key}-${mode}-${name}`, { text: await page.locator('body').innerText(), title: await page.title(), issues });
      }

      await page.context().close();
    }
  }
  async beforeSpace(f: Fixture) {
    const before = await this.api.json('/api/spaces');
    assert.deepEqual(before.spaces, [], 'first-run sample requires an instance with no spaces');

    for (const mode of ['light', 'dark'] as const) {
      const page = await this.page(mode);
      const key = `${f.key}-${mode}-start-screen`;

      try {
        await this.goto(page, '/', 'h1');

        if (!(await page.getByTestId('start-screen').isVisible())) {
          await this.observer.screenshot(page, `${key}-missing`);

          const missing = {
            route: new URL(page.url()).pathname,
            text: await page.locator('body').innerText(),
            spaces: before.spaces,
            reason: 'First-run start screen is missing at / for the bootstrap admin',
          };

          save(this.folder, `${key}-missing.json`, missing);
          const prerequisite = new Prerequisite(`${missing.reason}; ${key}-missing.json`);
          this.initial.set(key, prerequisite);
          this.initialLogos.set(key, prerequisite);
          continue;
        }

        assert.equal(new URL(page.url()).pathname, '/', 'first-run screen route');
        const issues = await this.observer.sample(page, f, mode, 'start-screen');
        this.initialLogos.set(key, await this.logo(page, f, mode));
        this.initial.set(key, { text: await page.locator('body').innerText(), title: await page.title(), issues });
      } finally {
        await page.context().close();
      }
    }

    const after = await this.api.json('/api/spaces');
    assert.deepEqual(after.spaces, [], 'sampling the start screen must not create a space');
    save(this.folder, `${f.key}-first-run-spaces.json`, { before: before.spaces, after: after.spaces });
  }
  route(kind: 'text' | 'table' | 'board') {
    return `/s/${this.api.space}/p/${kind === 'text' ? this.api.page : this.api[kind]}`;
  }
  async screen(page: Page, name: string) {
    if (name === 'admin') return this.goto(page, '/admin/access', 'h1');

    if (name === 'public') return this.goto(page, `/public/${this.api.space}/p/${this.api.page}`, '.sotai-markdown');

    if (name === 'share') return this.goto(page, `/share/${this.api.share}`, '.sotai-markdown');

    if (name === 'table') return this.goto(page, this.route('table'), '.fk-grid__cell');

    if (name === 'board') {
      await this.goto(page, this.route('board'), '.excalidraw');
      await page.getByRole('radiogroup', { name: 'Board mode', exact: true }).getByRole('radio', { name: 'Edit', exact: true }).click();
      await page.getByRole('toolbar', { name: 'Sticky notes', exact: true }).waitFor();

      return;
    }

    await this.goto(page, this.route('text'), '.sotai-markdown');

    if (name === 'menu' || name === 'settings') {
      await page.getByRole('button', { name: 'User menu', exact: true }).click();

      if (name === 'settings') {
        await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
        await page.getByRole('dialog').waitFor();
      }
    }

    if (name === 'editor') {
      await page.getByRole('radiogroup', { name: 'Editor mode', exact: true }).getByRole('radio', { name: 'Live edit', exact: true }).click();
      await page.locator('.cm-editor').first().waitFor();
      await page.locator('.cm-content').first().focus();
    }

    if (name === 'toast') {
      await page.getByRole('button', { name: 'User menu', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
      const input = page.getByRole('textbox', { name: 'Name', exact: true });
      await input.fill('');
      await input.press('Enter');
      await page
        .getByRole('region', { name: /notification/ })
        .getByText("Name can't be empty")
        .waitFor();
    }
  }
  async chrome(f: Fixture, mode: Mode, name: string) {
    if (['sign-in', 'first-account', 'start-screen'].includes(name)) {
      const value = this.initial.get(`${f.key}-${mode}-${name}`);
      assert.ok(value);

      if (value instanceof Prerequisite) throw value;
      note(`before space creation: ${name} screenshot and computed colours`);
      assert.deepEqual(value.issues, []);

      return;
    }

    const page = await this.page(mode, !['public', 'share'].includes(name));

    try {
      await this.screen(page, name);
      const issues = await this.observer.sample(page, f, mode, name);
      assert.deepEqual(issues, [], `${name}: colours outside active palette`);
    } finally {
      await page.context().close();
    }
  }
  async brand(f: Fixture, mode: Mode, name: string) {
    let text: string;

    if (['sign-in', 'first-account', 'start-screen'].includes(name)) {
      const initial = this.initial.get(`${f.key}-${mode}-${name}`);
      assert.ok(initial);

      if (initial instanceof Prerequisite) throw initial;
      text = initial.text;
    } else {
      const page = await this.page(mode, !['public', 'share'].includes(name));

      try {
        await this.screen(page, name === 'browser-title' || name === 'header' || name === 'og' ? 'text' : name);

        if (name === 'browser-title') text = await page.title();
        else if (name === 'og') {
          text = await page.locator('meta[property^="og:"]').evaluateAll((els) => els.map((el) => el.getAttribute('content')).join('\n'));
          assert.ok(text, 'Open Graph tags missing');
        } else if (name === 'public') {
          await page.waitForFunction(() => document.title === 'Theme content sentinel · Theme specimens');
          const title = await page.title();
          const siteName = await page.locator('meta[property="og:site_name"]').getAttribute('content');
          const imageAlt = await page.locator('meta[property="og:image:alt"]').getAttribute('content');

          const og = await page
            .locator('meta[property="og:site_name"],meta[property="og:title"],meta[property="og:image:alt"]')
            .evaluateAll((els) => els.map((el) => el.getAttribute('content')).join('\n'));

          save(this.folder, `${f.key}-${mode}-public-identity.json`, { title, siteName, imageAlt, og });
          assert.equal(title, 'Theme content sentinel · Theme specimens', 'instance theme changed the public browser title');
          assert.equal(siteName, 'Theme specimens', 'instance theme changed the public Open Graph site name');
          assert.equal(imageAlt, 'Theme specimens', 'public fallback image alt must use the owner site name');
          assert.ok(!/\b(?:Sotai|Sotai)\b/.test([title, og].join('\n')), 'public title or brand Open Graph fields leak the default product name');
          const footers = await page.locator('footer').allTextContents();

          for (const footer of footers) assert.ok(footer.includes(f.theme.name), 'public footer missing theme name');
          text = [title, og, ...footers].join('\n');
        } else if (name === 'header') text = await page.locator('header').innerText();
        else text = await page.locator('body').innerText();
        await this.observer.screenshot(page, `${f.key}-${mode}-brand-${name}`);
      } finally {
        await page.context().close();
      }
    }

    note(`${name}: ${text.slice(0, 1200)}`);

    if (name !== 'public') {
      assert.ok(text.includes(f.theme.name), `${name}: missing ${f.theme.name}`);
      assert.ok(!/\bFolio\b/i.test(text), `${name}: legacy Folio name`);

      if (f.key === 'brand') assert.ok(!/\bSotai\b/i.test(text), `${name}: default Sotai name`);
    }
  }
  async logo(page: Page, f: Fixture, mode: Mode) {
    const expected = fs.readFileSync(path.join(path.dirname(f.file), mode === 'dark' ? f.theme.darkLogo : f.theme.logo));

    const images = await page
      .locator('img:visible,svg:visible')
      .evaluateAll((els) => els.map((el) => (el instanceof HTMLImageElement ? { src: el.currentSrc, svg: '' } : { src: '', svg: el.outerHTML })));

    let found = false;

    for (const image of images) {
      if (image.src) {
        const response = await page.request.get(image.src);

        if (response.ok() && (await response.body()).equals(expected)) found = true;
      } else if (image.svg === expected.toString()) found = true;
    }

    return found;
  }
  async startLogo(f: Fixture, mode: Mode) {
    const found = this.initialLogos.get(`${f.key}-${mode}-start-screen`);

    if (found instanceof Prerequisite) throw found;
    save(this.folder, `${f.key}-${mode}-start-screen-logo.json`, { logoMatches: found });
    assert.equal(found, true, `${mode} first-run logo bytes missing`);
  }
  async assets(f: Fixture, mode: Mode) {
    const page = await this.page(mode);

    try {
      await this.screen(page, 'text');
      const found = await this.logo(page, f, mode);
      const expected = fs.readFileSync(path.join(path.dirname(f.file), mode === 'dark' ? f.theme.darkLogo : f.theme.logo));
      const icon = await page.locator('link[rel~="icon"]').getAttribute('href');
      assert.ok(icon, 'favicon link');
      const iconResponse = await page.request.get(new URL(icon, page.url()).href);
      assert.equal(iconResponse.status(), 200);
      const favicon = (await iconResponse.body()).equals(fs.readFileSync(path.join(path.dirname(f.file), f.theme.favicon)));
      save(this.folder, `${f.key}-${mode}-brand-assets.json`, { logoMatches: found, faviconMatches: favicon, expectedLogoSha: sha(expected) });
      assert.ok(found, `${mode} logo bytes missing`);
      assert.ok(favicon, 'favicon differs from theme asset');
    } finally {
      await page.context().close();
    }
  }
  async font(f: Fixture, mode: Mode, defaultFont: string) {
    const page = await this.page(mode);

    try {
      await this.screen(page, 'text');

      const value = await page.evaluate(() => ({
        body: getComputedStyle(document.body).fontFamily,
        text: getComputedStyle(document.querySelector('.sotai-markdown p')!).fontFamily,
        loaded: [...document.fonts].filter((font) => font.status === 'loaded').map((font) => font.family),
      }));

      save(this.folder, `${f.key}-${mode}-font.json`, value);

      if (f.theme.font) {
        const firstFamily = (stack: string) => stack.split(',')[0].trim().replace(/['"]/g, '');
        assert.equal(firstFamily(value.body), f.theme.font.family, 'body ignores theme font');
        assert.equal(firstFamily(value.text), f.theme.font.family, 'body text ignores theme font');
        assert.ok(
          value.loaded.some((font) => font.replace(/['"]/g, '') === f.theme.font!.family),
          'theme font declared but not loaded',
        );
      } else assert.equal(value.body, defaultFont, 'no-font theme changed default stack');
    } finally {
      await page.context().close();
    }
  }
  async modes(f: Fixture, system: Mode, choice: 'light' | 'dark' | 'system') {
    const page = await this.page(system);

    try {
      await this.screen(page, 'settings');
      await page.getByRole('button', { name: choice[0].toUpperCase() + choice.slice(1), exact: true }).click();
      const expected = choice === 'system' ? system : choice;
      await page.waitForFunction(
        (choice) => (choice === 'system' ? !document.documentElement.hasAttribute('data-theme') : document.documentElement.dataset.theme === choice),
        choice,
      );
      await page.reload();
      await page.locator('header').waitFor();
      const issues = await this.observer.sample(page, f, expected, `choice-${system}-${choice}`);
      assert.deepEqual(issues, [], `system=${system} explicit=${choice} uses wrong colours`);

      if (choice === 'system') {
        const changed = system === 'dark' ? 'light' : 'dark';
        await page.emulateMedia({ colorScheme: changed });
        const changedIssues = await this.observer.sample(page, f, changed, `system-live-${system}-to-${changed}`);
        assert.deepEqual(changedIssues, [], 'system choice did not follow live preference change');
      }
    } finally {
      await page.context().close();
    }
  }
  async grid(f: Fixture) {
    const page = await this.page('light');

    try {
      await this.screen(page, 'table');

      const light = await page
        .locator('.fk-grid__cell')
        .first()
        .evaluate((el) => getComputedStyle(el).backgroundColor);

      await page.getByRole('button', { name: 'User menu', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
      await page.getByRole('button', { name: 'Dark', exact: true }).click();
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
      await this.observer.settleAnimations(page);

      const dark = await page
        .locator('.fk-grid__cell')
        .first()
        .evaluate((el) => ({
          grid: getComputedStyle(el).backgroundColor,
          html: document.documentElement.dataset.theme,
          legacyClass: document.documentElement.classList.contains('dark'),
          header: getComputedStyle(document.querySelector('.fk-grid__head')!).backgroundColor,
        }));

      save(this.folder, `${f.key}-explicit-dark-grid.json`, { light, dark });
      await this.observer.screenshot(page, `${f.key}-explicit-dark-grid`);
      assert.equal(dark.legacyClass, false, 'settings must select dark mode through data-theme without a legacy class');
      assert.notEqual(dark.grid, light, 'html[data-theme=dark] leaves the table grid light (.dark mismatch)');
      const issues = await this.observer.sample(page, f, 'dark', 'explicit-dark-grid-palette', '[role="grid"]');
      assert.deepEqual(issues, []);
    } finally {
      await page.context().close();
    }
  }
  async contentColours(mode: Mode) {
    const page = await this.page(mode);

    try {
      await this.screen(page, 'text');

      const values = await page
        .locator('.sotai-status,.md-alert,[class*="sotai-bg-"]')
        .evaluateAll((els) =>
          els.map((el) => ({
            class: el.className,
            text: el.textContent,
            colour: getComputedStyle(el).color,
            background: getComputedStyle(el).backgroundColor,
            border: getComputedStyle(el).borderLeftColor,
          })),
        );

      assert.ok(
        values.some((row) => String(row.class).includes('sotai-status')),
        'status fixture not rendered',
      );
      assert.ok(
        values.some((row) => String(row.class).includes('md-alert')),
        'callout fixture not rendered',
      );
      assert.ok(
        values.some((row) => String(row.class).includes('sotai-bg-')),
        'cell background fixture not rendered',
      );
      await this.screen(page, 'table');
      const chip = page.locator('.fk-grid__cell span.inline-flex').filter({ hasText: 'Approved' }).first();
      await chip.waitFor();
      const chipColours = await chip.evaluate((el) => ({ colour: getComputedStyle(el).color, background: getComputedStyle(el).backgroundColor }));
      await this.screen(page, 'board');

      const noteColours = await page
        .locator('button[style*="background-color"]')
        .evaluateAll((els) => els.map((el) => ({ label: el.getAttribute('aria-label'), colour: getComputedStyle(el).backgroundColor })))
        .then((rows) => rows.filter((row) => row.label));

      assert.ok(noteColours.length >= 6, 'board note swatches not rendered');
      const board = await this.api.snapshot();
      await this.screen(page, 'editor');
      const peer = await presence(this.api);
      let peerColours;

      try {
        peer.show();
        await page.locator('.cm-ySelectionCaretDot').first().waitFor();
        peerColours = await page
          .locator('.cm-ySelectionCaretDot')
          .first()
          .evaluate((el) => ({ background: getComputedStyle(el).backgroundColor, border: getComputedStyle(el).borderColor }));
      } finally {
        peer.close();
      }

      const cellVariables = await page
        .locator('.sotai-editor')
        .evaluate((el) =>
          Object.fromEntries(
            ['yellow', 'green', 'teal', 'blue', 'purple', 'red', 'orange', 'gray'].map((colour) => [
              colour,
              getComputedStyle(el).getPropertyValue(`--sotai-bg-${colour}`).trim(),
            ]),
          ),
        );

      return {
        reading: values,
        chip: chipColours,
        notes: noteColours,
        boardColours: board.board.elements.map((el) => ({ fill: el.backgroundColor, stroke: el.strokeColor })),
        presence: peerColours,
        editorCellPalette: cellVariables,
      };
    } finally {
      await page.context().close();
    }
  }
  async close() {
    await this.browser?.close();
    this.browser = undefined;
  }
}
