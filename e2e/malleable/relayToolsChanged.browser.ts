import { Schema } from 'effect';
// Browser gate for notifications/tools/list_changed and toolsChanged: T14–T20 of
// /share/effect-folio/malleable/failure-list-jos14-relay-tools-changed.md.
import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { ToolListChangedNotificationSchema } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import english from '../../web/src/app/i18n/en.json' with { type: 'json' };

const root = path.resolve(import.meta.dirname, '../..');

const origin = `http://127.0.0.1:${process.env.MALLEABLE_WEB_PORT}`;

const password = 'Acme-browser-fixture-5821!';

const user = z.object({ user: z.object({ id: z.string() }) });

const id = z.object({ id: z.string() });

const space = z.object({ slug: z.string() });

let adaCookie = '';

let adminCookie = '';

let adaPrincipal = '';

let handbook = '';

let folderA = '';

const seedFile = `${process.env.MALLEABLE_EVIDENCE}/fixture-${process.env.MALLEABLE_RUN_ID}.json`;

const seedSchema = z.object({ handbook: z.string(), secondSpace: z.string(), folderA: z.string(), folderB: z.string(), adaPrincipal: z.string() });

type RawOptions = Readonly<{ method?: string; body?: Schema.Json; cookie?: string; principal?: string }>;

async function raw(route: string, options: RawOptions = {}) {
  const method = options.method ?? 'GET';
  const headers = new Headers({ Origin: origin });
  if (options.cookie) headers.set('Cookie', options.cookie);
  if (options.body) headers.set('content-type', 'application/json');
  if (options.principal) headers.set('x-sotai-expected-principal', `user:${options.principal}`);
  const requestBody = options.body ? { body: JSON.stringify(options.body) } : {};

  const response = await fetch(`${origin}${route}`, {
    method,
    headers,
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
    ({ handbook, folderA, adaPrincipal } = seedSchema.parse(JSON.parse(fs.readFileSync(seedFile, 'utf8'))));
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

  const ada = await invite('ada@acme.example', 'Ada Example', 'ada'); adaCookie = ada.cookie; adaPrincipal = ada.principal;
  const grace = await invite('grace@acme.example', 'Grace Example', 'grace');
  handbook = space.parse(await (await raw('/api/spaces', { method: 'POST', body: { name: 'Acme Handbook' }, cookie: adminCookie, principal: adminId })).json()).slug;
  const secondSpace = space.parse(await (await raw('/api/spaces', { method: 'POST', body: { name: 'Acme Reference' }, cookie: adminCookie, principal: adminId })).json()).slug;

  for (const slug of [handbook, secondSpace]) for (const principal of [ada.principal, grace.principal])
    await raw(`/api/nodes/${slug}/grants/user/${principal}`, { method: 'PUT', body: { role: 'editor' }, cookie: adminCookie, principal: adminId });
  let folderB = '';

  for (const name of ['Guides', 'Reference']) {
    const folder = id.parse(await (await raw('/api/folders', { method: 'POST', body: { parent: handbook, name }, cookie: adminCookie, principal: adminId })).json()).id;

    if (name === 'Guides') folderA = folder; else folderB = folder;
    await raw('/api/pages', { method: 'POST', body: { parent: folder, title: `${name} introduction`, kind: 'doc' }, cookie: adminCookie, principal: adminId });
  }

  fs.writeFileSync(seedFile, JSON.stringify({ handbook, secondSpace, folderA, folderB, adaPrincipal: ada.principal }));
});

test.beforeEach(async ({ context }) => {
  await setCookie(context, adaCookie);
});

test.afterEach(async () => {
  for (const relay of relays.splice(0)) await relay.stop();
});

const addressSchema = z.object({ port: z.number() });

const freePort = () => new Promise<number>((resolve, reject) => {
  const server = net.createServer(); server.once('error', reject);
  server.listen(0, '127.0.0.1', () => {
    const parsed = addressSchema.safeParse(server.address());
    server.close(() => parsed.success ? resolve(parsed.data.port) : reject(new Error('no port')));
  });
});

type Relay = Readonly<{
  port: number;
  token: string;
  setting: string;
  client: Client;
  notifications: () => number;
  waitForNotifications: (targetCount: number, timeoutMs?: number) => Promise<number>;
  stop: () => Promise<void>;
}>;

const relays: Relay[] = [];

async function startRelay(port?: number, token?: string, onNotify?: (client: Client) => Promise<void> | void): Promise<Relay> {
  const chosenPort = port ?? await freePort();
  const chosenToken = token ?? randomBytes(12).toString('hex');

  const transport = new StdioClientTransport({
    command: path.join(root, 'node_modules/.bin/tsx'), args: ['scripts/agent-relay.ts', '--port', String(chosenPort), '--token', chosenToken],
    cwd: root, stderr: 'pipe',
  });

  let stderr = '';

  const listening = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`relay did not start: ${stderr}`)), 20_000);
    transport.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');

      if (stderr.includes('agent-surface=1')) { clearTimeout(timer); resolve(); }
    });
  });

  const client = new Client({ name: 'relay-tools-changed-browser-gate', version: '0.0.0' });
  let count = 0;
  const waiters: Array<() => void> = [];

  client.setNotificationHandler(ToolListChangedNotificationSchema, async () => {
    count += 1;
    await onNotify?.(client);

    for (const notify of waiters.splice(0)) notify();
  });

  await client.connect(transport);
  await listening;
  const pid = transport.pid;

  const waitForNotifications = (targetCount: number, timeoutMs = 5_000): Promise<number> => {
    if (count >= targetCount) return Promise.resolve(count);

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`expected ${targetCount} tool list changed notifications within ${timeoutMs}ms, got ${count}`)), timeoutMs);

      const check = () => {
        if (count >= targetCount) {
          clearTimeout(timer);
          resolve(count);
        } else {
          waiters.push(check);
        }
      };

      waiters.push(check);
    });
  };

  const relay: Relay = {
    port: chosenPort,
    token: chosenToken,
    setting: `ws://127.0.0.1:${chosenPort}#${chosenToken}`,
    client,
    notifications: () => count,
    waitForNotifications,
    stop: async () => {
      await client.close().catch(() => {});
      const until = Date.now() + 5000;

      while (Date.now() < until && await new Promise<boolean>(resolve => {
        const socket = net.connect({ host: '127.0.0.1', port: chosenPort });
        socket.once('connect', () => { socket.destroy(); resolve(true); }); socket.once('error', () => resolve(false));
      })) await new Promise(resolve => setTimeout(resolve, 100));

      if (pid) try { process.kill(pid, 0); process.kill(pid, 'SIGKILL'); } catch { /* exited */ }
    },
  };

  relays.push(relay);

  return relay;
}

async function relayCall(relay: Relay, name: string, args: Schema.JsonObject = {}) {
  const reply = await relay.client.callTool({ name, arguments: args }, undefined, { timeout: 40_000 });
  const content = z.array(z.object({ type: z.literal('text'), text: z.string() })).parse(reply.content);

  // SAFETY: The untyped JSON result remains unknown until the browser gate checks it.
  return { raw: content[0]!.text, value: JSON.parse(content[0]!.text) as unknown };
}

const relayTools = new Set(['read_view', 'read_host', 'tour.check', 'tour.propose']);

async function pageTools(relay: Relay) {
  return (await relay.client.listTools()).tools.map(tool => tool.name).filter(name => !relayTools.has(name));
}

type SentFrame = { url: string; data: string };

type GateGlobals = typeof window & { __gateSockets: string[]; __gateSentFrames: SentFrame[]; sotaiAgent?: { tools: () => unknown[]; call: (name: string, args?: Schema.Json) => Promise<Schema.Json> } };

async function open(page: Page, settings: { relay?: string | null; surface?: boolean } = {}) {
  await page.addInitScript(({ relay, surface }) => {
    localStorage.setItem('sotai:agent-surface', surface ? '1' : '0');
    localStorage.setItem('sotai:locale', 'en');

    if (relay === null) localStorage.removeItem('sotai:agent-relay'); else if (relay) localStorage.setItem('sotai:agent-relay', relay);

    const sockets: string[] = [];
    const sentFrames: Array<{ url: string; data: string }> = [];
    const globals = /* SAFETY: The gate or opted-in page bridge owns these test-only globals. */ window as GateGlobals;
    globals.__gateSockets = sockets;
    globals.__gateSentFrames = sentFrames;
    const Native = window.WebSocket;
    window.WebSocket = new Proxy(Native, {
      construct(target, args: [string | URL, (string | string[])?]) {
        const url = String(args[0]);
        sockets.push(url);
        // SAFETY: target is window.WebSocket, so Reflect.construct returns a WebSocket instance.
        const ws = Reflect.construct(target, args) as WebSocket;
        const origSend = ws.send.bind(ws);
        ws.send = (data: Parameters<WebSocket['send']>[0]) => {
          if (Object.prototype.toString.call(data) === '[object String]') sentFrames.push({ url, data: String(data) });

          return origSend(data);
        };

        return ws;
      },
    });
  }, { relay: settings.relay, surface: settings.surface ?? true });
  await page.goto(`/s/${handbook}`);
  await ready(page);
}

async function ready(page: Page) {
  await expect(page.locator('#sidebar-space-menu-trigger')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-row-action="toggle"]')).toHaveCount(2);
}

const sentRelayFrames = async (page: Page, relayPort: number): Promise<SentFrame[]> => {
  const frames = await page.evaluate(() => (/* SAFETY: Gate-injected array. */ window as GateGlobals).__gateSentFrames);

  return frames.filter(frame => {
    try { return Number(new URL(frame.url).port) === relayPort; } catch { return false; }
  });
};

const jsonObjectSchema = z.record(z.string(), z.unknown());

const isToolsChangedFrame = (data: string): boolean => {
  try {
    const parsed = jsonObjectSchema.safeParse(JSON.parse(data));

    return parsed.success && Object.hasOwn(parsed.data, 'toolsChanged');
  } catch {
    return false;
  }
};

// ---- T14–T20 ----

test('T14 moving to space settings route sends toolsChanged and updates MCP tools/list', async ({ page, context }) => {
  await setCookie(context, adminCookie);
  const relay = await startRelay();
  await open(page, { relay: relay.setting });
  await relay.waitForNotifications(1, 10_000);

  const initialTools = await pageTools(relay);
  expect(initialTools).not.toContain('settings.EditedSite');

  // 1. Move to space settings route -> adds settings.* tools.
  const beforeSettings = relay.notifications();
  await page.evaluate(route => { history.pushState(null, '', route); dispatchEvent(new PopStateEvent('popstate')); }, `/s/${handbook}/settings`);
  await expect(page.getByLabel(english.spaceSettings.seo.siteTitle, { exact: true })).toBeVisible();
  await relay.waitForNotifications(beforeSettings + 1, 5_000);
  expect(await pageTools(relay)).toContain('settings.EditedSite');

  // 2. Move back to space root -> removes settings.* tools.
  const beforeBackFromSettings = relay.notifications();
  await page.evaluate(route => { history.pushState(null, '', route); dispatchEvent(new PopStateEvent('popstate')); }, `/s/${handbook}`);
  await expect(page.getByLabel(english.spaceSettings.seo.siteTitle, { exact: true })).toHaveCount(0);
  await relay.waitForNotifications(beforeBackFromSettings + 1, 5_000);
  expect(await pageTools(relay)).not.toContain('settings.EditedSite');
});

test('T15 page sends no toolsChanged when tools() is unchanged and sends at most once per change', async ({ page, context }) => {
  await setCookie(context, adminCookie);
  const relay = await startRelay();
  await open(page, { relay: relay.setting });
  await relay.waitForNotifications(1, 10_000);

  const countToolsChanged = async () => (await sentRelayFrames(page, relay.port)).filter(f => isToolsChangedFrame(f.data)).length;
  const toolsJson = () => page.evaluate(() => JSON.stringify((/* SAFETY: Gate test reads tools(). */ window as GateGlobals).sotaiAgent!.tools()));

  // Opening Settings dialog leaves tools() equal: must send no toolsChanged.
  const toolsInitial = await toolsJson();
  const framesBeforeSettings = await countToolsChanged();
  const notifBeforeSettings = relay.notifications();
  await page.locator('#sidebar-user-menu-trigger').click();
  await page.locator(`[data-msg='sidebar.PickedItem:{"item":"user:settings"}']`).click();
  await page.waitForTimeout(300);
  expect(await toolsJson()).toBe(toolsInitial);
  expect(await countToolsChanged()).toBe(framesBeforeSettings);
  expect(relay.notifications()).toBe(notifBeforeSettings);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // Opening Import dialog and typing in a text field leaves tools() equal: must send no toolsChanged.
  await page.locator('#sidebar-user-menu-trigger').click();
  await page.locator(`[data-msg='sidebar.PickedItem:{"item":"user:import"}']`).click();
  await expect(page.locator('#sidebar-confluence-token')).toBeVisible();
  await page.getByRole('button', { name: english.import.target.new, exact: true }).click();
  await page.locator('#sidebar-confluence-token').fill('acme-unchanged-tools-check');
  await page.waitForTimeout(400);
  expect(await toolsJson()).toBe(toolsInitial);
  expect(await countToolsChanged()).toBe(framesBeforeSettings);
  expect(relay.notifications()).toBe(notifBeforeSettings);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // One real tool-list change (moving to the space settings route) sends toolsChanged at most once.
  const framesBeforeSettingsRoute = await countToolsChanged();
  const notifBeforeSettingsRoute = relay.notifications();
  await page.evaluate(route => { history.pushState(null, '', route); dispatchEvent(new PopStateEvent('popstate')); }, `/s/${handbook}/settings`);
  await expect(page.getByLabel(english.spaceSettings.seo.siteTitle, { exact: true })).toBeVisible();
  await relay.waitForNotifications(notifBeforeSettingsRoute + 1, 5_000);
  await page.waitForTimeout(300);
  expect(await countToolsChanged()).toBe(framesBeforeSettingsRoute + 1);
  expect(relay.notifications()).toBe(notifBeforeSettingsRoute + 1);
});

test('T16 page sends no toolsChanged before hello, sends once at sign-out, and none on sign-in screen', async ({ page, context }) => {
  // Part 1: Before hello — when relay is not listening yet, route/UI changes send no toolsChanged.
  const deadPort = await freePort();
  await open(page, { relay: `ws://127.0.0.1:${deadPort}#unconnected-token` });
  await page.locator(`[data-msg='sidebar.RowToggled:{"id":"${folderA}"}']`).click();
  await page.getByRole('button', { name: 'Guides introduction', exact: true }).click();
  await expect(page.getByRole('button', { name: english.pageChrome.icon, exact: true })).toBeVisible();
  await page.waitForTimeout(300);
  expect((await sentRelayFrames(page, deadPort)).filter(f => isToolsChangedFrame(f.data))).toEqual([]);

  // Part 2: Connected page — first frame on every socket is hello; sign-out empties tools() and sends exactly one toolsChanged.
  // Use an isolated session for T16 so signing out does not invalidate adaCookie for later tests.
  const t16Cookie = cookies(await raw('/api/auth/sign-in/email', { method: 'POST', body: { email: 'ada@acme.example', password } }));
  await setCookie(context, t16Cookie);
  const relay = await startRelay();
  await open(page, { relay: relay.setting });
  await relay.waitForNotifications(1, 10_000);
  expect((await pageTools(relay)).length).toBeGreaterThan(0);

  const allFrames = await sentRelayFrames(page, relay.port);
  expect(allFrames.length).toBeGreaterThan(0);
  expect(JSON.parse(allFrames[0]!.data)).toEqual({ hello: 'sotai-agent-page', token: relay.token });
  expect(isToolsChangedFrame(allFrames[0]!.data)).toBe(false);

  const framesBeforeSignOut = allFrames.filter(f => isToolsChangedFrame(f.data)).length;
  const notifBeforeSignOut = relay.notifications();
  const signedOut = await context.request.post('/api/auth/sign-out', { headers: { Origin: origin, 'x-sotai-expected-principal': `user:${adaPrincipal}` }, data: {} });
  expect(signedOut.ok()).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible({ timeout: 15_000 });
  await relay.waitForNotifications(notifBeforeSignOut + 1, 5_000);
  await page.waitForTimeout(300);

  expect((await sentRelayFrames(page, relay.port)).filter(f => isToolsChangedFrame(f.data)).length).toBe(framesBeforeSignOut + 1);
  expect(relay.notifications()).toBe(notifBeforeSignOut + 1);
  expect(await pageTools(relay)).toEqual([]);

  // Later typing on the sign-in screen must send no toolsChanged.
  await page.getByLabel('Email', { exact: true }).fill('ada@acme.example');
  await page.waitForTimeout(400);
  expect((await sentRelayFrames(page, relay.port)).filter(f => isToolsChangedFrame(f.data)).length).toBe(framesBeforeSignOut + 1);
  expect(relay.notifications()).toBe(notifBeforeSignOut + 1);
});

test('T17 toolsChanged frame carries only {"toolsChanged":true} and no tool, view, or secret data', async ({ page, context }) => {
  await setCookie(context, adminCookie);
  const relay = await startRelay();
  await open(page, { relay: relay.setting });
  await relay.waitForNotifications(1, 10_000);

  // Put a secret in the Import dialog, close it, then trigger two real tool-set transitions (to space settings route and back).
  const secret = `acme-invented-secret-${randomBytes(6).toString('hex')}`;
  await page.locator('#sidebar-user-menu-trigger').click();
  await page.locator(`[data-msg='sidebar.PickedItem:{"item":"user:import"}']`).click();
  await expect(page.locator('#sidebar-confluence-token')).toBeVisible();
  await page.locator('#sidebar-confluence-token').fill(secret);
  await page.keyboard.press('Escape');

  const n1 = relay.notifications();
  await page.evaluate(route => { history.pushState(null, '', route); dispatchEvent(new PopStateEvent('popstate')); }, `/s/${handbook}/settings`);
  await expect(page.getByLabel(english.spaceSettings.seo.siteTitle, { exact: true })).toBeVisible();
  await relay.waitForNotifications(n1 + 1, 5_000);

  await page.evaluate(route => { history.pushState(null, '', route); dispatchEvent(new PopStateEvent('popstate')); }, `/s/${handbook}`);
  await expect(page.getByLabel(english.spaceSettings.seo.siteTitle, { exact: true })).toHaveCount(0);
  await relay.waitForNotifications(n1 + 2, 5_000);

  const relayFrames = await sentRelayFrames(page, relay.port);
  const changedFrames = relayFrames.filter(f => {
    const parsed = jsonObjectSchema.parse(JSON.parse(f.data));

    return !('hello' in parsed) && !('id' in parsed);
  });

  expect(changedFrames.length).toBeGreaterThanOrEqual(2);

  for (const frame of changedFrames) {
    const parsed = jsonObjectSchema.parse(JSON.parse(frame.data));
    expect(Object.keys(parsed)).toEqual(['toolsChanged']);
    expect(parsed).toEqual({ toolsChanged: true });
    expect(frame.data).not.toContain(secret);
    expect(frame.data).not.toContain('sidebar.');
    expect(frame.data).not.toContain('header.');
    expect(frame.data).not.toContain('settings.');
  }
});

test('T18 production build contains no toolsChanged sender', async () => {
  const build = process.env.MALLEABLE_PROD_BUILD;
  expect(build, 'set MALLEABLE_PROD_BUILD to a fresh `vite build` output').toBeTruthy();
  const files: string[] = [];

  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);

      if (entry.isDirectory()) walk(full); else if (/\.(m?js|html)$/.test(entry.name)) files.push(full);
    }
  };

  walk(build!);
  expect(files.some(file => file.endsWith('index.html'))).toBe(true);

  const newest = Math.max(
    ...['relayClient.ts', 'relayProtocol.ts', 'pageAgent.ts'].map(name => fs.statSync(path.join(root, 'web/src/app/fk/agentSurface', name)).mtimeMs),
    fs.statSync(path.join(root, 'web/src/app/fk/root/program.tsx')).mtimeMs,
  );

  expect(Math.min(...files.map(file => fs.statSync(file).mtimeMs)), 'the build is older than the relay sources').toBeGreaterThan(newest);
  const forbidden = [/sotai-agent-page/, /sotai:agent-relay/, /["'`]agent-relay["'`]/, /["'`]agent-surface["'`]/, /toolsChanged/, /toolsMayHaveChanged/];

  const hits = files.flatMap(file => {
    const text = fs.readFileSync(file, 'utf8');

    return forbidden.flatMap(pattern => pattern.test(text) ? [`${path.relative(build!, file)}: ${pattern}`] : []);
  });

  expect(hits).toEqual([]);
});

test('T19 MCP client listing once at start and re-listing only on notifications/tools/list_changed sees and calls sidebar.RowToggled', async ({ page }) => {
  let knownTools: string[] = [];
  const relay = await startRelay(undefined, undefined, async client => {
    knownTools = (await client.listTools()).tools.map(tool => tool.name);
  });

  // List tools once at start, before any page connects.
  knownTools = (await relay.client.listTools()).tools.map(tool => tool.name);
  expect(knownTools).not.toContain('sidebar.RowToggled');

  // Now open the page; do NOT call listTools() manually — only the notification handler updates knownTools.
  await open(page, { relay: relay.setting });
  await expect.poll(() => knownTools, { timeout: 15_000, intervals: [100] }).toContain('sidebar.RowToggled');

  const row = page.locator(`[data-msg='sidebar.RowToggled:{"id":"${folderA}"}']`);
  expect((await relayCall(relay, 'sidebar.RowToggled', { id: folderA })).value).toMatchObject({ ok: true });
  await expect(row).toHaveAttribute('aria-expanded', 'true');
});

test('T20 after relay restarts, reconnected page tools reach a newly started client via notification', async ({ page }) => {
  const first = await startRelay();
  await open(page, { relay: first.setting });
  await first.waitForNotifications(1, 10_000);
  await first.stop();
  relays.splice(relays.indexOf(first), 1);

  let knownTools: string[] = [];
  let notified = 0;

  const second = await startRelay(first.port, first.token, async client => {
    notified += 1;
    knownTools = (await client.listTools()).tools.map(tool => tool.name);
  });

  // Do not poll listTools() manually; wait for the notification path to deliver sidebar.RowToggled.
  await expect.poll(() => notified, { timeout: 6_000, intervals: [100] }).toBeGreaterThanOrEqual(1);
  await expect.poll(() => knownTools, { timeout: 6_000, intervals: [100] }).toContain('sidebar.RowToggled');
  expect((await relayCall(second, 'sidebar.RowToggled', { id: folderA })).value).toMatchObject({ ok: true });
});
