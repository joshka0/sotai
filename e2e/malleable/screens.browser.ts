import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { type Schema } from 'effect';
import { z } from 'zod';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import english from '../../web/src/app/i18n/en.json' with { type: 'json' };

const origin = `http://127.0.0.1:${process.env.MALLEABLE_WEB_PORT}`;

const password = 'Acme-browser-fixture-5821!';

const user = z.object({ user: z.object({ id: z.string() }) });

const id = z.object({ id: z.string() });

const space = z.object({ slug: z.string() });


let adminSession = '';

let handbook = '';

let secondSpace = '';

let folderA = '';

let folderB = '';

let adaPrincipal = '';

const browserEvents = new Map<string, string[]>();

const seedFile = `${process.env.MALLEABLE_EVIDENCE}/fixture-${process.env.MALLEABLE_RUN_ID}.json`;

const seedSchema = z.object({ handbook: z.string(), secondSpace: z.string(), folderA: z.string(), folderB: z.string(), adaPrincipal: z.string() });

async function raw(route: string, method = 'GET', body?: Schema.Json, cookie = '', principal?: string) {
  const cookieHeader = cookie ? { Cookie: cookie } : {};
  const contentTypeHeader = body ? { 'content-type': 'application/json' } : {};
  const principalHeader = principal ? { 'x-sotai-expected-principal': `user:${principal}` } : {};
  const requestBody = body ? { body: JSON.stringify(body) } : {};

  const response = await fetch(`${origin}${route}`, { method,
    headers: { Origin: origin, ...cookieHeader, ...contentTypeHeader,
      ...principalHeader },
    ...requestBody,
  });

  expect(response.ok, `${method} ${route}: ${response.status}`).toBe(true);

  return response;
}

function cookies(response: Response) { return response.headers.getSetCookie().map(item => item.split(';')[0]).join('; '); }

async function setCookie(context: BrowserContext, value: string) {
  await context.clearCookies();
  await context.addCookies(value.split('; ').filter(Boolean).map(part => {
    const at = part.indexOf('=');

 return { name: part.slice(0, at), value: part.slice(at + 1), url: origin };
  }));
}

test.beforeAll(async () => {
  if (fs.existsSync(seedFile)) {
    ({ handbook, secondSpace, folderA, folderB, adaPrincipal } = seedSchema.parse(JSON.parse(fs.readFileSync(seedFile, 'utf8'))));
    adminSession = cookies(await raw('/api/auth/sign-in/email', 'POST', { email: 'admin@acme.example', password }));

    return;
  }

  const adminCookie = cookies(await raw('/api/auth/sign-up/email', 'POST', { email: 'admin@acme.example', name: 'Acme Admin', password }));
  adminSession = adminCookie;
  const adminId = user.parse(await (await raw('/api/auth/state', 'GET', undefined, adminCookie)).json()).user.id;

  const invite = async (email: string, name: string, username: string) => {
    const data = z.object({ url: z.string() }).parse(await (await raw('/api/invites', 'POST', { email, grants: [] }, adminCookie, adminId)).json());
    const token = new URL(data.url).pathname.split('/').pop();
    const cookie = cookies(await raw(`/api/invite/${token}/accept`, 'POST', { email, name, username, password }));
    const principal = user.parse(await (await raw('/api/auth/state', 'GET', undefined, cookie)).json()).user.id;

    return { cookie, principal };
  };

  const ada = await invite('ada@acme.example', 'Ada Example', 'ada'); adaPrincipal = ada.principal;
  const grace = await invite('grace@acme.example', 'Grace Example', 'grace');
  handbook = space.parse(await (await raw('/api/spaces', 'POST', { name: 'Acme Handbook' }, adminCookie, adminId)).json()).slug;
  secondSpace = space.parse(await (await raw('/api/spaces', 'POST', { name: 'Acme Reference' }, adminCookie, adminId)).json()).slug;

  for (const slug of [handbook, secondSpace]) for (const principal of [ada.principal, grace.principal])
    await raw(`/api/nodes/${slug}/grants/user/${principal}`, 'PUT', { role: 'editor' }, adminCookie, adminId);

  for (const name of ['Guides', 'Reference']) {
    const folder = id.parse(await (await raw('/api/folders', 'POST', { parent: handbook, name }, adminCookie, adminId)).json()).id;

    if (name === 'Guides') folderA = folder; else folderB = folder;
    await raw('/api/pages', 'POST', { parent: folder, title: `${name} introduction`, kind: 'doc' }, adminCookie, adminId);
  }

  fs.writeFileSync(seedFile, JSON.stringify({ handbook, secondSpace, folderA, folderB, adaPrincipal }));
});

async function open(page: Page, enabled = true) {
  await page.addInitScript(flag => { localStorage.setItem('sotai:agent-surface', flag ? '1' : '0'); localStorage.setItem('sotai:locale', 'en'); }, enabled);
  await page.goto(`/s/${handbook}`);
  await expect(page.locator('#sidebar-space-menu-trigger')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-row-action="toggle"]')).toHaveCount(2);
}

const row = (page: Page, folder: string) => page.locator(`[data-msg='sidebar.RowToggled:{"id":"${folder}"}']`);

test.beforeEach(async ({ context, page }, info) => {
  await setCookie(context, adminSession);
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

// Independent J13 checks: failure-list-m6, STATUS milestone 6 and the public screen policies.
// The fixture seed is shared with the other browser files; settings use its existing admin.
const messageSchema = z.object({ index: z.number(), origin: z.enum(['person', 'agent', 'system']), tag: z.string(), effects: z.array(z.string()) });

const screenHostSchema = z.object({
  messages: z.array(messageSchema),
  undo: z.object({ done: z.array(z.string()), undone: z.array(z.string()) }),
  stage: z.object({ form: z.string(), fields: z.array(z.string()), secrets: z.array(z.string()) }).nullable(),
});

const hostsSchema = screenHostSchema.extend({ screens: z.object({ header: screenHostSchema, settings: screenHostSchema.nullable() }) });

const headerSchema = z.object({
  popups: z.object({ icon: z.boolean(), timer: z.boolean() }),
  icon: z.object({ value: z.string().nullable(), choices: z.array(z.string()), favorites: z.array(z.string()) }).nullable(),
});

const screensViewSchema = z.object({ screens: z.object({ header: headerSchema, settings: z.unknown() }) });

async function hosts(page: Page) { return hostsSchema.parse(await page.evaluate(() => window.sotaiAgent?.host())); }

async function header(page: Page) { return screensViewSchema.parse(await page.evaluate(() => window.sotaiAgent?.view())).screens.header; }

async function names(page: Page) { return z.array(z.string()).parse(await page.evaluate(() => window.sotaiAgent?.tools().map(tool => tool.name))); }

async function call(page: Page, name: string, args: Schema.Json = {}) {
  expect(await names(page), `${name} must be listed by tools()`).toContain(name);
  const result = await page.evaluate(({ name, args }) => window.sotaiAgent?.call(name, args), { name, args });
  expect(result, `${name}: ${JSON.stringify(result)}`).toMatchObject({ ok: true });
}

async function key(page: Page, combination = 'Control+z') {
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
  await page.keyboard.press(combination);
}

async function enabled(page: Page) {
  await open(page);
  await expect.poll(() => page.evaluate(() => window.sotaiAgent?.tools instanceof Function)).toBe(true);
  await test.info().attach('initial-public-surface', { body: JSON.stringify({ tools: await names(page), view: await page.evaluate(() => window.sotaiAgent?.view()) }, null, 2), contentType: 'application/json' });
}

async function settings(page: Page) {
  // A real history event keeps the document and the cross-screen history alive.
  await page.evaluate(path => { history.pushState(null, '', path); dispatchEvent(new PopStateEvent('popstate')); }, `/s/${handbook}/settings`);
  await expect(page.getByLabel(english.spaceSettings.seo.siteTitle, { exact: true })).toBeVisible();
  await expect.poll(() => names(page)).toContain('settings.EditedSite');
  await expect.poll(async () => (await hosts(page)).screens.settings).not.toBeNull();
}

const title = (page: Page) => page.getByLabel(english.spaceSettings.seo.siteTitle, { exact: true });

const tagline = (page: Page) => page.getByLabel(english.spaceSettings.seo.tagline, { exact: true });

const bell = (page: Page) => page.locator('#header-bell-trigger');

const iconButton = (page: Page) => page.getByRole('button', { name: english.pageChrome.icon, exact: true });

const picker = (page: Page) => page.getByRole('dialog', { name: english.pageChrome.icon, exact: true });

async function save(page: Page) {
  const response = page.waitForResponse(reply => reply.url().endsWith(`/api/spaces/${handbook}/appearance`) && reply.request().method() === 'PUT');
  await page.getByRole('button', { name: english.spaceSettings.save, exact: true }).click();
  expect((await response).ok(), 'the person saves through the real server').toBe(true);
  await expect(page.getByRole('button', { name: english.spaceSettings.save, exact: true })).toBeDisabled();
  await expect.poll(async () => (await hosts(page)).screens.settings?.messages.filter(message => message.tag === 'PressedSave').at(-1)?.origin).toBe('person');
}

async function settingsBarrierCount(page: Page) { return (await hosts(page)).screens.settings?.undo.done.filter(tag => tag === 'barrier:PressedSave').length ?? 0; }

test.afterEach(async ({ page }) => {
  await test.info().attach('final-public-surface', { body: JSON.stringify(await page.evaluate(() => ({ tools: window.sotaiAgent?.tools(), view: window.sotaiAgent?.view(), host: window.sotaiAgent?.host() })), null, 2), contentType: 'application/json' });
});

test('J13a the header shows the saved agent icon and Cmd-Z closes its picker', async ({ page }) => {
  await enabled(page);
  await row(page, folderA).click();
  await page.getByRole('button', { name: 'Guides introduction', exact: true }).click();
  await expect(iconButton(page)).toBeVisible();
  await call(page, 'header.IconToggled');
  await expect(picker(page)).toBeVisible();
  await key(page);
  await expect(picker(page)).toHaveCount(0);
  await expect(iconButton(page)).toHaveAttribute('aria-expanded', 'false');
  await call(page, 'header.IconToggled');
  await expect(picker(page)).toBeVisible();
  const current = (await header(page)).icon;
  const chosen = current?.choices.find(emoji => emoji !== current.value);

  if (!chosen) throw new Error('The open picker offers no different icon');
  await call(page, 'header.IconPicked', { emoji: chosen });
  await expect(iconButton(page)).toHaveText(chosen);
  await expect(picker(page)).toHaveCount(0);
  await expect.poll(async () => (await hosts(page)).screens.header.messages.some(message => message.tag === 'IconSaved')).toBe(true);
  await page.reload();
  await expect(iconButton(page)).toHaveText(chosen);
});

test('J13b settings stage the agent edit, Revert restores it, and only the person saves', async ({ page }) => {
  await enabled(page);
  await settings(page);
  const before = await title(page).inputValue();
  const writes: string[] = [];
  page.on('request', request => { if (request.method() === 'PUT' && request.url().endsWith(`/api/spaces/${handbook}/appearance`)) writes.push(request.postData() ?? ''); });
  await call(page, 'settings.EditedSite', { key: 'title', value: 'Acme staged title' });
  await expect(title(page)).toHaveValue('Acme staged title');
  await expect(page.locator('#sotai-agent-stage')).toBeVisible();
  await expect.poll(async () => (await hosts(page)).screens.settings?.stage).toMatchObject({ form: 'site', fields: ['title'] });

  for (const name of ['settings.PressedSave', 'settings.PressedDiscard']) {
    expect(await names(page)).not.toContain(name);
    expect(await page.evaluate(name => window.sotaiAgent?.call(name, { tab: 'site' }), name)).toMatchObject({ ok: false });
  }

  expect(writes, 'no agent call saves the draft').toEqual([]);
  await page.locator('#sotai-agent-stage').getByRole('button', { name: english.agentSurface.stage.revert, exact: true }).click();
  await expect(title(page)).toHaveValue(before);
  await expect(page.locator('#sotai-agent-stage')).toHaveCount(0);
  await expect.poll(async () => (await hosts(page)).screens.settings?.stage).toBeNull();
  expect(writes).toEqual([]);
  await call(page, 'settings.EditedSite', { key: 'title', value: 'Acme reviewed title' });
  await page.locator('#sotai-agent-stage').getByRole('button', { name: english.agentSurface.stage.keep, exact: true }).click();
  await expect(title(page)).toHaveValue('Acme reviewed title');
  await expect(page.locator('#sotai-agent-stage')).toHaveCount(0);
  expect(writes).toEqual([]);
  await save(page);
  expect(writes).toHaveLength(1);
  await page.reload();
  await expect(title(page)).toHaveValue('Acme reviewed title');
});

test('J13c Cmd-Z consumes the settings barrier then the header and sidebar in time order', async ({ page }) => {
  await enabled(page);
  await settings(page);
  const orderedTitle = `Acme ordered ${randomUUID()}`;
  await title(page).fill(orderedTitle);
  // Notifications is drawn on settings; page timers and icons are not.
  await bell(page).click();
  await expect(bell(page)).toHaveAttribute('aria-expanded', 'true');
  await call(page, 'sidebar.RowToggled', { id: folderA });
  await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'true');
  await call(page, 'header.BellClosed', { restoreFocus: false });
  await expect(bell(page)).toHaveAttribute('aria-expanded', 'false');
  // Activate the person's Save with the keyboard as the last ordered step.
  await page.getByRole('button', { name: english.spaceSettings.save, exact: true }).focus();
  const response = page.waitForResponse(reply => reply.url().endsWith(`/api/spaces/${handbook}/appearance`) && reply.request().method() === 'PUT');
  await page.keyboard.press('Enter');
  expect((await response).ok()).toBe(true);
  await expect.poll(() => settingsBarrierCount(page)).toBe(1);
  await expect(bell(page)).toHaveAttribute('aria-expanded', 'false');
  await key(page);
  await expect.poll(() => settingsBarrierCount(page)).toBe(0);
  await expect(page.locator('#sotai-agent-announcer')).toContainText(english.agentSurface.undo.barrier);
  await expect(title(page)).toHaveValue(orderedTitle);
  await expect(bell(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'true');
  await key(page);
  await expect(bell(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'true');
  await key(page);
  await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'false');
  await expect(title(page)).toHaveValue(orderedTitle);
});

test('J13d Cmd-Alt-Z removes agent changes on all three screens and preserves person changes', async ({ page }) => {
  await enabled(page);
  await settings(page);
  const beforeTagline = await tagline(page).inputValue();
  await title(page).fill('Acme person title');
  await row(page, folderA).click();
  await call(page, 'sidebar.RowToggled', { id: folderB });
  await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'true');
  await expect(row(page, folderB)).toHaveAttribute('aria-expanded', 'true');
  await call(page, 'settings.EditedSite', { key: 'tagline', value: 'Acme agent tagline' });
  await expect(tagline(page)).toHaveValue('Acme agent tagline');
  // The person opens notifications; the agent closes them. Undo must restore the person's open state.
  await bell(page).click();
  await expect(bell(page)).toHaveAttribute('aria-expanded', 'true');
  await call(page, 'header.BellClosed', { restoreFocus: false });
  await expect(bell(page)).toHaveAttribute('aria-expanded', 'false');
  await key(page, 'Control+Alt+z');
  await expect.soft(row(page, folderA)).toHaveAttribute('aria-expanded', 'true');
  await expect.soft(row(page, folderB)).toHaveAttribute('aria-expanded', 'false');
  await expect.soft(bell(page)).toHaveAttribute('aria-expanded', 'true');
  await expect.soft(title(page)).toHaveValue('Acme person title');
  // Owner confirmed J13d includes staged settings fields, even though SettingsUi omits them.
  await expect.soft(tagline(page)).toHaveValue(beforeTagline);
});

test('J13e flag off exposes no header or settings tools on either real screen', async ({ page }) => {
  await open(page, false);
  await expect.poll(() => page.evaluate(() => 'sotaiAgent' in window)).toBe(false);
  await row(page, folderA).click();
  await page.getByRole('button', { name: 'Guides introduction', exact: true }).click();
  await expect(iconButton(page)).toBeVisible();
  await iconButton(page).click();
  await expect(picker(page)).toBeVisible();
  await expect.poll(() => page.evaluate(() => 'sotaiAgent' in window)).toBe(false);
  await page.keyboard.press('Escape');
  await page.evaluate(path => { history.pushState(null, '', path); dispatchEvent(new PopStateEvent('popstate')); }, `/s/${handbook}/settings`);
  await expect(title(page)).toBeVisible();
  await title(page).fill('Acme person without surface');
  await expect(title(page)).toHaveValue('Acme person without surface');
  await expect.poll(() => page.evaluate(() => 'sotaiAgent' in window)).toBe(false);
  await expect(page.locator('#sotai-agent-panel, #sotai-agent-stage, [data-agent-panel="tour"]')).toHaveCount(0);
});

test('U12 agent opens A then person opens B: undo collapses only A on screen', async ({ page }) => {
  await enabled(page);
  await call(page, 'sidebar.RowToggled', { id: folderA });
  await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: 'Guides introduction', exact: true })).toBeVisible();
  await row(page, folderB).click();
  await expect(row(page, folderB)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: 'Reference introduction', exact: true })).toBeVisible();
  await key(page, 'Control+Alt+z');
  await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('button', { name: 'Guides introduction', exact: true })).toHaveCount(0);
  await expect(row(page, folderB)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: 'Reference introduction', exact: true })).toBeVisible();
});

// N6 needs an agent step that stays a barrier. Since MR !155 a page icon save is an inverse step (I12 covers it), so the
// saved step here is the header's emoji favorite, which has no inverse (server-inverses-contract.md, Screens).
test('N6 undo names one saved step and keeps the agent emoji favorite', async ({ page }) => {
  await enabled(page);
  await row(page, folderA).click();
  await page.getByRole('button', { name: 'Guides introduction', exact: true }).click();
  await expect(iconButton(page)).toBeVisible();
  await call(page, 'header.IconToggled');
  await expect(picker(page)).toBeVisible();
  const current = (await header(page)).icon;
  const chosen = current?.choices.find(emoji => !current.favorites.includes(emoji));

  if (!chosen) throw new Error('The open picker offers no emoji outside the favorites');
  await call(page, 'header.FavoriteToggled', { emoji: chosen });
  await expect.poll(async () => (await header(page)).icon?.favorites.includes(chosen)).toBe(true);
  await expect.poll(async () => (await hosts(page)).screens.header.undo.done.at(-1)).toBe('barrier:FavoriteToggled');
  await call(page, 'sidebar.RowToggled', { id: folderB });
  await expect(row(page, folderB)).toHaveAttribute('aria-expanded', 'true');
  await key(page, 'Control+Alt+z');
  await expect(row(page, folderB)).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#sotai-agent-announcer')).toContainText("The agent's saved steps stay saved: 1.");
  await page.reload();
  await expect(iconButton(page)).toBeVisible();
  await call(page, 'header.IconToggled');
  await expect(picker(page)).toBeVisible();
  await expect.poll(async () => (await header(page)).icon?.favorites.includes(chosen)).toBe(true);
  // Reset server state for independent reruns.
  await call(page, 'header.FavoriteToggled', { emoji: chosen });
  await expect.poll(async () => (await header(page)).icon?.favorites.includes(chosen)).toBe(false);
});
