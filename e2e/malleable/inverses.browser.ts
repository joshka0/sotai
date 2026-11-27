import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { Schema } from 'effect';
import fs from 'node:fs';
import english from '../../web/src/app/i18n/en.json' with { type: 'json' };

const origin = `http://127.0.0.1:${process.env.MALLEABLE_WEB_PORT}`;
const password = 'Acme-browser-fixture-5821!';
const User = Schema.Struct({ user: Schema.Struct({ id: Schema.String }) });
const Id = Schema.Struct({ id: Schema.String });
const Space = Schema.Struct({ slug: Schema.String });
const Seed = Schema.Struct({ handbook: Schema.String, secondSpace: Schema.String, folderA: Schema.String, folderB: Schema.String, adaPrincipal: Schema.String });
const Host = Schema.Struct({
  undo: Schema.Struct({ done: Schema.Array(Schema.String), undone: Schema.Array(Schema.String) }),
  notice: Schema.NullOr(Schema.String),
});
const Hosts = Schema.Struct({
  undo: Schema.Struct({ done: Schema.Array(Schema.String), undone: Schema.Array(Schema.String) }),
  notice: Schema.NullOr(Schema.String),
  screens: Schema.Struct({ header: Host }),
});
const HeaderView = Schema.Struct({ screens: Schema.Struct({ header: Schema.Struct({
  icon: Schema.NullOr(Schema.Struct({ value: Schema.NullOr(Schema.String), choices: Schema.Array(Schema.String) })),
}) }) });
const Stars = Schema.Struct({ pages: Schema.Array(Schema.String) });
const seedFile = `${process.env.MALLEABLE_EVIDENCE}/fixture-${process.env.MALLEABLE_RUN_ID}.json`;
let fixture: typeof Seed.Type;
let adaCookie = '';

async function raw(route: string, method = 'GET', body?: Schema.Json, cookie = '', principal?: string) {
  const headers = new Headers({ Origin: origin });
  if (cookie) headers.set('Cookie', cookie);
  if (principal) headers.set('x-sotai-expected-principal', `user:${principal}`);
  const request: RequestInit = { method, headers };
  if (body !== undefined) {
    headers.set('content-type', 'application/json');
    request.body = JSON.stringify(body);
  }
  const response = await fetch(`${origin}${route}`, request);
  expect(response.ok, `${method} ${route}: ${response.status}`).toBe(true);
  return response;
}

const cookies = (response: Response) => response.headers.getSetCookie().map(item => item.split(';')[0]).join('; ');
async function setCookie(context: BrowserContext, value: string) {
  await context.clearCookies();
  await context.addCookies(value.split('; ').filter(Boolean).map(part => {
    const at = part.indexOf('=');
    return { name: part.slice(0, at), value: part.slice(at + 1), url: origin };
  }));
}

// The existing malleable seed shape lets focused runs and the other browser files share invented users and folders.
test.beforeAll(async () => {
  if (fs.existsSync(seedFile)) {
    fixture = Schema.decodeUnknownSync(Seed)(JSON.parse(fs.readFileSync(seedFile, 'utf8')));
    adaCookie = cookies(await raw('/api/auth/sign-in/email', 'POST', { email: 'ada@acme.example', password }));
    return;
  }
  const admin = cookies(await raw('/api/auth/sign-up/email', 'POST', { email: 'admin@acme.example', name: 'Acme Admin', password }));
  const adminId = Schema.decodeUnknownSync(User)(await (await raw('/api/auth/state', 'GET', undefined, admin)).json()).user.id;
  const invite = async (email: string, name: string, username: string) => {
    const inviteData = Schema.decodeUnknownSync(Schema.Struct({ url: Schema.String }))(
      await (await raw('/api/invites', 'POST', { email, grants: [] }, admin, adminId)).json());
    const token = new URL(inviteData.url).pathname.split('/').pop();
    const cookie = cookies(await raw(`/api/invite/${token}/accept`, 'POST', { email, name, username, password }));
    const principal = Schema.decodeUnknownSync(User)(await (await raw('/api/auth/state', 'GET', undefined, cookie)).json()).user.id;
    return { cookie, principal };
  };
  const ada = await invite('ada@acme.example', 'Ada Example', 'ada');
  adaCookie = ada.cookie;
  const grace = await invite('grace@acme.example', 'Grace Example', 'grace');
  const handbook = Schema.decodeUnknownSync(Space)(await (await raw('/api/spaces', 'POST', { name: 'Acme Handbook' }, admin, adminId)).json()).slug;
  const secondSpace = Schema.decodeUnknownSync(Space)(await (await raw('/api/spaces', 'POST', { name: 'Acme Reference' }, admin, adminId)).json()).slug;
  for (const slug of [handbook, secondSpace]) for (const principal of [ada.principal, grace.principal])
    await raw(`/api/nodes/${slug}/grants/user/${principal}`, 'PUT', { role: 'editor' }, admin, adminId);
  const folders: string[] = [];
  for (const name of ['Guides', 'Reference']) {
    const folder = Schema.decodeUnknownSync(Id)(await (await raw('/api/folders', 'POST', { parent: handbook, name }, admin, adminId)).json()).id;
    folders.push(folder);
    await raw('/api/pages', 'POST', { parent: folder, title: `${name} introduction`, kind: 'doc' }, admin, adminId);
  }
  const [folderA, folderB] = folders;
  if (!folderA || !folderB) throw new Error('The malleable fixture needs two folders');
  fixture = Seed.make({ handbook, secondSpace, folderA, folderB, adaPrincipal: ada.principal });
  fs.writeFileSync(seedFile, JSON.stringify(fixture));
});

test.beforeEach(async ({ context, page }) => {
  await setCookie(context, adaCookie);
  await page.addInitScript(() => {
    localStorage.setItem('sotai:agent-surface', '1');
    localStorage.setItem('sotai:locale', 'en');
  });
});

test.afterEach(async ({ page }) => {
  if (page.isClosed()) return;
  await test.info().attach('final-public-surface', { body: JSON.stringify(await page.evaluate(() => ({
    view: window.sotaiAgent?.view(), host: window.sotaiAgent?.host(),
  })), null, 2), contentType: 'application/json' });
});

const starButton = (page: Page) => page.getByRole('button', { name: english.star.add.replace('{{noun}}', english.star.noun.page), exact: true })
  .or(page.getByRole('button', { name: english.star.remove.replace('{{noun}}', english.star.noun.page), exact: true }));
const iconButton = (page: Page) => page.getByRole('button', { name: english.pageChrome.icon, exact: true });
const live = (page: Page) => page.locator('#sotai-agent-announcer');
const hosts = async (page: Page) => Schema.decodeUnknownSync(Hosts)(await page.evaluate(() => window.sotaiAgent?.host()));
const header = async (page: Page) => Schema.decodeUnknownSync(HeaderView)(await page.evaluate(() => window.sotaiAgent?.view())).screens.header;

async function createPage(title: string) {
  return Schema.decodeUnknownSync(Id)(await (await raw('/api/pages', 'POST', { parent: fixture.folderA, title, kind: 'doc' }, adaCookie, fixture.adaPrincipal)).json()).id;
}
async function open(page: Page, id: string) {
  await page.goto(`/s/${fixture.handbook}/p/${id}`);
  await expect(iconButton(page)).toBeVisible();
  await expect(starButton(page)).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => page.evaluate(() => window.sotaiAgent?.tools().map(tool => tool.name))).toContain('sidebar.ToggledStar');
}
async function call(page: Page, name: string, args: Schema.Json = {}) {
  const answer = await page.evaluate(({ name, args }) => window.sotaiAgent?.call(name, args), { name, args });
  expect(answer, name).toMatchObject({ ok: true });
}
async function key(page: Page, combination: string) {
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
  await page.keyboard.press(combination);
}
const starRoute = (id: string) => `/api/me/stars/page/${id}`;
const saved = (page: Page, route: string) => page.waitForResponse(response => response.url().endsWith(route) && response.request().method() === 'PUT');
async function serverStars() {
  return Schema.decodeUnknownSync(Stars)(await (await raw('/api/me/stars', 'GET', undefined, adaCookie)).json());
}
async function agentStar(page: Page, id: string) {
  const response = saved(page, starRoute(id));
  await call(page, 'sidebar.ToggledStar', { kind: 'page', id });
  expect((await response).ok()).toBe(true);
  await expect(starButton(page)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await hosts(page)).undo.done.at(-1)).toBe('inverse:ToggledStar');
  expect((await serverStars()).pages).toContain(id);
}

test('I11 Cmd-Z removes the agent star and it stays removed after reload', async ({ page }) => {
  const id = await createPage('Inverse star undo');
  await open(page, id);
  await agentStar(page, id);
  const response = saved(page, starRoute(id));
  await key(page, 'Control+z');
  expect((await response).ok()).toBe(true);
  await expect(starButton(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(live(page)).toContainText(english.agentSurface.undo.sent);
  expect((await serverStars()).pages).not.toContain(id);
  await page.reload();
  await expect(starButton(page)).toHaveAttribute('aria-pressed', 'false');
});

test('I12 undo-the-agent restores the previous page icon and keeps it after reload without a kept notice', async ({ page }) => {
  const id = await createPage('Inverse icon undo');
  const previous = '📚';
  await raw(`/api/pages/${id}`, 'PUT', { icon: previous }, adaCookie, fixture.adaPrincipal);
  await open(page, id);
  await expect(iconButton(page)).toHaveText(previous);
  await call(page, 'header.IconToggled');
  const icon = (await header(page)).icon;
  const chosen = icon?.choices.find(emoji => emoji !== previous);
  if (!chosen) throw new Error('The picker offers no icon different from the stored one');
  const save = saved(page, `/api/pages/${id}`);
  await call(page, 'header.IconPicked', { emoji: chosen });
  expect((await save).ok()).toBe(true);
  await expect(iconButton(page)).toHaveText(chosen);
  await expect.poll(async () => (await hosts(page)).screens.header.undo.done.at(-1)).toBe('inverse:IconPicked');
  const restore = saved(page, `/api/pages/${id}`);
  await key(page, 'Control+Alt+z');
  expect((await restore).ok()).toBe(true);
  await expect(iconButton(page)).toHaveText(previous);
  await expect(live(page)).toHaveText(english.agentSurface.undo.agentUndone_other.replace('{{count}}', '2'));
  expect((await hosts(page)).screens.header.notice).toBe('agentSurface.undo.agentUndone');
  await expect.poll(async () => (await hosts(page)).screens.header.undo.done).toEqual([]);
  await page.reload();
  await expect(iconButton(page)).toHaveText(previous);
});

test('I13 observed external star changes conflict; unobserved changes stay unstarred after undo and reload', async ({ page }) => {
  const unseen = await createPage('Inverse unseen star change');
  const observed = await createPage('Inverse observed star change');
  const otherCookie = cookies(await raw('/api/auth/sign-in/email', 'POST', { email: 'ada@acme.example', password }));
  const externalUnstar = async (id: string) => {
    const other = Schema.decodeUnknownSync(Stars)(await (await raw(starRoute(id), 'PUT', { starred: false }, otherCookie, fixture.adaPrincipal)).json());
    expect(other.pages).not.toContain(id);
  };

  await test.step('b: before the page sees the external write, undo still leaves the persisted star off', async () => {
    await open(page, unseen);
    await agentStar(page, unseen);
    await externalUnstar(unseen);
    await expect(starButton(page)).toHaveAttribute('aria-pressed', 'true');
    await key(page, 'Control+z');
    await expect(starButton(page)).toHaveAttribute('aria-pressed', 'false');
    await page.reload();
    await expect(starButton(page)).toHaveAttribute('aria-pressed', 'false');
    expect((await serverStars()).pages).not.toContain(unseen);
  });

  await test.step('a: a real sidebar star reply refreshes the external change without losing undo history', async () => {
    await open(page, observed);
    await agentStar(page, observed);
    await externalUnstar(observed);
    await expect(starButton(page)).toHaveAttribute('aria-pressed', 'true');

    // The sidebar space star is a person control with an inverse; its reply refreshes the complete star lists.
    const spaceStar = page.getByRole('button', { name: english.star.add.replace('{{noun}}', english.star.noun.space), exact: true })
      .or(page.getByRole('button', { name: english.star.remove.replace('{{noun}}', english.star.noun.space), exact: true }));
    await expect(spaceStar).toHaveAttribute('aria-pressed', 'false');
    const refresh = saved(page, `/api/me/stars/space/${fixture.handbook}`);
    await spaceStar.click();
    expect((await refresh).ok()).toBe(true);
    await expect(spaceStar).toHaveAttribute('aria-pressed', 'true');
    await expect(starButton(page)).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(async () => (await hosts(page)).undo.done).toEqual(['inverse:ToggledStar', 'inverse:ToggledStar']);

    const writes: string[] = [];
    page.on('request', request => {
      if (request.url().endsWith(starRoute(observed)) && request.method() === 'PUT') writes.push(request.postData() ?? '');
    });
    const undoPerson = saved(page, `/api/me/stars/space/${fixture.handbook}`);
    await key(page, 'Control+z');
    expect((await undoPerson).ok()).toBe(true);
    await expect(spaceStar).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(async () => (await hosts(page)).undo.done).toEqual(['inverse:ToggledStar']);
    await key(page, 'Control+z');
    await expect(live(page)).toContainText(english.agentSurface.undo.conflict);
    await expect(starButton(page)).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(async () => (await hosts(page)).undo.done).toEqual([]);
    expect((await serverStars()).pages).not.toContain(observed);
    expect(writes, 'an observed conflict sends no inverse server write').toEqual([]);
    await page.reload();
    await expect(starButton(page)).toHaveAttribute('aria-pressed', 'false');
  });
});
