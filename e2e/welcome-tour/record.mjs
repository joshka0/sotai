// Records the welcome tour in the real app from a fresh account, with the agent surface off: a video and screenshots
// per step, with motion allowed and with prefers-reduced-motion, plus the Tours page. Evidence, not a gate: the gating
// tests come from the failure lists.
//
// Run: npm run build && node e2e/welcome-tour/record.mjs [evidence dir]
// It records the built app (`web/dist`, served by the server in production mode), as people run it: the Vite dev
// server would reload pages while it optimizes dependencies. It creates its own Postgres database and Redis prefix
// and removes both after.
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import Redis from 'ioredis';
import { chromium } from 'playwright';

const root = path.resolve(import.meta.dirname, '../..');
const evidence = path.resolve(process.argv[2] ?? '/share/effect-folio/welcome-tour/app-run');
const database = process.env.TOUR_DATABASE ?? 'effect_folio_tour_record';
const prefix = process.env.TOUR_REDIS_PREFIX ?? 'effect-folio:tour-record:';
const password = 'Acme-tour-fixture-4417!';

fs.mkdirSync(evidence, { recursive: true });

if (!/^[a-z0-9_]+$/.test(database)) throw new Error('TOUR_DATABASE: lowercase letters, digits and _ only');

const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer(); server.once('error', reject);
  server.listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => resolve(port)); });
});

const api = await freePort();
const origin = `http://127.0.0.1:${api}`;
const env = { ...process.env,
  DATABASE_URL: `postgres://postgres@127.0.0.1:5432/${database}`,
  REDIS_URL: `redis://127.0.0.1:6379/?keyPrefix=${encodeURIComponent(prefix)}`,
  PUBLIC_URL: origin, PORT: String(api), ASSET_BACKEND: 'local',
  FOLIO_SECRET: randomBytes(32).toString('hex'), FOLIO_BOOTSTRAP_ADMIN_EMAIL: 'admin@acme.example', NODE_ENV: 'production' };

const children = [];

async function start(args, label, url) {
  const log = fs.openSync(path.join(evidence, `${label}.log`), 'w');
  const child = spawn(process.execPath, args, { cwd: root, env, stdio: ['ignore', log, log] }); children.push(child);
  const until = Date.now() + 180_000;

  while (Date.now() < until) {
    if (child.exitCode !== null) throw new Error(`${label} exited ${child.exitCode}; see ${label}.log`);

    try { if ((await fetch(url, { signal: AbortSignal.timeout(1000) })).ok) return; } catch { /* not ready yet */ }

    await delay(300);
  }

  throw new Error(`${label} did not become ready; see ${label}.log`);
}

/** One API request. `as` is the signed-in person (`cookie`, and `principal` for a write that names its expected principal). */
async function call(route, { method = 'GET', body, as } = {}) {
  const headers = { Origin: origin };

  if (as?.cookie) headers.Cookie = as.cookie;

  if (as?.principal) headers['x-sotai-expected-principal'] = `user:${as.principal}`;
  const init = { method, headers };

  if (body) { headers['content-type'] = 'application/json'; init.body = JSON.stringify(body); }
  const response = await fetch(`${origin}${route}`, init);

  if (!response.ok) throw new Error(`${method} ${route}: ${response.status} ${await response.text()}`);

  return response;
}

const cookiesOf = response => response.headers.getSetCookie().map(item => item.split(';')[0]).join('; ');

/** One space with two folders and a page in each. Each recording then invites its own person (`freshAccount`). */
async function seed() {
  const cookie = cookiesOf(await call('/api/auth/sign-up/email', { method: 'POST', body: { email: 'admin@acme.example', name: 'Acme Admin', password } }));
  const admin = { cookie, principal: (await (await call('/api/auth/state', { as: { cookie } })).json()).user.id };
  const slug = (await (await call('/api/spaces', { method: 'POST', body: { name: 'Acme Handbook' }, as: admin })).json()).slug;
  const folders = {};
  const pages = {};

  for (const name of ['Guides', 'Reference']) {
    folders[name] = (await (await call('/api/folders', { method: 'POST', body: { parent: slug, name }, as: admin })).json()).id;
    pages[name] = (await (await call('/api/pages', { method: 'POST', body: { parent: folders[name], title: `${name} introduction`, kind: 'doc' }, as: admin })).json()).id;
  }

  return { slug, folders, pages, admin };
}

/** A fresh account: a person invited to the space who has never signed in before, so no tree state or tour exists. */
async function freshAccount(seeded, username) {
  const email = `${username}@acme.example`;
  const invite = (await (await call('/api/invites', { method: 'POST', body: { email, grants: [] }, as: seeded.admin })).json()).url;
  const token = new URL(invite).pathname.split('/').pop();
  const cookie = cookiesOf(await call(`/api/invite/${token}/accept`, { method: 'POST', body: { email, name: `${username[0].toUpperCase()}${username.slice(1)} Example`, username, password } }));
  const principal = (await (await call('/api/auth/state', { as: { cookie } })).json()).user.id;
  await call(`/api/nodes/${seeded.slug}/grants/user/${principal}`, { method: 'PUT', body: { role: 'editor' }, as: seeded.admin });

  return cookie;
}

const ringSelector = page => page.evaluate(() => [...document.querySelectorAll('style')]
  .map(node => node.textContent ?? '').find(text => text.includes('sotai-tour-pulse'))?.trim().split(' {')[0].trim() ?? null);

/** The ring's box and the control's box, to show that the ring covers the control. */
const boxes = (page, selector) => page.evaluate(target => {
  const box = element => { const r = element?.getBoundingClientRect(); return r ? [r.left, r.top, r.width, r.height].map(Math.round) : null; };
  const spot = document.querySelector('sotai-tour-spotlight');

  return { control: box(document.querySelector(target)), ring: spot && !spot.hidden ? box(spot) : null };
}, selector);

const label = page => page.locator('#agent-tour-step').textContent().catch(() => null);

/** Walks a running tour as the person: waits, checks that nothing moved, clicks the ringed control, and measures. */
async function walk(page, name) {
  const steps = [];

  for (let at = 0; at < 12; at++) {
    await page.waitForTimeout(1200);

    if (await page.locator('#agent-tour-done').isVisible()) break;
    const selector = await ringSelector(page);
    const settled = await boxes(page, selector);
    // Nothing moves the tour while the person waits.
    const labelBefore = await label(page);
    await page.waitForTimeout(1000);
    const labelAfterWait = await label(page);
    await page.screenshot({ path: path.join(evidence, `${name}-step${at + 1}.png`) });
    await page.locator(selector).click();
    // A frame inside the move time: with motion the ring is between the two controls, with reduced motion it is not.
    await page.waitForTimeout(140);
    const nextSelector = await ringSelector(page);
    const moving = nextSelector ? await boxes(page, nextSelector) : null;
    await page.screenshot({ path: path.join(evidence, `${name}-step${at + 1}-moving.png`) });
    steps.push({ at, say: await page.locator('#agent-tour-say').textContent().catch(() => null), selector, settled, labelBefore, labelAfterWait, labelAfterClick: await label(page), moving });
  }

  return steps;
}

/**
 * One recorded run of the welcome tour as a fresh account meets it, with the agent surface off: the offer on the
 * space home, every step done by a click, the Tours page from the user menu, and a reload that must not offer again.
 */
async function record(seeded, { motion, name, username }) {
  const cookie = await freshAccount(seeded, username);
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: motion,
    recordVideo: { dir: evidence, size: { width: 1280, height: 800 } } });
  const errors = [];
  await context.addCookies(cookie.split('; ').filter(Boolean).map(part => {
    const at = part.indexOf('='); return { name: part.slice(0, at), value: part.slice(at + 1), url: origin };
  }));
  await context.addInitScript(() => { localStorage.setItem('sotai:locale', 'en'); });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(`pageerror: ${error}`));
  page.on('console', message => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
  await page.goto(`${origin}/s/${seeded.slug}`);
  await page.locator('#sidebar-space-menu-trigger').waitFor({ timeout: 60_000 });
  const agentSurface = await page.evaluate(() => 'sotaiAgent' in window);
  await page.locator('#sotai-welcome-offer').waitFor({ timeout: 15_000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(evidence, `${name}-offer.png`) });
  await page.locator('#sotai-welcome-offer [data-tour-start="welcome"]').click();
  const steps = await walk(page, name);

  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(evidence, `${name}-done.png`) });
  const done = { doneText: await page.locator('#agent-tour-done').textContent().catch(() => null), ringLeft: await page.locator('sotai-tour-spotlight').count(),
    offerLeft: await page.locator('#sotai-welcome-offer').count() };
  // The last step opened the user menu: close it, then close the finished tour.
  await page.keyboard.press('Escape');
  await page.locator('#agent-tour-end').click();
  // The Tours page, from the user menu.
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByRole('menuitem', { name: 'Tours' }).click();
  await page.locator('#sotai-tours').waitFor({ timeout: 15_000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(evidence, `${name}-tours-page.png`) });
  const tours = await page.locator('#sotai-tours li').evaluateAll(items => items.map(item => ({
    id: item.getAttribute('data-tour'), title: item.querySelector('h2')?.textContent, disabled: item.querySelector('button')?.disabled,
    reason: item.querySelector('p.text-muted')?.textContent ?? null })));
  // A header tour from the Tours page: the ring must find the header controls too.
  await page.locator('[data-tour-start="stayInTouch"]').click();
  const header = await walk(page, `${name}-stay-in-touch`);
  await page.waitForTimeout(800);
  const headerDone = await page.locator('#agent-tour-done').isVisible();
  await page.locator('#agent-tour-end').click();
  // A later visit to the space home does not offer the welcome tour again.
  await page.goto(`${origin}/s/${seeded.slug}`);
  await page.locator('#sidebar-space-menu-trigger').waitFor({ timeout: 60_000 });
  await page.waitForTimeout(2000);
  const offerAfterReload = await page.locator('#sotai-welcome-offer').count();
  const video = page.video();
  await context.close(); await browser.close();
  fs.renameSync(await video.path(), path.join(evidence, `${name}.webm`));

  return { agentSurface, steps, done, tours, header, headerDone, offerAfterReload, errors };
}

const admin = new pg.Client({ connectionString: 'postgres://postgres@127.0.0.1:5432/postgres' });
const redis = new Redis('redis://127.0.0.1:6379');
let created = false;
let exit = 1;

try {
  await admin.connect();

  if ((await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [database])).rowCount) throw new Error(`Refuse existing database ${database}`);

  if ((await redis.keys(`${prefix}*`)).length) throw new Error(`Refuse existing Redis keys under ${prefix}`);
  await admin.query(`CREATE DATABASE ${database}`); created = true;
  await start(['--import', 'tsx', 'server/index.ts'], 'server', `http://127.0.0.1:${api}/api/health`);

  if (!fs.existsSync(path.join(root, 'web/dist/index.html'))) throw new Error('web/dist is missing: run npm run build first');
  const seeded = await seed();
  const results = { command: `node e2e/welcome-tour/record.mjs ${evidence}` };
  results.motion = await record(seeded, { motion: 'no-preference', name: 'motion', username: 'ada' });
  results.reduced = await record(seeded, { motion: 'reduce', name: 'reduced', username: 'rae' });
  fs.writeFileSync(path.join(evidence, 'results.json'), JSON.stringify(results, null, 2));
  exit = 0;
} catch (error) {
  fs.writeFileSync(path.join(evidence, 'runner-error.txt'), String(error?.stack ?? error));
  process.stderr.write(`${error}\n`);
} finally {
  for (const child of children.reverse()) {
    if (child.exitCode !== null) continue;
    child.kill('SIGTERM');
    await Promise.race([new Promise(resolve => child.once('exit', resolve)), delay(5000)]);

    if (child.exitCode === null) child.kill('SIGKILL');
  }

  if (created) {
    const keys = await redis.keys(`${prefix}*`);

    if (keys.length) await redis.del(...keys);
    await admin.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1', [database]);
    await admin.query(`DROP DATABASE ${database}`);
  }

  await redis.quit(); await admin.end();
}

process.exitCode = exit;
