import { test, expect, type Browser, type BrowserContext, type Page, type WebSocketRoute } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { type Actor, type HTTP, PASSWORD } from '../onboarding/api.ts';
import type { Stack } from '../onboarding/stack.ts';
import { browserFixture, PrincipalActor } from './browser.steps.ts';

const folder = path.resolve('artifacts/expected-principal-browser');

let stack: Stack, http: HTTP, a: PrincipalActor, b: PrincipalActor, space: string, documentId: string;

const contexts = new Set<BrowserContext>();

test.beforeAll(async () => {
  test.setTimeout(180_000);
  ({ stack, http, a, b, space, documentId } = await browserFixture(folder));
});

test.afterEach(async () => {
  for (const context of contexts) await context.close();
  contexts.clear();
});

test.afterAll(async () => {
  await stack?.close();
});

function cookies(actor: Actor) {
  return actor.cookie.split('; ').map((part) => {
    const i = part.indexOf('=');

    return { name: part.slice(0, i), value: part.slice(i + 1), url: stack.base };
  });
}

async function world(browser: Browser, actor = a) {
  const context = await browser.newContext({ locale: 'en-US' });
  contexts.add(context);
  await context.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
  await context.addCookies(cookies(actor));
  const page = await context.newPage();
  await page.goto(`${stack.base}/s/${space}`);
  await expect(page.getByRole('navigation', { name: 'Page tree' })).toBeVisible();

  return { context, page };
}

async function createFromUI(page: Page) {
  await page.getByRole('button', { name: 'New page at the space root' }).click();
  await page.getByRole('menuitem', { name: 'New page', exact: true }).click();
}

async function ids() {
  const response = await a.json(`/api/spaces/${space}/tree`);

  return JSON.stringify(response);
}

test('EP-02/14/18/22/30 held create meets a replacement cookie, then Reload binds a new document', async ({ browser }) => {
  const { page, context } = await world(browser);
  const before = await ids();
  let attempts = 0;
  let reached = () => {};

  const captured = new Promise<void>((resolve) => {
    reached = resolve;
  });

  let release = () => {};

  const resume = new Promise<void>((resolve) => {
    release = resolve;
  });

  await page.route('**/api/pages', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    attempts++;
    expect(route.request().headers()['x-sotai-expected-principal']).toBe(`user:${a.id}`);
    reached();
    await resume;
    // The actual server receives B's cookie with A's already-captured declaration.
    const response = await route.fetch({ headers: { ...route.request().headers(), cookie: b.cookie } });
    expect(response.status()).toBe(409);
    expect(await response.json()).toMatchObject({ code: 'EXPECTED_PRINCIPAL_MISMATCH', reason: 'mismatch' });
    await route.fulfill({ response });
  });
  const action = createFromUI(page);
  await captured;
  await context.addCookies(cookies(b));
  release();
  await action;
  await expect(page.getByRole('button', { name: 'Reload', exact: true })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Page tree' })).toHaveCount(0);
  expect(attempts).toBe(1);
  expect(await ids()).toBe(before);
  await page.unroute('**/api/pages');
  await page.getByRole('button', { name: 'Reload', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Page tree' })).toBeVisible();
  const write = page.waitForRequest((request) => request.method() === 'POST' && new URL(request.url()).pathname === '/api/pages');
  await createFromUI(page);
  expect((await write).headers()['x-sotai-expected-principal']).toBe(`user:${b.id}`);
});

test('EP-25/28 focus refresh removes the old private subtree before replacement user callbacks can run', async ({ browser }) => {
  const { page, context } = await world(browser);
  const writes: string[] = [];
  page.on('request', (request) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) writes.push(request.url());
  });
  await context.addCookies(cookies(b));
  await page.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByRole('button', { name: 'Reload', exact: true })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Page tree' })).toHaveCount(0);
  expect(writes).toEqual([]);
});

test('EP-06/17/26 expired session ends the old document without mutating the replacement session', async ({ browser }) => {
  const signIn = await http.signIn(a.email);
  const fresh = new PrincipalActor(http, http.cookieOf(signIn.headers), a.email, a.id);
  const { context, page } = await world(browser, fresh);
  const signed = fresh.cookie.split('; ')[0];
  const token = decodeURIComponent(signed.slice(signed.indexOf('=') + 1)).split('.')[0];
  const pool = new Pool({ connectionString: stack.databaseUrl() });

  try {
    await pool.query("UPDATE sessions SET expires_at=now()-interval '1 second' WHERE token=$1", [token]);
  } finally {
    await pool.end();
  }

  await page.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByRole('button', { name: 'Reload', exact: true })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Page tree' })).toHaveCount(0);
  await context.addCookies(cookies(b));
  expect((await b.state()).user?.id).toBe(b.id);
});

test('EP-31 anonymous document can complete its first legitimate sign-in', async ({ browser }) => {
  const context = await browser.newContext();
  contexts.add(context);
  const page = await context.newPage();
  await page.goto(`${stack.base}/login`);
  await page.getByLabel('Email', { exact: true }).fill(a.email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  const signedIn = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/auth/sign-in/email' && response.request().method() === 'POST');
  await page.getByRole('button', { name: /^(Log in|Sign in)$/ }).click();
  expect((await signedIn).status()).toBe(200);
  await page.goto(`${stack.base}/s/${space}`);
  await expect(page.getByRole('navigation', { name: 'Page tree' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload', exact: true })).toHaveCount(0);
});

test('EP-33/34/35 real socket mismatches send no application frames', async ({ browser }) => {
  const { context, page } = await world(browser);
  await context.addCookies(cookies(b));

  for (const endpoint of [`/collab/${documentId}`, '/events']) {
    const result = await page.evaluate(
      async ({ endpoint, original }) =>
        new Promise<{ code: number; reason: string; frames: number }>((resolve, reject) => {
          let frames = 0;
          const url = new URL(endpoint, location.href);
          url.protocol = 'ws:';
          url.searchParams.set('expectedPrincipal', `user:${original}`);
          const ws = new WebSocket(url);

          const timeout = setTimeout(() => {
            ws.close();
            reject(new Error('typed socket close did not arrive'));
          }, 8000);

          ws.onmessage = () => {
            frames++;
          };

          ws.onclose = (event) => {
            clearTimeout(timeout);
            resolve({ code: event.code, reason: event.reason, frames });
          };
        }),
      { endpoint, original: a.id },
    );

    expect(result).toEqual({ code: 4409, reason: 'EXPECTED_PRINCIPAL_MISMATCH', frames: 0 });
  }
});

test('EP-36/37/40 reconnect keeps captured A and stops after typed refusal', async ({ browser }) => {
  const { context, page } = await world(browser);
  await page.goto(`${stack.base}/s/${space}/p/${documentId}`);
  const oldAuth = await a.state();
  await page.route('**/api/auth/state', (route) => route.fulfill({ json: oldAuth }));
  const opened: string[] = [];
  page.on('websocket', (socket) => opened.push(socket.url()));
  await context.setOffline(true);
  await context.addCookies(cookies(b));
  await context.setOffline(false);
  await expect(page.getByRole('button', { name: 'Reload', exact: true })).toBeVisible({ timeout: 20_000 });
  expect(opened.filter((url) => /\/(collab|events)/.test(url)).length).toBeGreaterThan(0);

  for (const url of opened.filter((url) => /\/(collab|events)/.test(url))) expect(new URL(url).searchParams.get('expectedPrincipal')).toBe(`user:${a.id}`);
  const count = opened.length;
  await page.waitForTimeout(5500);
  expect(opened.length).toBe(count);
});

test('EP-46 second tab receives edits through the server, then disconnected tabs cannot exchange edits or awareness', async ({ browser }) => {
  const { context, page } = await world(browser);
  const peer = await context.newPage();

  let connected = true,
    serverFrames = 0;

  const bridges: WebSocketRoute[] = [];
  await context.routeWebSocket('**/collab/**', (client) => {
    const server = client.connectToServer();
    bridges.push(server);
    client.onMessage((message) => {
      if (connected) server.send(message);
    });
    server.onMessage((message) => {
      serverFrames++;

      if (connected) client.send(message);
    });
    server.onClose(() => {});
    client.onClose(() => {
      void server.close();
    });
  });
  const route = `${stack.base}/s/${space}/p/${documentId}`;
  await page.goto(route);
  await peer.goto(route);

  for (const tab of [page, peer]) await tab.getByRole('group', { name: 'Editor mode' }).getByRole('button', { name: 'Source', exact: true }).click();

  const first = page.locator('.cm-content').first(),
    second = peer.locator('.cm-content').first();

  const marker = `Server text ${Date.now()}`;
  await first.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.insertText(`\n${marker}`);
  await expect(second).toContainText(marker);
  await expect(peer.locator('.cm-editor[data-remote-presence="active"]')).toHaveCount(1);
  // Both documents retain working BroadcastChannel support while network delivery stops.
  await expect.poll(() => page.evaluate(() => typeof BroadcastChannel)).toBe('function');
  expect(bridges.length).toBeGreaterThanOrEqual(2);
  expect(serverFrames).toBeGreaterThan(0);
  connected = false;
  await Promise.all(bridges.map((server) => server.close({ code: 1012, reason: 'independent gate disconnect' })));
  const offline = `Offline text ${Date.now()}`;
  await first.click();
  await page.keyboard.insertText(`\n${offline}`);
  await expect(first).toContainText(offline);
  await expect(second).not.toContainText(offline);
  await expect(peer.locator('.cm-editor[data-remote-presence="active"]')).toHaveCount(0, { timeout: 10_000 });
  await first.click();
  await page.keyboard.press('ControlOrMeta+Home');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(500);
  await expect(peer.locator('.cm-editor[data-remote-presence="active"]')).toHaveCount(0);
});
