import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { type Schema } from 'effect';
import { z } from 'zod';
import fs from 'node:fs';
import english from '../../web/src/app/i18n/en.json' with { type: 'json' };

const origin = `http://127.0.0.1:${process.env.MALLEABLE_WEB_PORT}`;

const password = 'Acme-browser-fixture-5821!';

const user = z.object({ user: z.object({ id: z.string() }) });

const id = z.object({ id: z.string() });

const space = z.object({ slug: z.string() });

let adaCookie = '';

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
    adaCookie = cookies(await raw('/api/auth/sign-in/email', 'POST', { email: 'ada@acme.example', password }));

    return;
  }

  const adminCookie = cookies(await raw('/api/auth/sign-up/email', 'POST', { email: 'admin@acme.example', name: 'Acme Admin', password }));
  const adminId = user.parse(await (await raw('/api/auth/state', 'GET', undefined, adminCookie)).json()).user.id;

  const invite = async (email: string, name: string, username: string) => {
    const data = z.object({ url: z.string() }).parse(await (await raw('/api/invites', 'POST', { email, grants: [] }, adminCookie, adminId)).json());
    const token = new URL(data.url).pathname.split('/').pop();
    const cookie = cookies(await raw(`/api/invite/${token}/accept`, 'POST', { email, name, username, password }));
    const principal = user.parse(await (await raw('/api/auth/state', 'GET', undefined, cookie)).json()).user.id;

    return { cookie, principal };
  };

  const ada = await invite('ada@acme.example', 'Ada Example', 'ada'); adaCookie = ada.cookie; adaPrincipal = ada.principal;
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

test('A1 flag off leaves the agent surface absent and the page owns Cmd-Z', async ({ page }) => {
  await open(page, false);
  await expect.poll(() => page.evaluate(() => 'sotaiAgent' in window)).toBe(false);
  await expect(page.locator('#sotai-agent-panel, #sotai-agent-stage, [data-agent-panel="tour"]')).toHaveCount(0);
  await row(page, folderA).click();
  await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'true');
  await page.locator('body').click({ position: { x: 1350, y: 950 } });
  await page.evaluate(() => window.addEventListener('keydown', event => {
    if (event.key.toLowerCase() === 'z') queueMicrotask(() => document.body.setAttribute('data-gate-key-prevented', String(event.defaultPrevented)));
  }));
  await page.keyboard.press('Control+z');
  await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('body')).toHaveAttribute('data-gate-key-prevented', 'false');
});

type TourInput = { question: string; steps: { tool: string; args?: Schema.Json; say: string }[] };

declare global {
  interface Window {
    __gateAnnouncements?: string[];
    sotaiAgent?: {
      tools: () => { name: string }[];
      view: () => Schema.Json;
      call: (name: string, args?: Schema.Json) => Promise<Schema.Json>;
      host: () => Schema.Json;
      checkTour: (input: TourInput) => Schema.Json;
      proposeTour: (input: TourInput) => Schema.Json;
    };
  }
}

const hostSchema = z.object({
  messages: z.array(z.object({ index: z.number(), origin: z.enum(['person', 'agent', 'system']), tag: z.string(), kept: z.boolean(), effects: z.array(z.string()) })),
  undo: z.object({ done: z.array(z.string()), undone: z.array(z.string()) }),
  tour: z.object({ at: z.number(), status: z.enum(['running', 'done', 'cancelled']), steps: z.number() }).nullable(),
  stage: z.object({ form: z.string(), fields: z.array(z.string()), secrets: z.array(z.string()) }).nullable(),
  notice: z.string().nullable(),
});

async function host(page: Page) { return hostSchema.parse(await page.evaluate(() => window.sotaiAgent?.host())); }

async function call(page: Page, name: string, args: Schema.Json = {}) {
  const result = await page.evaluate(({ name, args }) => window.sotaiAgent?.call(name, args), { name, args });
  expect(z.object({ ok: z.boolean() }).parse(result).ok, name).toBe(true);

  return result;
}

async function enabled(page: Page) {
  await open(page);
  await expect.poll(() => page.evaluate(() => window.sotaiAgent?.host instanceof Function)).toBe(true);
}

async function blur(page: Page) { await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); }); }

async function undo(page: Page, redo = false) { await blur(page); await page.keyboard.press(redo ? 'Control+Shift+z' : 'Control+z'); }

const item = (page: Page, key: string) => page.locator(`[data-msg='sidebar.PickedItem:{"item":"${key}"}']`);

async function importForm(page: Page) {
  await page.locator('#sidebar-user-menu-trigger').click();
  await item(page, 'user:import').click();
  await expect(page.locator('#sidebar-confluence-token')).toBeVisible();
  await page.getByRole('button', { name: english.import.target.new, exact: true }).click();
}

const bait = { pageUrl: 'https://acme.example/wiki/spaces/DOCS/pages/123/Guide', email: 'ada@acme.example', name: 'Acme Imported Notes', token: 'acme-invented-browser-token-5821' };

async function fillForm(page: Page) {
  await call(page, 'sidebar.EditedConfluenceField', { field: 'pageUrl', value: bait.pageUrl });
  await call(page, 'sidebar.PickedAuthKind', { kind: 'basic' });
  await call(page, 'sidebar.EditedConfluenceField', { field: 'email', value: bait.email });
  await call(page, 'sidebar.EditedConfluenceField', { field: 'newSpaceName', value: bait.name });

  return call(page, 'sidebar.FillConfluenceToken', { value: bait.token });
}

const live = (page: Page) => page.locator('#sotai-agent-announcer');

async function expectPolite(page: Page, text: string | RegExp) {
  await expect(live(page)).toHaveAttribute('role', 'status');
  await expect(live(page)).toHaveAttribute('aria-live', 'polite');
  await expect(live(page)).toContainText(text);
}

async function watchAnnouncements(page: Page) {
  await page.evaluate(() => {
    window.__gateAnnouncements = [];
    new MutationObserver(records => {
      const region = document.getElementById('sotai-agent-announcer');

      if (!region) return;

      const changed = records.some(record => region === record.target || region.contains(record.target)
        || [...record.addedNodes].some(node => node === region || node.contains(region)));

      if (changed) window.__gateAnnouncements?.push(region.textContent ?? '');
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  });
}

test('A2 the log labels person, agent and tree data origins', async ({ page }) => {
  await enabled(page);
  await row(page, folderA).click();
  await expect.poll(async () => (await host(page)).messages.filter(entry => entry.tag === 'RowToggled').map(entry => entry.origin)).toEqual(['person']);
  const lastPerson = Math.max(...(await host(page)).messages.map(entry => entry.index));
  await call(page, 'sidebar.RowToggled', { id: folderB });
  await expect.poll(async () => (await host(page)).messages.filter(entry => entry.tag === 'RowToggled' && entry.index > lastPerson).map(entry => entry.origin)).toEqual(['agent']);
  expect((await host(page)).messages.some(entry => entry.tag === 'GotTree' && entry.origin === 'system')).toBe(true);
});

test('A3 Cmd-Z collapses the person expansion and Cmd-Shift-Z restores it', async ({ page }) => {
  await enabled(page);
  await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'false');
  await row(page, folderA).click();
  await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'true');
  await undo(page);
  await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'false');
  await undo(page, true);
  await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'true');
});

test('A4 rename and import text fields retain native Cmd-Z', async ({ page }) => {
  await enabled(page);
  await row(page, folderA).click();
  await page.locator('[data-tree-page-id]').filter({ has: page.getByRole('button', { name: 'Guides introduction', exact: true }) }).getByRole('button', { name: 'More actions', exact: true }).click();
  await item(page, 'row:rename').click();
  const rename = page.locator('#sidebar-rename-input');
  await expect(rename).toBeVisible();
  await rename.press('End'); await rename.pressSequentially(' changed');
  const renameValue = await rename.inputValue();
  const renameUndo = (await host(page)).undo;
  await rename.press('Control+z');
  await expect(rename).not.toHaveValue(renameValue);
  expect((await host(page)).undo).toEqual(renameUndo);
  await rename.press('Escape');
  await importForm(page);
  const url = page.getByLabel(english.import.pageUrl, { exact: true });
  await url.pressSequentially(bait.pageUrl);
  const formUndo = (await host(page)).undo;
  await url.press('Control+z');
  await expect(url).not.toHaveValue(bait.pageUrl);
  expect((await host(page)).undo).toEqual(formUndo);
});

// A5 follows the server-inverse contract (MR !155, server-inverses-contract.md): a star of a space in the list is an
// `inverse` step. The barrier notice stays covered by the settings Save barrier in screens.browser.ts.
test('A5 Cmd-Z sends the inverse of a person star and Cmd-Shift-Z stars again', async ({ page }) => {
  await enabled(page);
  const button = page.locator(`[data-msg='sidebar.ToggledStar:{"id":"${handbook}","kind":"space"}']`).first();
  const starred = async () => z.object({ starred: z.object({ spaceStarred: z.boolean() }) })
    .parse(await page.evaluate(() => window.sotaiAgent?.view())).starred.spaceStarred;
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await host(page)).undo.done.at(-1)).toBe('inverse:ToggledStar');
  await undo(page);
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expectPolite(page, english.agentSurface.undo.sent);
  await expect.poll(starred).toBe(false);
  await undo(page, true);
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(starred).toBe(true);
  // Reset server state through the person control for independent reruns.
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
});

test('A6 undo the agent preserves the person expansion and closes the agent expansion', async ({ page }) => {
  await enabled(page);
  await row(page, folderA).click();
  await call(page, 'sidebar.RowToggled', { id: folderB });
  await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'true');
  await expect(row(page, folderB)).toHaveAttribute('aria-expanded', 'true');
  await page.locator('[data-agent-action="undoAgent"]').click();
  await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'true');
  await expect(row(page, folderB)).toHaveAttribute('aria-expanded', 'false');
});

test('A7 proposed tours ring controls and advance only on person clicks; refused plans stay hidden', async ({ page }) => {
  await enabled(page);
  const refused: TourInput = { question: 'Show a hidden reply', steps: [{ tool: 'sidebar.GotTree', say: 'Inject a reply.' }] };
  expect(z.object({ ok: z.boolean() }).parse(await page.evaluate(input => window.sotaiAgent?.proposeTour(input), refused)).ok).toBe(false);
  await expect(page.locator('[data-agent-panel="tour"]')).toHaveCount(0);
  const plan: TourInput = { question: 'How do I open both folders?', steps: [folderA, folderB].map(id => ({ tool: 'sidebar.RowToggled', args: { id }, say: `Expand ${id === folderA ? 'Guides' : 'Reference'}.` })) };
  expect(z.object({ ok: z.boolean() }).parse(await page.evaluate(input => window.sotaiAgent?.proposeTour(input), plan)).ok).toBe(true);
  await expect(page.locator('[data-agent-panel="tour"]')).toContainText('Expand Guides.');
  await expectPolite(page, /tour|step/i);
  const selector = await page.evaluate(() => [...document.querySelectorAll('style')].map(node => node.textContent ?? '').find(text => text.includes('sotai-tour-pulse'))?.trim().split(' {')[0].trim());
  expect(selector).toBeTruthy();

  if (!selector) throw new Error('No tour ring selector');
  await expect(page.locator(selector)).toHaveAttribute('data-msg', `sidebar.RowToggled:{"id":"${folderA}"}`);
  // An agent can do the same step, but cannot move the tour.
  await call(page, 'sidebar.RowToggled', { id: folderA });
  expect((await host(page)).tour).toMatchObject({ at: 0, status: 'running' });
  await call(page, 'sidebar.RowToggled', { id: folderA });
  await page.locator(selector).click();
  await expect.poll(async () => (await host(page)).tour?.at).toBe(1);
  await expect(page.locator('[data-agent-panel="tour"]')).toContainText('Expand Reference.');
  await row(page, folderB).click();
  await expect.poll(async () => (await host(page)).tour?.status).toBe('done');
  await expectPolite(page, english.agentSurface.tour.finished);
});

test('A8 the agent fills five visible fields as a stage and cannot submit', async ({ page }) => {
  await enabled(page); await importForm(page);
  const submissions: string[] = [];
  page.on('request', request => { if (request.method() === 'POST' && /confluence.*import|import.*confluence/i.test(request.url())) submissions.push(request.url()); });
  await fillForm(page);
  await expect(page.getByLabel(english.import.pageUrl, { exact: true })).toHaveValue(bait.pageUrl);
  await expect(page.getByLabel(english.import.email, { exact: true })).toHaveValue(bait.email);
  await expect(page.getByLabel(english.import.newSpaceName, { exact: true })).toHaveValue(bait.name);
  await expect(page.locator('#sidebar-confluence-token')).toHaveValue(bait.token);
  await expect(page.locator('#sotai-agent-stage')).toContainText(english.agentSurface.stage.filled_other.replace('{{count}}', '5'));
  expect((await host(page)).stage).toEqual({ form: 'ConfluenceImport', fields: ['pageUrl', 'authKind', 'email', 'newSpaceName'], secrets: ['TypedConfluenceToken'] });
  await expectPolite(page, english.agentSurface.stage.proposed_other.replace('{{count}}', '5'));

  for (const name of ['sidebar.SubmittedConfluenceImport', 'sidebar.SubmittedDialog']) {
    const refusal = await page.evaluate(name => window.sotaiAgent?.call(name, {}), name);
    expect(refusal).toMatchObject({ ok: false, refusal: { code: 'hidden' } });
  }

  expect(await page.evaluate(() => window.sotaiAgent?.tools().map(tool => tool.name))).not.toContain('sidebar.SubmittedConfluenceImport');
  expect(submissions).toEqual([]);
  expect((await host(page)).messages.some(entry => ['SubmittedConfluenceImport', 'SubmittedDialog', 'ConfluenceImportStarted'].includes(entry.tag))).toBe(false);
});

test('A9 Revert restores original fields and empties the agent token', async ({ page }) => {
  await enabled(page); await importForm(page);
  const url = page.getByLabel(english.import.pageUrl, { exact: true });
  const name = page.getByLabel(english.import.newSpaceName, { exact: true });
  const before = { url: await url.inputValue(), name: await name.inputValue() };
  await fillForm(page);
  await page.locator('[data-agent-action="revert"]').click();
  await expect(url).toHaveValue(before.url); await expect(name).toHaveValue(before.name);
  await expect(page.locator('#sidebar-confluence-token')).toHaveValue('');
  await expect(page.locator('#sotai-agent-stage')).toHaveCount(0);
  expect((await host(page)).stage).toBeNull();
});

test('A10 Keep removes the stage and preserves every filled value', async ({ page }) => {
  await enabled(page); await importForm(page); await fillForm(page);
  await page.locator('[data-agent-action="keep"]').click();
  await expect(page.locator('#sotai-agent-stage')).toHaveCount(0);
  await expect(page.getByLabel(english.import.pageUrl, { exact: true })).toHaveValue(bait.pageUrl);
  await expect(page.getByLabel(english.import.email, { exact: true })).toHaveValue(bait.email);
  await expect(page.getByLabel(english.import.newSpaceName, { exact: true })).toHaveValue(bait.name);
  await expect(page.locator('#sidebar-confluence-token')).toHaveValue(bait.token);
  expect((await host(page)).stage).toBeNull();
});

test('A11 read surfaces, tool replies and live announcements never contain the agent token', async ({ page }) => {
  await enabled(page); await importForm(page);
  await watchAnnouncements(page);
  const reply = await fillForm(page);
  await expect(page.locator('#sidebar-confluence-token')).toHaveValue(bait.token);
  const recording = await host(page);
  const view = await page.evaluate(() => window.sotaiAgent?.view());
  expect(view).toMatchObject({ form: { fields: { pageUrl: bait.pageUrl, email: bait.email } } });

  const exposed = JSON.stringify({ reply, host: recording, view,
    announcements: await page.evaluate(() => window.__gateAnnouncements),
    panel: await page.locator('#sotai-agent-panel, #sotai-agent-stage, [aria-live]').allTextContents() });

  expect(exposed).not.toContain(bait.token);

  for (const value of [bait.token, bait.pageUrl, bait.email]) expect(JSON.stringify(recording)).not.toContain(value);
  const filled = recording.messages.filter(entry => ['EditedConfluenceField', 'PickedAuthKind', 'TypedConfluenceToken'].includes(entry.tag));
  expect(filled.map(entry => entry.tag).sort()).toEqual(['EditedConfluenceField', 'EditedConfluenceField', 'EditedConfluenceField', 'PickedAuthKind', 'TypedConfluenceToken']);

  for (const entry of filled) {
    expect(entry.origin, entry.tag).toBe('agent');

    if (entry.tag !== 'TypedConfluenceToken') expect(entry.kept, entry.tag).toBe(false);
  }

  for (const name of ['sidebar.FillConfluenceToken', 'sidebar.NoSuchSecret']) {
    const refused = await page.evaluate(({ name, value }) => window.sotaiAgent?.call(name, { value, extra: true }), { name, value: bait.token });
    expect(refused).toMatchObject({ ok: false });
    expect(JSON.stringify(refused)).not.toContain(bait.token);
  }
});

test('A12 polite live region announces two consecutive Undone notices separately', async ({ page }) => {
  await enabled(page); await row(page, folderA).click(); await row(page, folderB).click();
  await watchAnnouncements(page);
  await undo(page); await expectPolite(page, english.agentSurface.undo.undone);
  const first = z.array(z.string()).parse(await page.evaluate(() => window.__gateAnnouncements)).filter(text => text === english.agentSurface.undo.undone).length;
  expect(first).toBeGreaterThan(0);
  await undo(page); await expectPolite(page, english.agentSurface.undo.undone);
  await expect.poll(async () => z.array(z.string()).parse(await page.evaluate(() => window.__gateAnnouncements)).filter(text => text === english.agentSurface.undo.undone).length).toBeGreaterThan(first);
  await expect(row(page, folderA)).toHaveAttribute('aria-expanded', 'false');
  await expect(row(page, folderB)).toHaveAttribute('aria-expanded', 'false');
});

test('A13 switching space clears the previous undo history and staged form', async ({ page }) => {
  await enabled(page); await row(page, folderA).click();
  expect((await host(page)).undo.done.length).toBeGreaterThan(0);
  await page.locator('#sidebar-switcher-trigger').click();
  await item(page, `go:${secondSpace}`).click();
  await expect(page.locator('#sidebar-switcher-trigger')).toContainText('Acme Reference');
  await expect.poll(async () => (await host(page)).undo).toEqual({ done: [], undone: [] });
  expect((await host(page)).stage).toBeNull();
  // Form target space selection is not app navigation. A real browser history navigation must clear a live stage.
  await importForm(page); await fillForm(page);
  expect((await host(page)).stage).not.toBeNull();
  await page.evaluate(slug => { history.pushState(null, '', `/s/${slug}`); window.dispatchEvent(new PopStateEvent('popstate')); }, handbook);
  await expect(page.locator('#sidebar-switcher-trigger')).toContainText('Acme Handbook');
  await expect.poll(async () => (await host(page)).stage).toBeNull();
  expect((await host(page)).undo).toEqual({ done: [], undone: [] });
});

test('A14 sign-out and same-document sign-in as Grace clears Ada log, undo and stage', async ({ page, context }) => {
  await enabled(page); await call(page, 'sidebar.RowToggled', { id: folderA });
  await importForm(page); await fillForm(page);
  expect((await host(page)).stage).not.toBeNull();
  expect((await host(page)).messages.some(entry => entry.origin === 'agent')).toBe(true);
  const documentStarted = await page.evaluate(() => performance.timeOrigin);
  const signedOut = await context.request.post('/api/auth/sign-out', { headers: { Origin: origin, 'x-sotai-expected-principal': `user:${adaPrincipal}` }, data: {} });
  expect(signedOut.ok()).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible({ timeout: 15_000 });
  await page.getByLabel('Email', { exact: true }).fill('grace@acme.example');
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.locator('#sidebar-user-menu-trigger')).toContainText('Grace Example', { timeout: 15_000 });
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStarted);
  const fresh = await host(page);
  expect(fresh.stage).toBeNull(); expect(fresh.undo).toEqual({ done: [], undone: [] });
  expect(fresh.messages.some(entry => entry.origin === 'agent' || ['RowToggled', 'EditedConfluenceField', 'TypedConfluenceToken'].includes(entry.tag))).toBe(false);
});
