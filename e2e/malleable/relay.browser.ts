import { Popup as PopupConstructor } from '../../web/src/app/sidebar/page/model';
import { Predicate, Schema } from 'effect';
// Browser gate for the dev agent relay and Settings choices as tools: R12–R17, J3b, J3d, J3f of
// /share/effect-folio/malleable/failure-list-m5.md. Written from the failure list, the doc comments of
// relayProtocol.ts, relayClient.ts and scripts/agent-relay.ts, and the brief codex-m5-relay.md.
// Each relay test starts the real relay (`scripts/agent-relay.ts`) and talks MCP to it as the Mac agent would.
// R12 reads a production build at MALLEABLE_PROD_BUILD (`vite build --outDir <dir>`); it does not serve it.
import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { z } from 'zod';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import english from '../../web/src/app/i18n/en.json' with { type: 'json' };

const PopupVariants = PopupConstructor.pipe(Schema.toTaggedUnion('_tag')).cases;

const root = path.resolve(import.meta.dirname, '../..');

const origin = `http://127.0.0.1:${process.env.MALLEABLE_WEB_PORT}`;

const password = 'Acme-browser-fixture-5821!';

const user = z.object({ user: z.object({ id: z.string() }) });

const id = z.object({ id: z.string() });

const space = z.object({ slug: z.string() });

let adaCookie = '';

let handbook = '';

let folderA = '';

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

// The same invented fixture as malleable.browser.ts, shared through the run's seed file.
test.beforeAll(async () => {
  if (fs.existsSync(seedFile)) {
    ({ handbook, folderA } = seedSchema.parse(JSON.parse(fs.readFileSync(seedFile, 'utf8'))));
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

  const ada = await invite('ada@acme.example', 'Ada Example', 'ada'); adaCookie = ada.cookie;
  const grace = await invite('grace@acme.example', 'Grace Example', 'grace');
  handbook = space.parse(await (await raw('/api/spaces', 'POST', { name: 'Acme Handbook' }, adminCookie, adminId)).json()).slug;
  const secondSpace = space.parse(await (await raw('/api/spaces', 'POST', { name: 'Acme Reference' }, adminCookie, adminId)).json()).slug;

  for (const slug of [handbook, secondSpace]) for (const principal of [ada.principal, grace.principal])
    await raw(`/api/nodes/${slug}/grants/user/${principal}`, 'PUT', { role: 'editor' }, adminCookie, adminId);
  let folderB = '';

  for (const name of ['Guides', 'Reference']) {
    const folder = id.parse(await (await raw('/api/folders', 'POST', { parent: handbook, name }, adminCookie, adminId)).json()).id;

    if (name === 'Guides') folderA = folder; else folderB = folder;
    await raw('/api/pages', 'POST', { parent: folder, title: `${name} introduction`, kind: 'doc' }, adminCookie, adminId);
  }

  fs.writeFileSync(seedFile, JSON.stringify({ handbook, secondSpace, folderA, folderB, adaPrincipal: ada.principal }));
});

const consoleText = new Map<string, string[]>();

test.beforeEach(async ({ context, page }, info) => {
  await setCookie(context, adaCookie);
  const lines: string[] = [];
  consoleText.set(info.testId, lines);
  // Every console message of every type: R16 checks none carries a secret.
  page.on('console', message => lines.push(`${message.type()}: ${message.text()}`));
  page.on('pageerror', error => lines.push(`pageerror: ${String(error)}`));
});

test.afterEach(async ({ browserName: _browserName }, info) => {
  await info.attach('console', { body: JSON.stringify(consoleText.get(info.testId) ?? [], null, 2), contentType: 'application/json' });
  consoleText.delete(info.testId);

  for (const relay of relays.splice(0)) await relay.stop();
});

// ---- The relay, as the Mac agent sees it. ----
const freePort = () => new Promise<number>((resolve, reject) => {
  const server = net.createServer(); server.once('error', reject);
  server.listen(0, '127.0.0.1', () => { const address = server.address(); server.close(() => Predicate.isObjectOrArray(address) && address ? resolve(address.port) : reject(new Error('no port'))); });
});

type Relay = Readonly<{ port: number; token: string; setting: string; client: Client; stderr: () => string; stop: () => Promise<void> }>;

const relays: Relay[] = [];

async function startRelay(port?: number, token?: string): Promise<Relay> {
  const chosenPort = port ?? await freePort();
  const chosenToken = token ?? randomBytes(12).toString('hex');

  const transport = new StdioClientTransport({
    command: path.join(root, 'node_modules/.bin/tsx'), args: ['scripts/agent-relay.ts', '--port', String(chosenPort), '--token', chosenToken],
    cwd: root, stderr: 'pipe',
  });

  let stderr = '';

  const listening = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`relay did not start: ${stderr}`)), 20_000);
    transport.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString('utf8');

 if (stderr.includes('agent-surface=1')) { clearTimeout(timer); resolve(); } });
  });

  const client = new Client({ name: 'relay-browser-gate', version: '0.0.0' });
  await client.connect(transport);
  await listening;
  const pid = transport.pid;

  const relay: Relay = {
    port: chosenPort, token: chosenToken, setting: `ws://127.0.0.1:${chosenPort}#${chosenToken}`, client, stderr: () => stderr,
    stop: async () => {
      await client.close().catch(() => {});
      // Wait until the port is free, so a restart on the same port works.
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

// The relay owns these four tools; every other name comes from the page (relayProtocol and agent-relay).
const relayTools = new Set(['read_view', 'read_host', 'tour.check', 'tour.propose']);

async function pageTools(relay: Relay) { return (await relay.client.listTools()).tools.map(tool => tool.name).filter(name => !relayTools.has(name)); }

async function waitForPage(relay: Relay, within = 15_000) {
  await expect.poll(() => pageTools(relay), { timeout: within, intervals: [200] }).toContain('sidebar.RowToggled');
}

// ---- The page. ----
type Settings = { relay?: string | null; surface?: boolean };

async function open(page: Page, settings: Settings = {}) {
  await page.addInitScript(({ relay, surface }) => {
    localStorage.setItem('sotai:agent-surface', surface ? '1' : '0');
    localStorage.setItem('sotai:locale', 'en');

    if (relay === null) localStorage.removeItem('sotai:agent-relay'); else if (relay) localStorage.setItem('sotai:agent-relay', relay);
    // Every WebSocket the page opens (R13).
    const sockets: string[] = [];
    (/* SAFETY: The gate or opted-in page bridge owns this browser-global extension; the DOM library does not declare it. */ window as typeof window & { __gateSockets: string[] }).__gateSockets = sockets;
    const Native = window.WebSocket;
    window.WebSocket = new Proxy(Native, { construct(target, args: [string | URL, (string | string[])?]) { sockets.push(String(args[0]));

 return Reflect.construct(target, args); } });
  }, { relay: settings.relay, surface: settings.surface ?? true });
  await page.goto(`/s/${handbook}`);
  await ready(page);
}

async function ready(page: Page) {
  await expect(page.locator('#sidebar-space-menu-trigger')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-row-action="toggle"]')).toHaveCount(2);
}

type AgentApi = { view: () => Schema.Json; call: (name: string, args?: Schema.Json) => Promise<Schema.Json>; host: () => Schema.Json };

const agent = (page: Page) => ({
  call: (name: string, args: Schema.Json = {}) => page.evaluate(({ name, args }) => (/* SAFETY: The gate or opted-in page bridge owns this browser-global extension; the DOM library does not declare it. */ window as typeof window & { sotaiAgent?: AgentApi }).sotaiAgent?.call(name, args), { name, args }),
  view: () => page.evaluate(() => (/* SAFETY: The gate or opted-in page bridge owns this browser-global extension; the DOM library does not declare it. */ window as typeof window & { sotaiAgent?: AgentApi }).sotaiAgent?.view()),
  host: () => page.evaluate(() => (/* SAFETY: The gate or opted-in page bridge owns this browser-global extension; the DOM library does not declare it. */ window as typeof window & { sotaiAgent?: AgentApi }).sotaiAgent?.host()),
  present: () => page.evaluate(() => 'sotaiAgent' in window),
});

async function ok(page: Page, name: string, args: Schema.Json = {}) {
  const result = await agent(page).call(name, args);
  expect(z.object({ ok: z.boolean() }).parse(result).ok, `${name}: ${JSON.stringify(result)}`).toBe(true);
}

async function blur(page: Page) { await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); }); }

async function key(page: Page, combo: string) { await blur(page); await page.keyboard.press(combo); }

async function agentOpensSettings(page: Page) {
  await ok(page, 'sidebar.OpenedPopup', { popup: PopupVariants.UserMenu.make({}) });
  await ok(page, 'sidebar.PickedItem', { item: 'user:settings' });
}

const dialogView = z.object({ dialog: z.object({ kind: z.string(), theme: z.string().nullable(), width: z.string().nullable() }).passthrough().nullable() }).passthrough();

const theme = (page: Page) => page.evaluate(() => ({ attribute: document.documentElement.getAttribute('data-theme'), stored: localStorage.getItem('sotai:theme') }));

const width = (page: Page) => page.evaluate(() => ({ attribute: document.documentElement.getAttribute('data-width'), stored: localStorage.getItem('sotai:width') }));

// ---- R12–R17 ----

test('R12 a production build contains no relay client and no dev URL parameters', async () => {
  const build = process.env.MALLEABLE_PROD_BUILD;
  expect(build, 'set MALLEABLE_PROD_BUILD to a fresh `vite build` output').toBeTruthy();
  const files: string[] = [];

  const walk = (dir: string) => { for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) walk(full); else if (/\.(m?js|html)$/.test(entry.name)) files.push(full);
  } };

  walk(build!);
  expect(files.some(file => file.endsWith('index.html'))).toBe(true);

  const newest = Math.max(...['relayClient.ts', 'relayProtocol.ts', 'pageAgent.ts'].map(name => fs.statSync(path.join(root, 'web/src/app/fk/agentSurface', name)).mtimeMs),
    fs.statSync(path.join(root, 'web/src/app/fk/root/program.tsx')).mtimeMs);

  expect(Math.min(...files.map(file => fs.statSync(file).mtimeMs)), 'the build is older than the relay sources').toBeGreaterThan(newest);
  // The surface itself may ship (its own flag); the relay client, its hello and the dev parameters must not.
  const forbidden = [/sotai-agent-page/, /sotai:agent-relay/, /["'`]agent-relay["'`]/, /["'`]agent-surface["'`]/];

  const hits = files.flatMap(file => { const text = fs.readFileSync(file, 'utf8');

 return forbidden.flatMap(pattern => pattern.test(text) ? [`${path.relative(build!, file)}: ${pattern}`] : []); });

  expect(hits).toEqual([]);
});

test('R13 with the surface on and no relay setting the page opens no WebSocket outside the app', async ({ page }) => {
  await open(page, { relay: null });
  await expect.poll(() => agent(page).present()).toBe(true);
  await page.waitForTimeout(3000); // past one 2 s reconnect period
  const sockets = z.array(z.string()).parse(await page.evaluate(() => (/* SAFETY: The gate or opted-in page bridge owns this browser-global extension; the DOM library does not declare it. */ window as typeof window & { __gateSockets: string[] }).__gateSockets));
  const app = new URL(origin).host;
  expect(sockets.filter(url => new URL(url).host !== app)).toEqual([]);
});

test('R14 dev URL parameters turn the surface and relay on, then leave the address', async ({ page }) => {
  const relay = await startRelay();
  await page.addInitScript(() => {
    if (sessionStorage.getItem('gate-r14')) return;
    sessionStorage.setItem('gate-r14', '1');
    localStorage.removeItem('sotai:agent-surface'); localStorage.removeItem('sotai:agent-relay'); localStorage.setItem('sotai:locale', 'en');
  });
  await page.goto(`/s/${handbook}?agent-surface=1&agent-relay=${encodeURIComponent(relay.setting)}`);
  await ready(page);
  await expect.poll(() => agent(page).present()).toBe(true);
  const address = new URL(page.url());
  expect(address.searchParams.has('agent-surface')).toBe(false);
  expect(address.searchParams.has('agent-relay')).toBe(false);
  expect(address.pathname).toBe(`/s/${handbook}`);
  await waitForPage(relay);
  // A non-local relay in the address is ignored.
  const other = await page.context().newPage();
  await other.goto(`/s/${handbook}?agent-relay=${encodeURIComponent('ws://example.com:8787#t')}`);
  await ready(other);
  expect(await other.evaluate(() => localStorage.getItem('sotai:agent-relay'))).toBe(relay.setting);
  expect(new URL(other.url()).searchParams.has('agent-relay')).toBe(false);
});

test('R15 a relay call is admitted exactly like window.sotaiAgent.call', async ({ page }) => {
  const relay = await startRelay();
  await open(page, { relay: relay.setting });
  await waitForPage(relay);

  const cases: Array<[string, Schema.JsonObject]> = [
    ['sidebar.Synced', { context: {} }], // hidden
    ['sidebar.ChoseTheme', { theme: 'dark' }], // unavailable: Settings closed
    ['sidebar.RowToggled', { id: folderA, extra: 1 }], // invalid
    ['sidebar.NoSuchTool', {}], // hidden
    ['header.AccessOpened', { id: 'x', title: null }], // person-only
  ];

  for (const [name, args] of cases) {
    const viaRelay = (await relayCall(relay, name, args)).value;
    const direct = await agent(page).call(name, args);
    expect(viaRelay, name).toEqual(direct);
    expect(z.object({ ok: z.literal(false) }).safeParse(viaRelay).success, `${name} must be refused`).toBe(true);
  }

  // An admitted call succeeds both ways (open, then close the same row).
  const row = page.locator(`[data-msg='sidebar.RowToggled:{"id":"${folderA}"}']`);
  const viaRelay = (await relayCall(relay, 'sidebar.RowToggled', { id: folderA })).value;
  expect(viaRelay).toMatchObject({ ok: true });
  await expect(row).toHaveAttribute('aria-expanded', 'true');
  expect(await agent(page).call('sidebar.RowToggled', { id: folderA })).toMatchObject({ ok: true });
  await expect(row).toHaveAttribute('aria-expanded', 'false');
  // The relay's tool list is the page's list.
  const listed = await pageTools(relay);
  const direct = await page.evaluate(() => (/* SAFETY: The gate or opted-in page bridge owns this browser-global extension; the DOM library does not declare it. */ window as typeof window & { sotaiAgent: { tools: () => { name: string }[] } }).sotaiAgent.tools().map(tool => tool.name));
  expect([...listed].sort()).toEqual([...direct].sort());
});

test('R16 a secret fill through the relay stays out of the relay log, the console and the host readout', async ({ page }) => {
  const relay = await startRelay();
  await open(page, { relay: relay.setting });
  await waitForPage(relay);
  await page.locator('#sidebar-user-menu-trigger').click();
  await page.locator(`[data-msg='sidebar.PickedItem:{"item":"user:import"}']`).click();
  await expect(page.locator('#sidebar-confluence-token')).toBeVisible();
  await page.getByRole('button', { name: english.import.target.new, exact: true }).click();
  const secret = `acme-invented-relay-token-${randomBytes(6).toString('hex')}`;
  expect((await relayCall(relay, 'sidebar.PickedAuthKind', { kind: 'basic' })).value).toMatchObject({ ok: true });
  const reply = await relayCall(relay, 'sidebar.FillConfluenceToken', { value: secret });
  expect(reply.value).toMatchObject({ ok: true });
  await expect(page.locator('#sidebar-confluence-token')).toHaveValue(secret); // the fill worked
  const readout = JSON.stringify((await relayCall(relay, 'read_host')).value);
  const view = JSON.stringify((await relayCall(relay, 'read_view')).value);
  await page.waitForTimeout(300);
  expect(relay.stderr()).not.toContain(secret);
  expect(reply.raw).not.toContain(secret);
  expect(readout).not.toContain(secret);
  expect(JSON.stringify(await agent(page).host())).not.toContain(secret);
  expect(view).not.toContain(secret);
  expect(JSON.stringify(consoleText.get(test.info().testId) ?? [])).not.toContain(secret);
});

test('R17 after the relay restarts the page reconnects within 5 s', async ({ page }) => {
  const first = await startRelay();
  await open(page, { relay: first.setting });
  await waitForPage(first);
  await first.stop();
  relays.splice(relays.indexOf(first), 1);
  const second = await startRelay(first.port, first.token);
  const started = Date.now();
  await waitForPage(second, 5000);
  expect(Date.now() - started).toBeLessThan(5000);
  expect((await relayCall(second, 'sidebar.RowToggled', { id: folderA })).value).toMatchObject({ ok: true });
});

// ---- J3 ----

test('J3b the agent theme change is undone by Cmd-Z, to the earlier value', async ({ page }) => {
  await open(page);
  await agentOpensSettings(page);
  await ok(page, 'sidebar.ChoseTheme', { theme: 'dark' });
  await expect.poll(() => theme(page)).toEqual({ attribute: 'dark', stored: '"dark"' });
  await key(page, 'Control+z');
  await expect.poll(() => theme(page)).toEqual({ attribute: null, stored: '"system"' });
  const view = dialogView.parse(await agent(page).view());

  if (view.dialog?.kind === 'Settings') expect(view.dialog.theme).toBe('system');
});

test('J3b the agent theme and width changes are undone by Cmd-Alt-Z, never to null', async ({ page }) => {
  await open(page);
  await agentOpensSettings(page);
  await ok(page, 'sidebar.ChoseTheme', { theme: 'light' });
  await ok(page, 'sidebar.ChoseWidth', { width: 'narrow' });
  await expect.poll(() => theme(page)).toEqual({ attribute: 'light', stored: '"light"' });
  await expect.poll(() => width(page)).toEqual({ attribute: 'narrow', stored: '"narrow"' });
  await key(page, 'Control+Alt+z');
  await expect.poll(() => theme(page)).toEqual({ attribute: null, stored: '"system"' });
  await expect.poll(() => width(page)).toEqual({ attribute: 'wide', stored: '"wide"' });
  const view = dialogView.parse(await agent(page).view());

  if (view.dialog?.kind === 'Settings') expect({ theme: view.dialog.theme, width: view.dialog.width }).toEqual({ theme: 'system', width: 'wide' });
});

// J3d is same tab only (failure list, 2026-11-14): another tab is a known gap, settingsStore has no storage listener.
test('J3d the browser settings stay current while Settings is closed: a quick switcher change in this tab', async ({ page }) => {
  await open(page);
  await key(page, 'Control+k');
  await page.getByText(/^Toggle theme/).first().click(); // system -> light
  await expect.poll(() => theme(page)).toEqual({ attribute: 'light', stored: '"light"' });
  await agentOpensSettings(page);
  const view = dialogView.parse(await agent(page).view());
  expect(view.dialog).toMatchObject({ kind: 'Settings', theme: 'light', width: 'wide' });
});

test('J3f an undo of theme and width saves the setting: after a reload it holds', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { localStorage.setItem('sotai:theme', '"light"'); localStorage.setItem('sotai:width', '"narrow"'); });
  await page.reload();
  await ready(page);
  await expect.poll(() => theme(page)).toEqual({ attribute: 'light', stored: '"light"' });
  await agentOpensSettings(page);
  await ok(page, 'sidebar.ChoseTheme', { theme: 'dark' });
  await ok(page, 'sidebar.ChoseWidth', { width: 'wide' });
  await expect.poll(() => theme(page)).toEqual({ attribute: 'dark', stored: '"dark"' });
  await key(page, 'Control+z'); // width back to narrow
  await key(page, 'Control+z'); // theme back to light
  await expect.poll(() => theme(page)).toEqual({ attribute: 'light', stored: '"light"' });
  await expect.poll(() => width(page)).toEqual({ attribute: 'narrow', stored: '"narrow"' });
  await page.reload();
  await ready(page);
  await expect.poll(() => theme(page)).toEqual({ attribute: 'light', stored: '"light"' });
  await expect.poll(() => width(page)).toEqual({ attribute: 'narrow', stored: '"narrow"' });
});
