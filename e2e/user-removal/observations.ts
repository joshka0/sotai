import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { API, type Actor, ok } from './http.ts';
import type { Target } from './fixtures.ts';
import { note, save, sha } from './evidence.ts';

export class Observations {
  browser: Browser | undefined;
  presencePage: Page | undefined;
  constructor(
    readonly api: API,
    readonly admin: Actor,
    readonly token: string,
  ) {}
  async open() {
    this.browser = await chromium.launch({ headless: true });
  }
  async page() {
    assert.ok(this.browser);
    const context = await this.browser.newContext({ locale: 'en-US' });
    await context.addInitScript('window.__name=(value)=>value;localStorage.setItem("i18nextLng","en")');
    await context.addCookies(
      this.admin.cookie.split('; ').map((pair) => {
        const i = pair.indexOf('=');

        return { name: pair.slice(0, i), value: pair.slice(i + 1), url: this.api.stack.base };
      }),
    );
    context.setDefaultTimeout(5000);

    return context.newPage();
  }
  async prepare(target: Target) {
    const response = await this.api.http('/api/users', 'GET', undefined, { cookie: this.admin.cookie });
    ok(response, 'identity positive control');
    assert.ok(response.text.includes(target.name) && response.text.includes(target.email), 'admin list lacks original identity');
    const page = await this.page();
    this.presencePage = page;
    await page.goto(`${this.api.stack.base}/s/${target.slug}/p/${target.page}`);

    try {
      await page.locator('.sotai-markdown').waitFor();
    } catch (error) {
      await page.screenshot({ path: path.join(this.api.folder, 'prepare-failure.png') });
      save(this.api.folder, 'prepare-failure.json', {
        url: page.url(),
        body: await page.locator('body').innerText(),
        spaces: ok(await this.api.http('/api/spaces', 'GET', undefined, { cookie: this.admin.cookie }), 'observer spaces'),
      });
      throw error;
    }

    await page.getByRole('radiogroup', { name: 'Editor mode', exact: true }).getByRole('radio', { name: 'Live edit', exact: true }).click();
    await page.locator('.cm-content').waitFor();
  }
  async presenceBefore(target: Target) {
    assert.ok(this.presencePage);
    await this.presencePage.locator('.cm-ySelectionCaret').first().waitFor();
    const html = await this.presencePage.locator('.cm-ySelectionCaret').evaluateAll((els) => els.map((el) => el.outerHTML).join('\n'));
    assert.ok(html.includes(target.name), 'presence did not carry target identity');
  }
  async after(target: Target) {
    const issues: string[] = [];
    const captures: unknown[] = [];

    const check = (label: string, text: string) => {
      const leaked = [target.name, target.email].filter((value) => text.toLowerCase().includes(value.toLowerCase()));

      if (leaked.length) issues.push(`${label}: original identity`);
      captures.push({ label, hash: sha(text), leaked: leaked.length });
    };

    const routes = [
      '/api/users',
      `/api/spaces/${target.slug}/changes`,
      `/api/pages/${target.page}/history`,
      `/api/pages/${target.page}/history/1`,
      `/api/pages/${target.page}/meta`,
      `/api/pages/${target.page}`,
      `/api/spaces/${target.slug}/mentionable`,
      `/api/nodes/${target.space}/grants`,
      `/api/nodes/${target.space}/audit`,
      '/api/admin-membership-log',
      `/api/search?q=Retained`,
    ];

    for (const route of routes) {
      const wire = await this.api.http(route, 'GET', undefined, { cookie: this.admin.cookie });

      if (wire.status !== 200) issues.push(`${route}: status ${wire.status}`);
      check(route, wire.text);
    }

    const client = new Client({ name: 'removal-observer', version: '1' });

    try {
      await client.connect(
        new StreamableHTTPClientTransport(new URL('/mcp', this.api.stack.base), { requestInit: { headers: { Authorization: `Bearer ${this.token}` } } }),
      );

      for (const [name, args] of [
        ['sotai_read_page', { id: target.page }],
        ['sotai_search_pages', { query: 'Retained', space: target.slug }],
        ['sotai_list_spaces', {}],
      ] as const) {
        const value = await client.callTool({ name, arguments: args });

        if (value.isError) issues.push(`MCP ${name} failed`);
        check(`MCP ${name}`, JSON.stringify(value));
      }
    } finally {
      await client.close();
    }

    if (this.presencePage) {
      try {
        await this.presencePage.waitForFunction(() => !document.querySelector('.cm-ySelectionCaret'), undefined, { timeout: 3500 });
      } catch {
        issues.push('presence cursor remains after removal');
      }

      check('live presence', await this.presencePage.locator('body').evaluate((el) => el.outerHTML));
      await this.presencePage.screenshot({ path: path.join(this.api.folder, `${target.name.split(' ').at(-1)}-presence-after.png`) });
      await this.presencePage.context().close();
      this.presencePage = undefined;
    }

    for (const screen of ['admin', 'page', 'history', 'access']) {
      const page = await this.page();

      try {
        await page.goto(`${this.api.stack.base}${screen === 'admin' ? '/admin/access?tab=people' : `/s/${target.slug}/p/${target.page}`}`);

        if (screen === 'admin') {
          await page.getByRole('tab', { name: /^People/, selected: true }).waitFor();
          await page.getByText(this.admin.email).first().waitFor();
        } else await page.locator('.sotai-markdown').waitFor();

        if (screen === 'history') {
          await page.getByRole('button', { name: 'History', exact: true }).click();
          await page.getByRole('dialog').waitFor();
        }

        if (screen === 'access') {
          await page.getByRole('button', { name: /^Page access(: .+)?$/ }).click();
          await page.getByRole('dialog').waitFor();
        }

        const text = await page.locator('body').innerText();
        check(`browser ${screen}`, text);

        if (screen === 'admin' && !text.toLowerCase().includes('former member')) issues.push('admin list lacks Former member');
        const file = `${target.name.split(' ').at(-1)}-${screen}.png`;
        await page.screenshot({ path: path.join(this.api.folder, file) });
        note(file);
      } finally {
        await page.context().close();
      }
    }

    save(this.api.folder, `${target.name.split(' ').at(-1)}-identity-observations.json`, { captures, issues });
    assert.deepEqual(issues, [], 'removed identity is exposed or retained team content is inaccessible');
  }
  async close() {
    await this.browser?.close();
    this.browser = undefined;
  }
}
