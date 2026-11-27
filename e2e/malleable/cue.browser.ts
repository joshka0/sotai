import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { type Schema } from 'effect';
import { z } from 'zod';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import english from '../../web/src/app/i18n/en.json' with { type: 'json' };
import { firstSentence } from '../../web/src/app/fk/agentSurface/cue.pure';

const origin = `http://127.0.0.1:${process.env.MALLEABLE_WEB_PORT}`;

const password = 'Acme-browser-fixture-5821!';

const user = z.object({ user: z.object({ id: z.string() }) });

const id = z.object({ id: z.string() });

const space = z.object({ slug: z.string() });

let adaCookie = '';

let adminCookie = '';

let handbook = '';

let secondSpace = '';

let folderA = '';

let folderB = '';

let adaPrincipal = '';

const browserEvents = new Map<string, string[]>();

const seedFile = `${process.env.MALLEABLE_EVIDENCE}/fixture-${process.env.MALLEABLE_RUN_ID}.json`;

const seedSchema = z.object({ handbook: z.string(), secondSpace: z.string(), folderA: z.string(), folderB: z.string(), adaPrincipal: z.string() });

async function raw(
  route: string,
  opts: { method?: string; body?: Schema.Json; cookie?: string; principal?: string } = {},
) {
  const method = opts.method ?? 'GET';
  const headers = new Headers({ Origin: origin });
  if (opts.cookie) headers.set('Cookie', opts.cookie);
  if (opts.body) headers.set('content-type', 'application/json');
  if (opts.principal) headers.set('x-sotai-expected-principal', `user:${opts.principal}`);

  const init: RequestInit = { method, headers };
  if (opts.body) init.body = JSON.stringify(opts.body);

  const response = await fetch(`${origin}${route}`, init);

  expect(response.ok, `${method} ${route}: ${response.status}`).toBe(true);

  return response;
}

function cookies(response: Response) {
  return response.headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
}

async function setCookie(context: BrowserContext, value: string, targetOrigin = origin) {
  await context.clearCookies();
  await context.addCookies(value.split('; ').filter(Boolean).map(part => {
    const at = part.indexOf('=');
    return { name: part.slice(0, at), value: part.slice(at + 1), url: targetOrigin };
  }));
}

test.beforeAll(async () => {
  if (fs.existsSync(seedFile)) {
    ({ handbook, secondSpace, folderA, folderB, adaPrincipal } = seedSchema.parse(JSON.parse(fs.readFileSync(seedFile, 'utf8'))));
    adaCookie = cookies(await raw('/api/auth/sign-in/email', { method: 'POST', body: { email: 'ada@acme.example', password } }));
    adminCookie = cookies(await raw('/api/auth/sign-in/email', { method: 'POST', body: { email: 'admin@acme.example', password } }));
    return;
  }

  adminCookie = cookies(await raw('/api/auth/sign-up/email', { method: 'POST', body: { email: 'admin@acme.example', name: 'Acme Admin', password } }));
  const adminId = user.parse(await (await raw('/api/auth/state', { cookie: adminCookie })).json()).user.id;

  const invite = async (email: string, name: string, username: string) => {
    const data = z.object({ url: z.string() }).parse(await (await raw('/api/invites', { method: 'POST', body: { email, grants: [] }, cookie: adminCookie, principal: adminId })).json());
    const token = new URL(data.url).pathname.split('/').pop();
    const cookie = cookies(await raw(`/api/invite/${token}/accept`, { method: 'POST', body: { email, name, username, password } }));
    const principal = user.parse(await (await raw('/api/auth/state', { cookie })).json()).user.id;
    return { cookie, principal };
  };

  const ada = await invite('ada@acme.example', 'Ada Example', 'ada');
  adaCookie = ada.cookie;
  adaPrincipal = ada.principal;
  const grace = await invite('grace@acme.example', 'Grace Example', 'grace');
  handbook = space.parse(await (await raw('/api/spaces', { method: 'POST', body: { name: 'Acme Handbook' }, cookie: adminCookie, principal: adminId })).json()).slug;
  secondSpace = space.parse(await (await raw('/api/spaces', { method: 'POST', body: { name: 'Acme Reference' }, cookie: adminCookie, principal: adminId })).json()).slug;

  for (const slug of [handbook, secondSpace]) {
    for (const principal of [ada.principal, grace.principal]) {
      await raw(`/api/nodes/${slug}/grants/user/${principal}`, { method: 'PUT', body: { role: 'editor' }, cookie: adminCookie, principal: adminId });
    }
  }

  for (const name of ['Guides', 'Reference']) {
    const folder = id.parse(await (await raw('/api/folders', { method: 'POST', body: { parent: handbook, name }, cookie: adminCookie, principal: adminId })).json()).id;
    if (name === 'Guides') folderA = folder;
    else folderB = folder;
    await raw('/api/pages', { method: 'POST', body: { parent: folder, title: `${name} introduction`, kind: 'doc' }, cookie: adminCookie, principal: adminId });
  }

  fs.writeFileSync(seedFile, JSON.stringify({ handbook, secondSpace, folderA, folderB, adaPrincipal }));
});

test.beforeEach(async ({ context, page }, info) => {
  await setCookie(context, adaCookie);
  const events: string[] = [];
  browserEvents.set(info.testId, events);
  page.on('pageerror', error => events.push(`pageerror: ${String(error)}`));
  page.on('requestfailed', request => events.push(`requestfailed: ${request.url()} ${request.failure()?.errorText}`));
  page.on('console', message => { if (message.type() === 'error') events.push(`console: ${message.text()}`); });
});

test.afterEach(async ({ browserName: _browserName }, info) => {
  await info.attach('browser-events', { body: JSON.stringify(browserEvents.get(info.testId) ?? [], null, 2), contentType: 'application/json' });
  browserEvents.delete(info.testId);
});

type CueAgentApi = {
  tools: () => { name: string; description: string }[];
  view: () => Schema.Json;
  call: (name: string, args?: Schema.Json) => Promise<Schema.Json>;
  host: () => Schema.Json;
};

type CueWindow = typeof window & {
  __cueAnnouncements?: string[];
  sotaiAgent?: CueAgentApi;
};

async function open(page: Page, options: { surface?: boolean; theme?: 'light' | 'dark' } = {}) {
  const surface = options.surface ?? true;
  await page.addInitScript(({ surface, theme }) => {
    if (surface) localStorage.setItem('sotai:agent-surface', '1');
    else localStorage.removeItem('sotai:agent-surface');
    localStorage.setItem('sotai:locale', 'en');
    if (theme) localStorage.setItem('sotai:theme', JSON.stringify(theme));
    else localStorage.removeItem('sotai:theme');
  }, { surface, theme: options.theme ?? null });

  await page.goto(`/s/${handbook}`);
  await expect(page.locator('#sidebar-space-menu-trigger')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-row-action="toggle"]')).toHaveCount(2);
  if (surface) {
    /* SAFETY: The gate or opted-in page bridge owns this browser-global extension; the DOM library does not declare it. */
    await expect.poll(() => page.evaluate(() => (window as CueWindow).sotaiAgent?.tools instanceof Function)).toBe(true);
  }
}

const row = (page: Page, folder: string) => page.locator(`[data-msg='sidebar.RowToggled:{"id":"${folder}"}']`);

async function call(page: Page, name: string, args: Schema.Json = {}) {
  /* SAFETY: The gate or opted-in page bridge owns this browser-global extension; the DOM library does not declare it. */
  const result = await page.evaluate(({ name, args }) => (window as CueWindow).sotaiAgent?.call(name, args), { name, args });
  expect(result, `${name}: ${JSON.stringify(result)}`).toMatchObject({ ok: true });
}

test('B1 surface off leaves chip, panel, details and outline style absent', async ({ page }) => {
  await open(page, { surface: false });
  expect(await page.evaluate(() => 'sotaiAgent' in window)).toBe(false);
  await expect(page.locator('#sotai-agent-chip')).toHaveCount(0);
  await expect(page.locator('#sotai-agent-panel')).toHaveCount(0);
  await expect(page.locator('#sotai-agent-panel-details')).toHaveCount(0);

  const hasOutlineStyle = await page.evaluate(() =>
    [...document.querySelectorAll('style')].some(node => {
      const text = node.textContent ?? '';
      return text.includes('sotai-agent-chip') || text.includes('[data-msg^=');
    }),
  );
  expect(hasOutlineStyle).toBe(false);
});

test('B2 surface on with no agent changes shows panel with empty text', async ({ page }) => {
  await open(page);
  const panel = page.locator('#sotai-agent-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText(english.agentSurface.cue.empty);
  await expect(page.locator('[data-agent-action="undoAgent"]')).toHaveCount(0);
});

test('B3 after an agent step, panel offers undo button and hides empty text; after undo, undo notice shows', async ({ page }) => {
  await open(page);
  await call(page, 'sidebar.RowToggled', { id: folderA });
  await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'true');

  const panel = page.locator('#sotai-agent-panel');
  const undoButton = panel.locator('[data-agent-action="undoAgent"]');
  await expect(undoButton).toBeVisible();
  await expect(undoButton).toHaveText(english.agentSurface.undo.agentButton_one.replace('{{count}}', '1'));
  await expect(panel).not.toContainText(english.agentSurface.cue.empty);

  await undoButton.click();
  await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'false');
  await expect(undoButton).toHaveCount(0);
  await expect(panel).toContainText(english.agentSurface.undo.agentUndone_one.replace('{{count}}', '1'));
  await expect(panel).not.toContainText(english.agentSurface.cue.empty);
});

test('B4 surface on shows chip in header with expected text and aria attributes', async ({ page }) => {
  await open(page);
  const chip = page.locator('header #sotai-agent-chip');
  await expect(chip).toBeVisible();
  await expect(chip).toHaveText(english.agentSurface.cue.chip);
  await expect(chip).toHaveAttribute('aria-expanded', 'false');
  await expect(chip).toHaveAttribute('aria-controls', 'sotai-agent-panel-details');
});

test('B5 activating chip by click, Enter and Space toggles details and aria-expanded', async ({ page }) => {
  await open(page);
  const chip = page.locator('#sotai-agent-chip');
  const details = page.locator('#sotai-agent-panel-details');

  await expect(details).toHaveCount(0);
  await expect(chip).toHaveAttribute('aria-expanded', 'false');

  // Click open and close
  await chip.click();
  await expect(details).toBeVisible();
  await expect(chip).toHaveAttribute('aria-expanded', 'true');
  await chip.click();
  await expect(details).toHaveCount(0);
  await expect(chip).toHaveAttribute('aria-expanded', 'false');

  // Enter open and close
  await chip.focus();
  await page.keyboard.press('Enter');
  await expect(details).toBeVisible();
  await expect(chip).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Enter');
  await expect(details).toHaveCount(0);
  await expect(chip).toHaveAttribute('aria-expanded', 'false');

  // Space open and close
  await chip.focus();
  await page.keyboard.press('Space');
  await expect(details).toBeVisible();
  await expect(chip).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Space');
  await expect(details).toHaveCount(0);
  await expect(chip).toHaveAttribute('aria-expanded', 'false');
});

test('B6 details list matches window.sotaiAgent.tools() and follows route change to space settings', async ({ page, context }) => {
  await setCookie(context, adminCookie);
  await open(page);
  await page.locator('#sotai-agent-chip').click();
  const details = page.locator('#sotai-agent-panel-details');
  await expect(details).toBeVisible();

  const checkMatchesTools = async () => {
    const tools = z.array(z.object({ name: z.string(), description: z.string() })).parse(
      await page.evaluate(() => window.sotaiAgent?.tools() ?? []),
    );
    expect(tools.length).toBeGreaterThan(0);
    const expectedCountText = (tools.length === 1 ? english.agentSurface.cue.toolCount_one : english.agentSurface.cue.toolCount_other)
      .replace('{{count}}', String(tools.length));
    await expect(details).toContainText(expectedCountText);

    const rendered = await details.locator('li[data-agent-tool]').evaluateAll(items =>
      items.map(item => ({
        attr: item.getAttribute('data-agent-tool') ?? '',
        code: item.querySelector('code')?.textContent ?? '',
        desc: item.querySelector('span')?.textContent ?? '',
      })),
    );
    expect(rendered.map(entry => entry.attr)).toEqual(tools.map(tool => tool.name));
    expect(rendered.map(entry => entry.code)).toEqual(tools.map(tool => tool.name));
    expect(rendered.map(entry => entry.desc)).toEqual(tools.map(tool => firstSentence(tool.description)));
    return tools.map(tool => tool.name);
  };

  const initialNames = await checkMatchesTools();

  // Navigate to space settings route in the same document
  await page.evaluate(pathName => {
    history.pushState(null, '', pathName);
    dispatchEvent(new PopStateEvent('popstate'));
  }, `/s/${handbook}/settings`);
  await expect(page.getByLabel(english.spaceSettings.seo.siteTitle, { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.sotaiAgent?.tools().map(tool => tool.name) ?? [])).toContain('settings.EditedSite');

  const settingsNames = await checkMatchesTools();
  expect(settingsNames).not.toEqual(initialNames);
});

test('B7 hovering or keyboard-focusing chip outlines a listed tool control', async ({ page }) => {
  await open(page);
  const target = row(page, folderA);
  const tools = await page.evaluate(() => window.sotaiAgent?.tools().map(tool => tool.name) ?? []);
  expect(tools).toContain('sidebar.RowToggled');

  const outlineOfTarget = () =>
    target.evaluate(el => {
      const style = getComputedStyle(el);
      return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) || 0 };
    });

  expect((await outlineOfTarget()).style).toBe('none');

  // Hover chip
  await page.locator('#sotai-agent-chip').hover();
  await expect.poll(async () => {
    const o = await outlineOfTarget();
    return o.style !== 'none' && o.width > 0;
  }).toBe(true);

  // Move pointer away
  await page.mouse.move(0, 0);
  await expect.poll(async () => (await outlineOfTarget()).style).toBe('none');

  // Focus chip via keyboard (Tab until focused so :focus-visible activates)
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  let reached = false;
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(() => document.activeElement?.id === 'sotai-agent-chip')) {
      reached = true;
      break;
    }
  }
  expect(reached, 'Tab must reach #sotai-agent-chip').toBe(true);
  await expect.poll(async () => {
    const o = await outlineOfTarget();
    return o.style !== 'none' && o.width > 0;
  }).toBe(true);
});

test('B8 hovering chip does not outline person-only controls and outline clears on leave and blur', async ({ page }) => {
  await open(page);
  await page.locator('#sidebar-user-menu-trigger').click();
  const signOut = page.getByRole('menuitem', { name: 'Sign out', exact: true });
  await expect(signOut).toBeVisible();

  await page.locator('#sotai-agent-chip').hover();

  const targetOutline = await row(page, folderA).evaluate(el => {
    const style = getComputedStyle(el);
    return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) || 0 };
  });
  expect(targetOutline.style).not.toBe('none');
  expect(targetOutline.width).toBeGreaterThan(0);

  if (await signOut.isVisible()) {
    const signOutOutline = await signOut.evaluate(el => {
      const style = getComputedStyle(el);
      return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) || 0 };
    });
    expect(signOutOutline.style === 'none' || signOutOutline.width === 0).toBe(true);
  }

  // Pointer leaves and focus moves away
  await page.mouse.move(0, 0);
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });

  await expect.poll(async () => {
    const style = await row(page, folderA).evaluate(el => getComputedStyle(el).outlineStyle);
    return style;
  }).toBe('none');
});

test('B9 chip, panel and outlines do not move controls on hover or cover any control', async ({ page }) => {
  await open(page);
  const selectors = [
    `[data-msg='sidebar.RowToggled:{"id":"${folderA}"}']`,
    `[data-msg='sidebar.RowToggled:{"id":"${folderB}"}']`,
    '#sidebar-space-menu-trigger',
    '#sidebar-user-menu-trigger',
  ];

  const rects = () =>
    page.evaluate(sels =>
      sels.map(sel => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { sel, x: r.x, y: r.y, width: r.width, height: r.height };
      }),
    selectors);

  let previous = await rects();
  await expect.poll(async () => {
    const current = await rects();
    const stable = current.every(Boolean) && JSON.stringify(current) === JSON.stringify(previous);
    previous = current;
    return stable;
  }, { intervals: [100, 150, 200] }).toBe(true);
  const before = previous;
  for (const r of before) expect(r).not.toBeNull();

  await page.locator('#sotai-agent-chip').hover();
  const afterHover = await rects();
  expect(afterHover).toEqual(before);

  const checkNotCovered = async () => {
    const covered = await page.evaluate(sels => {
      const chip = document.querySelector('#sotai-agent-chip');
      const panel = document.querySelector('#sotai-agent-panel');
      return sels.filter(sel => {
        const el = document.querySelector(sel);
        if (!el) return true;
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!hit) return true;
        return (chip?.contains(hit) ?? false) || (panel?.contains(hit) ?? false);
      });
    }, selectors);
    expect(covered).toEqual([]);
  };

  await checkNotCovered();
  await page.locator('#sotai-agent-chip').click();
  await expect(page.locator('#sotai-agent-panel-details')).toBeVisible();
  await checkNotCovered();
});

test('B10 chip and details are keyboard-reachable and panel is not a live region', async ({ page }) => {
  await page.addInitScript(() => {
    const recorded: string[] = [];
    /* SAFETY: The gate or opted-in page bridge owns this browser-global extension; the DOM library does not declare it. */
    (window as CueWindow).__cueAnnouncements = recorded;
    const seen = new WeakSet<Element>();
    const watch = (el: Element) => {
      if (seen.has(el)) return;
      seen.add(el);
      new MutationObserver(() => {
        const text = el.textContent?.trim();
        if (text) recorded.push(text);
      }).observe(el, { childList: true, characterData: true, subtree: true });
    };
    new MutationObserver(() => {
      for (const el of document.querySelectorAll('[aria-live]')) watch(el);
    }).observe(document.documentElement, { childList: true, subtree: true });
  });

  await open(page);

  const panelLive = await page.locator('#sotai-agent-panel').evaluate(el => ({
    ariaLive: el.getAttribute('aria-live'),
    role: el.getAttribute('role'),
    nestedLive: el.querySelectorAll('[aria-live], [role="status"], [role="alert"], [role="log"]').length,
  }));
  expect(panelLive.ariaLive).toBeNull();
  expect(['status', 'alert', 'log']).not.toContain(panelLive.role);
  expect(panelLive.nestedLive).toBe(0);

  /* SAFETY: The gate or opted-in page bridge owns this browser-global extension; the DOM library does not declare it. */
  const announcements = await page.evaluate(() => (window as CueWindow).__cueAnnouncements ?? []);
  expect(announcements).not.toContain(english.agentSurface.cue.empty);

  // Reach chip via keyboard Tab
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  let reached = false;
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(() => document.activeElement?.id === 'sotai-agent-chip')) {
      reached = true;
      break;
    }
  }
  expect(reached, 'Tab must reach #sotai-agent-chip').toBe(true);

  // Open details via keyboard Enter
  await page.keyboard.press('Enter');
  await expect(page.locator('#sotai-agent-panel-details')).toBeVisible();
});

const mimeTypes = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'application/javascript; charset=utf-8'],
  ['.mjs', 'application/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.woff2', 'font/woff2'],
]);

function startProdServer(buildDir: string): Promise<{ port: number; close: () => Promise<void> }> {
  const apiUrl = new URL(origin);
  const server = http.createServer((req, res) => {
    const reqUrl = req.url ?? '/';
    if (reqUrl.startsWith('/api/') || reqUrl.startsWith('/auth/')) {
      const proxy = http.request(
        { hostname: apiUrl.hostname, port: Number(apiUrl.port), path: reqUrl, method: req.method, headers: req.headers },
        upstream => {
          res.writeHead(upstream.statusCode ?? 502, upstream.headers);
          upstream.pipe(res);
        },
      );
      proxy.on('error', err => {
        res.statusCode = 502;
        res.end(String(err));
      });
      req.pipe(proxy);
      return;
    }

    const pathname = reqUrl.split('?')[0] ?? '/';
    const candidate = path.resolve(buildDir, pathname.replace(/^\/+/, ''));
    const safe = candidate.startsWith(path.resolve(buildDir)) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()
      ? candidate
      : path.join(buildDir, 'index.html');
    const ext = path.extname(safe);
    res.writeHead(200, { 'content-type': mimeTypes.get(ext) ?? 'application/octet-stream' });
    fs.createReadStream(safe).pipe(res);
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const parsed = z.object({ port: z.number() }).safeParse(server.address());
      if (parsed.success) {
        const port = parsed.data.port;
        resolve({
          port,
          close: () => new Promise<void>(done => server.close(() => done())),
        });
      } else {
        reject(new Error('Failed to bind prod server'));
      }
    });
  });
}

test('B11 production build has no chip or outline style without opt-in and ignores dev query parameter', async ({ browser }) => {
  const buildDir = process.env.MALLEABLE_PROD_BUILD;
  expect(buildDir, 'set MALLEABLE_PROD_BUILD to a production vite build').toBeTruthy();

  const prod = await startProdServer(buildDir!);
  const prodOrigin = `http://127.0.0.1:${prod.port}`;

  try {
    const context = await browser.newContext();
    await setCookie(context, adaCookie, prodOrigin);
    const page = await context.newPage();

    // Without opt-in
    await page.addInitScript(() => {
      localStorage.removeItem('sotai:agent-surface');
      localStorage.setItem('sotai:locale', 'en');
    });
    await page.goto(`${prodOrigin}/s/${handbook}`);
    await expect(page.locator('#sidebar-space-menu-trigger')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#sotai-agent-chip')).toHaveCount(0);
    await expect(page.locator('#sotai-agent-panel')).toHaveCount(0);
    const hasOutline = await page.evaluate(() =>
      [...document.querySelectorAll('style')].some(node => (node.textContent ?? '').includes('sotai-agent-chip')),
    );
    expect(hasOutline).toBe(false);

    // With dev query parameter ?agent-surface=1
    await page.goto(`${prodOrigin}/s/${handbook}?agent-surface=1`);
    await expect(page.locator('#sidebar-space-menu-trigger')).toBeVisible({ timeout: 30_000 });
    expect(await page.evaluate(() => localStorage.getItem('sotai:agent-surface'))).not.toBe('1');
    expect(await page.evaluate(() => 'sotaiAgent' in window)).toBe(false);
    await expect(page.locator('#sotai-agent-chip')).toHaveCount(0);
    await expect(page.locator('#sotai-agent-panel')).toHaveCount(0);

    await context.close();
  } finally {
    await prod.close();
  }
});

test('B13 dark mode chip, panel and outlines have at least 3:1 contrast against background', async ({ page }) => {
  await open(page, { surface: true, theme: 'dark' });
  await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe('dark');

  await page.locator('#sotai-agent-chip').click();
  await expect(page.locator('#sotai-agent-panel-details')).toBeVisible();
  await page.locator('#sotai-agent-chip').hover();

  const ratios = await page.evaluate((folderId: string) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d context');

    const composite = (baseRgb: [number, number, number], cssColor: string): [number, number, number] => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = `rgb(${baseRgb[0]}, ${baseRgb[1]}, ${baseRgb[2]})`;
      ctx.fillRect(0, 0, 1, 1);
      ctx.fillStyle = cssColor;
      ctx.fillRect(0, 0, 1, 1);
      const data = ctx.getImageData(0, 0, 1, 1).data;
      return [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0];
    };

    const effectiveBg = (el: Element): [number, number, number] => {
      const chain: Element[] = [];
      let cur: Element | null = el;
      while (cur) {
        chain.unshift(cur);
        cur = cur.parentElement;
      }
      let rgb: [number, number, number] = [17, 17, 17];
      for (const node of chain) {
        rgb = composite(rgb, getComputedStyle(node).backgroundColor);
      }
      return rgb;
    };

    const luminance = ([r, g, b]: [number, number, number]): number => {
      const toLinear = (c: number) => {
        const s = c / 255;
        return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
    };

    const contrast = (a: [number, number, number], b: [number, number, number]): number => {
      const l1 = luminance(a);
      const l2 = luminance(b);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    const chip = document.querySelector('#sotai-agent-chip')!;
    const chipBg = effectiveBg(chip);
    const chipText = composite(chipBg, getComputedStyle(chip).color);
    const chipParentBg = chip.parentElement ? effectiveBg(chip.parentElement) : chipBg;
    const chipBorder = composite(chipParentBg, getComputedStyle(chip).borderTopColor);

    const panelEmpty = document.querySelector('#sotai-agent-empty')!;
    const panelEmptyBg = effectiveBg(panelEmpty);
    const panelEmptyText = composite(panelEmptyBg, getComputedStyle(panelEmpty).color);

    const detailsCount = document.querySelector('#sotai-agent-panel-details p')!;
    const detailsBg = effectiveBg(detailsCount);
    const detailsText = composite(detailsBg, getComputedStyle(detailsCount).color);

    const target = document.querySelector(`[data-msg='sidebar.RowToggled:{"id":"${folderId}"}']`)!;
    const targetBg = target.parentElement ? effectiveBg(target.parentElement) : effectiveBg(target);
    const targetOutline = composite(targetBg, getComputedStyle(target).outlineColor);

    return {
      chipText: contrast(chipText, chipBg),
      chipBorder: contrast(chipBorder, chipParentBg),
      panelEmpty: contrast(panelEmptyText, panelEmptyBg),
      detailsCount: contrast(detailsText, detailsBg),
      outline: contrast(targetOutline, targetBg),
    };
  }, folderA);

  expect(ratios.chipText, `chipText contrast ${ratios.chipText}`).toBeGreaterThanOrEqual(3);
  expect(ratios.chipBorder, `chipBorder contrast ${ratios.chipBorder}`).toBeGreaterThanOrEqual(3);
  expect(ratios.panelEmpty, `panelEmpty contrast ${ratios.panelEmpty}`).toBeGreaterThanOrEqual(3);
  expect(ratios.detailsCount, `detailsCount contrast ${ratios.detailsCount}`).toBeGreaterThanOrEqual(3);
  expect(ratios.outline, `outline contrast ${ratios.outline}`).toBeGreaterThanOrEqual(3);
});
