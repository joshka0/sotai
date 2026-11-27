// The kit of the L cases (Link Microsoft account): the database reads, the HTTP link driver that follows the redirects a
// browser follows, and the browser helpers for the Settings dialog. Each case uses its own people and object ids.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import type { Case } from '../theme/evidence.ts';
import { note } from '../theme/evidence.ts';
import { APP_ID, ISSUER, OTHER_TENANT, TENANT, type Identity } from './fakeEntra.ts';
import type { Ctx } from './types.ts';
import { cookieOf, email, mergeCookies, sleep, type Actor, type World } from './world.ts';

/** The delegated caller and audience of the L5 instance (as in e2e/entra-delegated). */
export const LINK_CALLER = 'b1c62fb0-95e2-4bf6-bd04-e57de1023f69';

export const LINK_ENV = { TRUST_PROXY: 'true', ENTRA_API_AUDIENCE: `api://${APP_ID}`, ENTRA_DELEGATED_CLIENT_IDS: LINK_CALLER };

export const LINK = 'Link Microsoft account';

export const LINKED = 'Your Microsoft account is linked';

export const LABEL = 'Microsoft account';

export const EVIL = 'https://evil.example';

export const EXPIRED = ['state_mismatch', 'state_not_found', 'state_invalid'];

/** The outcome of one link round trip without a browser. */
export interface Linked {
  landed: URL;
  callback?: string;
  status?: number;
}

/** Mixed letter case of an address, as Microsoft may return it. */
export const shout = (mail: string) => mail.replace(/^(.)(.*)@(.)/, (_, a: string, b: string, c: string) => `${a.toUpperCase()}${b}@${c.toUpperCase()}`);

/** The helpers of one instance's link cases. */
export function linkKit(w: World, c: Ctx) {
  const b = c.browser,
    f = w.fake;

  const entraOf = (userId: string) =>
    w.rows<{ account_id: string; tenant_id: string | null; updated_at: Date }>(
      "SELECT account_id, tenant_id, updated_at FROM accounts WHERE user_id = $1 AND provider_id = 'entra' ORDER BY account_id",
      [userId],
    );

  const allFor = (accountId: string) =>
    w.rows<{ user_id: string; provider_id: string }>('SELECT user_id, provider_id FROM accounts WHERE account_id = $1', [accountId]);

  const states = () => w.count('SELECT count(*) n FROM verifications');
  const userRow = async (id: string) => JSON.stringify(await w.rows('SELECT email, name, disabled, is_system FROM users WHERE id = $1', [id]));

  const person = (label: string) => w.localAccount(label);

  const linkBody = (extra: Record<string, unknown> = {}) => ({
    provider: 'entra',
    callbackURL: `${w.base}/?microsoftLink=done`,
    errorCallbackURL: `${w.base}/?microsoftLink=failed`,
    ...extra,
  });

  const startLink = (cookie: string | undefined, body: unknown = linkBody(), headers: Record<string, string> = {}) =>
    w.http('/api/auth/link-social', 'POST', body, { cookie, headers });

  /**
   * One link through the real routes: start with `actor`'s session, sign in at the fake Microsoft as `identity`, and
   * follow the callback. `beforeCallback` runs just before the callback hop; `callbackCookie` replaces the cookie the
   * callback sends (another browser); `callbackBase` sends the callback to another server on the same database (a pod).
   */
  async function linkHttp(
    actor: Actor,
    identity: Identity,
    o: { ticket?: { id: string }; beforeCallback?: () => Promise<void>; callbackCookie?: string; callbackBase?: string } = {},
  ): Promise<Linked> {
    const ticket = o.ticket ?? f.ticket(identity);
    const start = await startLink(actor.cookie);
    let url: string = w.ok(start, 'start link').url;
    assert.ok(url, 'link-social returned no Microsoft address');
    let cookie = mergeCookies(actor.cookie, cookieOf(start.headers));
    let callback: string | undefined;

    for (let hop = 0; hop < 10; hop++) {
      const target = new URL(url, w.base);

      if (target.origin === w.base && !target.pathname.startsWith('/api/auth/')) return { landed: target, callback };

      if (target.pathname.endsWith('/oauth2/v2.0/authorize')) target.searchParams.set('gate_ticket', ticket.id);
      const ours = target.origin === w.base;
      let sendTo = target;

      if (ours && target.pathname.startsWith('/api/auth/callback/')) {
        callback = target.href;
        await o.beforeCallback?.();

        if (o.callbackCookie !== undefined) cookie = o.callbackCookie;

        if (o.callbackBase) sendTo = new URL(`${target.pathname}${target.search}`, o.callbackBase);
      }

      const response = await fetch(sendTo, { redirect: 'manual', headers: ours ? { Cookie: cookie } : {}, signal: AbortSignal.timeout(60_000) });

      if (ours) cookie = mergeCookies(cookie, cookieOf(response.headers));
      const location = response.headers.get('location');
      await response.body?.cancel();

      if (!location) return { landed: target, callback, status: response.status };
      url = new URL(location, target).href;
    }

    return { landed: new URL(url), callback };
  }

  /** Replays a callback address with `cookie`; returns where it lands. */
  async function replay(callback: string, cookie: string) {
    let url = callback;

    for (let hop = 0; hop < 5; hop++) {
      const target = new URL(url);

      if (!target.pathname.startsWith('/api/auth/')) return target;
      const response = await fetch(target, { redirect: 'manual', headers: { Cookie: cookie }, signal: AbortSignal.timeout(60_000) });
      const location = response.headers.get('location');
      await response.body?.cancel();

      if (!location) return target;
      url = new URL(location, target).href;
    }

    return new URL(url);
  }

  /** A meeting point: each of `n` flows waits at it until all have arrived, then they go on together. */
  const barrier = (n: number) => {
    let seen = 0,
      open!: () => void;

    const gate = new Promise<void>((resolve) => {
      open = resolve;
    });

    return async () => {
      if (++seen === n) open();
      await gate;
    };
  };

  let secondUp = false;

  /** A second server on the same database, as a second pod would be (started once). */
  const second = async () => {
    if (!secondUp) {
      await c.stack.startSecond();
      secondUp = true;
    }

    return c.stack.secondBase;
  };

  const outcome = (r: Linked) => ({ link: r.landed.searchParams.get('microsoftLink'), error: r.landed.searchParams.get('error') });

  const succeeded = (r: Linked, what: string) =>
    assert.deepEqual(outcome(r), { link: 'done', error: null }, `${what}: landed at ${r.landed.href} (${r.status ?? 'redirect'})`);

  const refusedWith = (r: Linked, code: string, what: string) => {
    assert.equal(r.landed.origin, w.base, `${what}: left at ${r.landed.href}`);
    assert.ok(!r.landed.pathname.startsWith('/api/'), `${what}: left on ${r.landed.pathname} (${r.status})`);
    assert.deepEqual(outcome(r), { link: 'failed', error: code }, `${what}: landed at ${r.landed.href}`);
  };

  // ---- browser helpers
  /** A space with one page that `actor` may edit, so the sidebar has somewhere to stand. Returns the page's path. */
  async function home(actor: Actor) {
    const space = w.ok(await w.http('/api/spaces', 'POST', { name: `Linking ${randomUUID().slice(0, 6)}` }, { cookie: w.admin.cookie }), 'space');
    w.ok(await w.http(`/api/nodes/${space.id}/grants/user/${actor.id}`, 'PUT', { role: 'editor' }, { cookie: w.admin.cookie }), 'grant');
    const made = w.ok(await w.http('/api/pages', 'POST', { parent: space.id, title: 'Quarterly planning', kind: 'doc' }, { cookie: w.admin.cookie }), 'page');
    w.ok(await w.http(`/api/pages/${made.id}`, 'PUT', { markdown: '# Quarterly planning\n\nBudget review notes.' }, { cookie: w.admin.cookie }), 'write page');

    return { path: `/s/${space.slug}/p/${made.id}`, spaceId: space.id as string, pageId: made.id as string };
  }

  const dialog = (page: Page) => page.getByRole('dialog');

  async function openSettings(page: Page) {
    await page.getByRole('button', { name: 'User menu', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
    await dialog(page).waitFor();
  }

  const linkButton = (page: Page) => dialog(page).getByRole('button', { name: LINK });

  async function signedIn(actor: Actor, path: string) {
    const page = await b.page({ actor });
    await b.goto(page, path);
    await page.getByRole('button', { name: 'User menu', exact: true }).waitFor();

    return page;
  }

  /** Clicks the button with `identity` staged and waits until the browser is back on the app with Settings open. */
  async function linkInBrowser(page: Page, identity: Identity) {
    await openSettings(page);
    await linkButton(page).waitFor();
    f.nextSignIn(identity);
    await linkButton(page).click();
    await page.waitForURL(
      (u) => u.origin === b.base && !u.pathname.startsWith('/api/') && !u.searchParams.has('microsoftLink') && !u.searchParams.has('error'),
      { timeout: 60_000 },
    );
    await dialog(page).waitFor();
  }

  /** The error message in Settings; a missing one is a product failure (RED), not a harness timeout. */
  const alertIn = async (page: Page) => {
    const alert = dialog(page).getByRole('alert');

    try {
      await alert.waitFor({ timeout: 15_000 });
    } catch {
      assert.fail(
        `no error message in Settings at ${page.url()}; it shows: ${(
          await dialog(page)
            .innerText()
            .catch(() => 'no dialog')
        )
          .replace(/\s+/g, ' ')
          .slice(0, 300)}`,
      );
    }

    return (await alert.innerText()).replace(/\s+/g, ' ').trim();
  };

  return {
    w,
    c,
    b,
    entraOf,
    allFor,
    states,
    userRow,
    person,
    linkBody,
    startLink,
    linkHttp,
    replay,
    barrier,
    second,
    outcome,
    succeeded,
    refusedWith,
    home,
    dialog,
    openSettings,
    linkButton,
    signedIn,
    linkInBrowser,
    alertIn,
    f,
  };
}

export type LinkKit = ReturnType<typeof linkKit>;
