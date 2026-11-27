import { test, expect, type BrowserContext } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { browserFixture, PrincipalActor } from './browser.steps.ts';

let f: Awaited<ReturnType<typeof browserFixture>>, context: BrowserContext | undefined;

test.beforeAll(async () => {
  test.setTimeout(180_000);
  f = await browserFixture(path.resolve('artifacts/expected-principal-credential-browser'));
});

test.afterEach(async () => {
  await context?.close();
  context = undefined;
});

test.afterAll(async () => {
  await f?.stack.close();
});

function cookies(actor: PrincipalActor) {
  return actor.cookie.split('; ').map((part) => {
    const i = part.indexOf('=');

    return { name: part.slice(0, i), value: part.slice(i + 1), url: f.stack.base };
  });
}

function token(actor: PrincipalActor) {
  const entry = actor.cookie.split('; ').find((value) => /session_token=/.test(value));

  if (!entry) throw new Error('session fixture has no token');

  return decodeURIComponent(entry.slice(entry.indexOf('=') + 1))
    .split('.')
    .slice(0, -1)
    .join('.');
}

test('EP-66/70/76 actual queued create rejects an ended session despite a new same-user session', async ({ browser }) => {
  const first = await f.http.signIn(f.a.email),
    second = await f.http.signIn(f.a.email);

  const old = new PrincipalActor(f.http, f.http.cookieOf(first.headers), f.a.email, f.a.id);
  const replacement = new PrincipalActor(f.http, f.http.cookieOf(second.headers), f.a.email, f.a.id);
  context = await browser.newContext({ locale: 'en-US' });
  await context.addCookies(cookies(old));
  await context.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
  const page = await context.newPage();
  await page.goto(`${f.stack.base}/s/${f.space}`);
  await expect(page.getByRole('navigation', { name: 'Page tree' })).toBeVisible();
  const before = JSON.stringify(await f.a.json(`/api/spaces/${f.space}/tree`));
  const matched = /export const AUTHORIZATION_QUEUE_NAMESPACE = (\d+)/.exec(fs.readFileSync('server/authorization/store.ts', 'utf8'));

  if (!matched) throw new Error('Read the changed authorization queue constant before running this case');

  const namespace = Number(matched[1]),
    pool = new Pool({ connectionString: f.stack.databaseUrl() }),
    lock = await pool.connect();

  try {
    await lock.query('BEGIN');
    await lock.query('SELECT pg_advisory_xact_lock($1,0)', [namespace]);
    await page.getByRole('button', { name: 'New page at the space root' }).click();
    await page.getByRole('menuitem', { name: 'New page', exact: true }).click();
    await expect
      .poll(
        async () =>
          Number((await pool.query("SELECT count(*) FROM pg_locks WHERE locktype='advisory' AND classid=$1::oid AND NOT granted", [namespace])).rows[0].count),
        { timeout: 10_000 },
      )
      .toBeGreaterThan(0);
    await pool.query('DELETE FROM sessions WHERE token=$1', [token(old)]);
    await context.addCookies(cookies(replacement));
    await lock.query('COMMIT');
    await expect(page.getByRole('button', { name: 'Reload', exact: true })).toBeVisible();
    expect(JSON.stringify(await f.a.json(`/api/spaces/${f.space}/tree`))).toBe(before);
    await page.getByRole('button', { name: 'Reload', exact: true }).click();
    await expect(page.getByRole('navigation', { name: 'Page tree' })).toBeVisible();
    await page.getByRole('button', { name: 'New page at the space root' }).click();
    await page.getByRole('menuitem', { name: 'New page', exact: true }).click();
    await expect.poll(async () => JSON.stringify(await f.a.json(`/api/spaces/${f.space}/tree`))).not.toBe(before);
  } finally {
    await lock.query('ROLLBACK').catch(() => {});
    lock.release();
    await pool.end();
  }
});
