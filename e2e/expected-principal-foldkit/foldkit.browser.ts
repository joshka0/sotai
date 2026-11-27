import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { z } from 'zod';
import JSZip from 'jszip';
import { Client } from 'pg';
import type { Input } from '../../web/src/app/fk/expectedPrincipal.browser.fixture';

const user = z.object({ user: z.object({ id: z.string() }) });

const object = z.record(z.string(), z.unknown());

const password = 'Independent-fixture-5821!';

let input: Input;

let cookieA = '';

let cookieB = '';

const origin = `http://127.0.0.1:${process.env.FOLDKIT_TEST_PORT ?? 24871}`;

async function raw(route: string, method = 'GET', body?: unknown, cookie = '', expected?: string) {
  return fetch(`${origin}${route}`, {
    method,
    headers: {
      Origin: origin,
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(expected ? { 'x-sotai-expected-principal': `user:${expected}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

async function importJobIds(): Promise<string[]> {
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL to the acceptance PostgreSQL database');
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  try {
    return (await client.query<{ id: string }>('SELECT id FROM import_jobs ORDER BY id')).rows.map((row) => row.id);
  } finally {
    await client.end();
  }
}

function cookie(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
}

async function login(email: string): Promise<string> {
  const response = await raw('/api/auth/sign-in/email', 'POST', { email, password });
  expect(response.status).toBe(200);

  return cookie(response);
}

async function setCookie(context: BrowserContext, value: string): Promise<void> {
  await context.clearCookies();
  await context.addCookies(
    value
      .split('; ')
      .filter(Boolean)
      .map((part) => {
        const at = part.indexOf('=');

        return { name: part.slice(0, at), value: part.slice(at + 1), url: origin };
      }),
  );
}

async function driver(page: Page, name: string, extra?: string | boolean) {
  return page.evaluate(
    async ({ name, input, extra }) => {
      const url = '/src/app/fk/expectedPrincipal.browser.fixture.ts';
      const fixture = await import(/* @vite-ignore */ url);

      return fixture[name](input, extra);
    },
    { name, input, extra },
  );
}

test.beforeAll(async () => {
  const first = await raw('/api/auth/sign-up/email', 'POST', { email: 'admin@example.com', name: 'Fixture admin', password });
  cookieA = first.ok ? cookie(first) : await login('admin@example.com');
  const a = user.parse(await (await raw('/api/auth/state', 'GET', undefined, cookieA)).json()).user.id;

  const users = z
    .object({ users: z.array(z.object({ id: z.string(), email: z.string() })) })
    .parse(await (await raw('/api/users', 'GET', undefined, cookieA)).json());

  let b = users.users.find((item) => item.email === 'reader@example.com')?.id;

  if (!b) {
    const invited = object.parse(await (await raw('/api/invites', 'POST', { email: 'reader@example.com', grants: [] }, cookieA, a)).json());
    const token = new URL(z.string().parse(invited.url)).pathname.split('/').pop();
    const accepted = await raw(`/api/invite/${token}/accept`, 'POST', { email: 'reader@example.com', name: 'Fixture reader', username: 'reader', password });
    expect(accepted.ok).toBe(true);
    cookieB = cookie(accepted);
    b = user.parse(await (await raw('/api/auth/state', 'GET', undefined, cookieB)).json()).user.id;
  } else cookieB = await login('reader@example.com');
  const space = z.object({ slug: z.string() }).parse(await (await raw('/api/spaces', 'POST', { name: `Independent ${Date.now()}` }, cookieA, a)).json()).slug;
  expect((await raw(`/api/nodes/${space}/grants/user/${b}`, 'PUT', { role: 'editor' }, cookieA, a)).ok).toBe(true);

  const page = z
    .object({ id: z.string() })
    .parse(await (await raw('/api/pages', 'POST', { space, parentPath: '', title: 'Fixture document', kind: 'doc' }, cookieA, a)).json()).id;

  input = { a, b, space, page };
});

test.beforeEach(async ({ page, context }) => {
  cookieA = await login('admin@example.com');
  cookieB = await login('reader@example.com');
  await setCookie(context, cookieA);
  await page.goto('/test-shell');
});

test('F01 installed Foldkit root owns principal admission', async ({ page }) => {
  test.setTimeout(180_000);
  await driver(page, 'F01');
});

test('F02 cookie B cannot replace a captured A declaration', async ({ page, context }) => {
  await setCookie(context, cookieB);
  let expected: string | undefined;
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/pages')) expected = request.headers()['x-sotai-expected-principal'];
  });
  await driver(page, 'F02');
  expect(expected).toBe(`user:${input.a}`);
});

test('F03 late 401 and typed 409 cannot retire same-user or different-user replacement', async ({ page }) => {
  await driver(page, 'F03');
});

test('F04 retirement closes admission before observers and late writes', async ({ page }) => {
  await driver(page, 'F04');
});

test('F05 real collab reconnect retains A and stale close cannot retire B', async ({ page, context }) => {
  const urls: string[] = [];
  page.on('websocket', (socket) => {
    if (socket.url().includes('/collab')) urls.push(socket.url());
  });
  await driver(page, 'openProvider');
  await setCookie(context, cookieB);
  await driver(page, 'reconnectProvider');
  await expect.poll(() => driver(page, 'providerState')).toMatchObject({ current: null, connected: false, shouldConnect: false });
  expect(urls.length).toBeGreaterThanOrEqual(2);
  expect(urls.every((url) => new URL(url).searchParams.get('expectedPrincipal') === `user:${input.a}`)).toBe(true);
  await driver(page, 'replaceProviderOwner');
  await driver(page, 'lateProviderRefusal');
});

test('F06 disconnected tabs cannot exchange Yjs edits or awareness over BroadcastChannel', async ({ page, context }) => {
  const peer = await context.newPage();
  await peer.goto('/test-shell');
  await driver(page, 'openDisconnectedPeer');
  await driver(peer, 'openDisconnectedPeer');
  await driver(page, 'editPeer');
  // A separate real channel provides a task barrier for the browser message queue.
  await peer.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const a = new BroadcastChannel('acceptance-barrier');
        const b = new BroadcastChannel('acceptance-barrier');
        b.onmessage = () => {
          a.close();
          b.close();
          resolve();
        };

        a.postMessage('barrier');
      }),
  );
  expect(await driver(peer, 'peerState')).toEqual({ text: '', peers: 1, bcconnected: false });
});

test('F07 events reconnect keeps its URL and typed 4409 closes only captured generation', async ({ page, context }) => {
  await driver(page, 'openEvents');
  await setCookie(context, cookieB);
  await driver(page, 'reconnectEvents');
  await expect.poll(() => driver(page, 'eventState'), { timeout: 10_000 }).toMatchObject({ stamp: null });
  const state = await driver(page, 'eventState');
  expect(state.urls.length).toBe(2);
  expect(state.urls[0]).toBe(state.urls[1]);
  await driver(page, 'replaceProviderOwner');
  await driver(page, 'closeEvents');
  expect(await driver(page, 'identity')).toMatchObject({ id: input.b, stamp: { generation: 2 } });
  await setCookie(context, cookieA);
  await page.reload();
  await driver(page, 'openEvents');
  await driver(page, 'replaceProviderOwner');
  await driver(page, 'lateEventsRefusal');
});

test('F08 private UI withdraws while release is pending or failed and admits B only after retry', async ({ page, context }) => {
  await driver(page, 'boot');
  await expect(page.locator('#sidebar-space-menu-trigger')).toBeVisible();
  await driver(page, 'holdRelease');
  await setCookie(context, cookieB);
  await driver(page, 'retireRoot');
  await expect.poll(async () => (await driver(page, 'identity')).stamp).toBeNull();
  await expect(page.locator('#sidebar-space-menu-trigger')).toHaveCount(0);
  await driver(page, 'settleRelease', true);
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeVisible();
  expect((await driver(page, 'identity')).stamp).toBeNull();
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect.poll(async () => (await driver(page, 'identity')).id).toBe(input.b);
  expect((await driver(page, 'identity')).stamp).not.toBeNull();
});

test('F09 sign-out declares the retired old owner and cannot sign out replacement B', async ({ page, context }) => {
  const declarations: (string | undefined)[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/auth/sign-out')) declarations.push(request.headers()['x-sotai-expected-principal']);
  });
  await setCookie(context, cookieB);
  expect(await driver(page, 'F09')).toBe('ExpectedPrincipalError');
  expect(user.parse(await (await raw('/api/auth/state', 'GET', undefined, cookieB)).json()).user.id).toBe(input.b);
  await setCookie(context, cookieA);
  expect(await driver(page, 'F09')).toBe('success');
  expect(declarations).toEqual([`user:${input.a}`, `user:${input.a}`]);
});

for (const [id, name] of [
  ['F10', 'offline creation captures owner before metadata await and allocates owner-only paths'],
  ['F11', 'late dirty close preserves both owner-qualified dirty records'],
  ['F12', 'real metadata v2 preserves unowned v1 rows and stores owner tuples'],
  ['F14', 'Yjs asynchronous destroy load copy and clear use immutable owner namespaces'],
  ['F15', 'volatile recovery decodes only current-owner tuples and acknowledges owner keys'],
] as const)
  test(`${id} ${name}`, async ({ page }) => {
    await driver(page, id);
  });

test('F13 failed and blocked real IndexedDB upgrades preserve v1 and refuse late open', async ({ page, browser }) => {
  await driver(page, 'F13');
  const other = await browser.newContext();

  try {
    const fresh = await other.newPage();
    await fresh.goto(`${origin}/test-shell`);
    await driver(fresh, 'F13Aborted');
  } finally {
    await other.close();
  }
});

test('F16 retained recovery checks real cookie identity before allocation and sends explicit owner', async ({ page, context }) => {
  const id = await driver(page, 'prepareRecovery');
  const allocations: string[] = [];
  const sockets: string[] = [];
  page.on('websocket', (socket) => {
    if (socket.url().includes('/collab')) sockets.push(socket.url());
  });
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/pages')) allocations.push(request.headers()['x-sotai-expected-principal']);
  });
  await setCookie(context, cookieB);
  expect(await driver(page, 'recover', id)).toBe('Error');
  expect(allocations).toEqual([]);
  expect(sockets).toEqual([]);
  await setCookie(context, cookieA);
  expect(await driver(page, 'recover', id)).toBe('success');
  expect(allocations).toEqual([`user:${input.a}`]);
  expect(sockets.length).toBeGreaterThan(0);
  expect(sockets.every((url) => new URL(url).searchParams.get('expectedPrincipal') === `user:${input.a}`)).toBe(true);
});

test('F17 foreign and legacy retained work shows counts without titles or sync actions', async ({ page, context }) => {
  await driver(page, 'prepareRetained');
  await setCookie(context, cookieB);
  await page.reload();
  await driver(page, 'boot');
  const trigger = page.locator('[data-connectivity]');
  await expect(trigger).toBeVisible();
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Waiting to sync' });
  await expect(dialog).toBeVisible();
  await expect(dialog).not.toContainText('FOREIGN SECRET TITLE');
  await expect(dialog).not.toContainText('LEGACY SECRET TEXT');
  await expect(dialog).not.toContainText('UNOWNED SECRET TITLE');
  await expect(dialog.getByRole('status')).toHaveCount(3);
  expect(await driver(page, 'retainedCounts')).toMatchObject({ foreign: 1, unowned: 1, legacy: 1 });
  await expect(dialog.getByRole('button', { name: /Retry|Discard|Sync/i })).toHaveCount(0);
});

test('F18 focus refresh retires A and blocks B until real release completes', async ({ page, context }) => {
  await driver(page, 'F18');
  // Keep auxiliary sockets quiet so only the HTTP focus refresh can detect B.
  await page.routeWebSocket(/\/(?:collab\/|events(?:\?|$))/, () => {});
  await driver(page, 'boot');
  await page.waitForLoadState('networkidle');
  const old = (await driver(page, 'identity')).stamp;
  await driver(page, 'holdRelease');
  await setCookie(context, cookieB);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect.poll(async () => (await driver(page, 'identity')).stamp).toBeNull();
  expect((await driver(page, 'identity')).id).toBe(input.a);
  await driver(page, 'settleRelease', false);
  await expect.poll(async () => (await driver(page, 'identity')).id).toBe(input.b);
  expect((await driver(page, 'identity')).stamp).not.toEqual(old);
});

test('F19 known refusal differs from unknown write and retains offline recovery copy', async ({ page }) => {
  await driver(page, 'F19');
});

test('F20 HTTP and socket mismatch refuse before page allocation or application frames', async ({ page, context }) => {
  const before = await (await raw(`/api/spaces/${input.space}/tree`, 'GET', undefined, cookieA)).text();
  const refused = await raw('/api/pages', 'POST', { space: input.space, parentPath: '', title: 'Must not allocate', kind: 'doc' }, cookieB, input.a);
  expect(refused.status).toBe(409);
  expect(await refused.json()).toMatchObject({ code: 'EXPECTED_PRINCIPAL_MISMATCH', reason: 'mismatch' });
  expect(await (await raw(`/api/spaces/${input.space}/tree`, 'GET', undefined, cookieA)).text()).toBe(before);
  await setCookie(context, cookieB);

  const answers = await page.evaluate(async ({ a, page }) => {
    const results = [];

    for (const path of [`/collab/${page}`, '/events']) {
      results.push(
        await new Promise<{ code: number; frames: number }>((resolve, reject) => {
          const socket = new WebSocket(`ws://${location.host}${path}?expectedPrincipal=${encodeURIComponent(`user:${a}`)}`);
          let frames = 0;

          const timeout = setTimeout(() => {
            socket.close();
            reject(new Error('Mismatch socket did not close'));
          }, 5000);

          socket.onmessage = () => frames++;
          socket.onclose = (event) => {
            clearTimeout(timeout);
            resolve({ code: event.code, frames });
          };
        }),
      );
    }

    return results;
  }, input);

  expect(answers).toEqual([
    { code: 4409, frames: 0 },
    { code: 4409, frames: 0 },
  ]);
});

test('F21 native Markdown import declares its owner and suppresses refused or retired results', async ({ page, context }) => {
  test.setTimeout(180_000);
  const archive = new JSZip();
  archive.file('index.md', '# Independent import\n\nFixture text.\n');
  const zip = { name: 'notes.zip', mimeType: 'application/zip', buffer: await archive.generateAsync({ type: 'nodebuffer' }) };

  const openImport = async () => {
    await page.goto('/test-shell');
    await page.evaluate((space) => history.replaceState(null, '', `/s/${space}`), input.space);
    await driver(page, 'boot');
    await page.locator('#sidebar-space-menu-trigger').click();
    await page.getByRole('menuitem', { name: 'Import Markdown', exact: true }).click();
    await page.locator('#sidebar-import-zip').setInputFiles(zip);
    await expect(page.getByRole('button', { name: 'Import', exact: true })).toBeEnabled();
  };

  await openImport();
  const accepted = page.waitForResponse((response) => response.url().endsWith('/api/import/markdown') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  const result = await accepted;
  expect(result.request().headers()['x-sotai-expected-principal']).toBe(`user:${input.a}`);
  expect(result.status()).toBe(201);
  await expect(page).toHaveURL(/\/import\//);
  await openImport();
  const jobsBeforeRefusal = await importJobIds();
  await setCookie(context, cookieB);
  const refused = page.waitForResponse((response) => response.url().endsWith('/api/import/markdown') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  const refusal = await refused;
  expect(refusal.status()).toBe(409);
  expect(await refusal.json()).toMatchObject({ code: 'EXPECTED_PRINCIPAL_MISMATCH', reason: 'mismatch' });
  expect(await importJobIds()).toEqual(jobsBeforeRefusal);
  await expect.poll(async () => (await driver(page, 'identity')).id).toBe(input.b);
  expect(new URL(page.url()).pathname).not.toMatch(/^\/import\//);
  await setCookie(context, cookieA);
  await openImport();
  let resume = () => {};

  const held = new Promise<void>((resolve) => {
    resume = resolve;
  });

  let arrived = () => {};

  const reached = new Promise<void>((resolve) => {
    arrived = resolve;
  });

  await page.route('**/api/import/markdown', async (route) => {
    arrived();
    await held;
    await route.fulfill({ status: 201, contentType: 'application/json', body: '{"id":"stale-import-job"}' }).catch(() => {});
  });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await reached;
  await setCookie(context, cookieB);
  await driver(page, 'retireRoot');
  resume();
  await expect.poll(async () => (await driver(page, 'identity')).id).toBe(input.b);
  expect(new URL(page.url()).pathname).not.toBe('/import/stale-import-job');
});
