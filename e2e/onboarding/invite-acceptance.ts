import assert from 'node:assert/strict';
import { expect as check, type Page } from '@playwright/test';
import { z } from 'zod';
import { createSpace, PASSWORD } from './api.ts';
import { COMBOS, Gate } from './gate.ts';
import { save } from '../theme/evidence.ts';

/** Every case makes its own spaces and invites, so no other case renames or uses them. */
const tag = Date.now().toString(36).slice(-5);

const ACCEPT = 'Accept and sign in';

const field = (page: Page, label: string | RegExp) => page.getByLabel(label, { exact: typeof label === 'string' });

/** A real invite for one address, made by the admin through the API as the invite dialog does. */
export async function newInvite(g: Gate, email: string, grants: { node: string; role: string }[]) {
  const created = await g.admin.json('/api/invites', 'POST', { email, grants });

  return { id: z.string().parse(created.id), token: new URL(z.string().parse(created.url)).pathname.split('/').pop()! };
}

export const invitePath = (token: string) => `/invite/${token}`;

export function inviteAcceptance(g: Gate) {
  g.test(
    'A5',
    'IN-20/25/26/30/35 a real invite made by an admin is accepted by a new person, who lands on the invited space signed in, and the used link says so',
    async () => {
      const name = `Invite welcome ${tag}`;
      const slug = await createSpace(g.admin, name);
      const email = `invite.new.${tag}@example.com`;
      const { token } = await newInvite(g, email, [{ node: slug, role: 'editor' }]);
      await g.withPage(null, async (page) => {
        await g.browser.goto(page, invitePath(token));
        await check(page.getByRole('heading', { level: 1, name: 'Gate Admin invited you' })).toBeVisible();
        await check(page.getByText(`to: «${name}» (Editor)`)).toBeVisible();
        await check(field(page, 'Email')).toBeDisabled();
        await check(field(page, 'Email')).toHaveValue(email);
        await check(field(page, 'Name')).toBeFocused();
        const accept = page.getByRole('button', { name: ACCEPT, exact: true });
        await check(accept).toBeDisabled();
        await field(page, 'Name').fill('  New Person  ');
        await field(page, /^Username/).fill(`@New.Person${tag}`);
        await check(page.getByText(`Will be saved as @new.person${tag}`)).toBeVisible();
        await check(accept).toBeDisabled();
        await field(page, /^Password/).fill('short');
        await check(accept).toBeDisabled();
        await field(page, /^Password/).fill(PASSWORD);
        await check(accept).toBeEnabled();
        await g.browser.shot(page, 'invite-form');
        const posted = page.waitForRequest((request) => request.method() === 'POST' && new URL(request.url()).pathname === `/api/invite/${token}/accept`);
        await accept.click();
        const sent = JSON.parse((await posted).postData() ?? '{}') as Record<string, unknown>;
        assert.deepEqual({ name: sent.name, email: sent.email, username: sent.username }, { name: 'New Person', email, username: `new.person${tag}` });
        assert.equal(await g.browser.onSpaceHome(page, slug), slug);

        const state = z
          .object({ user: z.object({ email: z.string() }).nullable(), memberships: z.record(z.string(), z.string()) })
          .parse(await page.evaluate(() => fetch('/api/auth/state').then((r) => r.json())));

        assert.equal(state.user?.email, email);
        assert.equal(state.memberships[slug], 'editor');
        await page.goBack().catch(() => undefined);
        assert.ok(!new URL(page.url()).pathname.startsWith('/invite/'), 'Back did not return to the invite screen');
        await g.browser.shot(page, 'invite-accepted');
      });
      await g.withPage(null, async (page) => {
        await g.browser.goto(page, invitePath(token));
        await check(page.getByText('This invite link has already been used.')).toBeVisible();
        await check(page.getByLabel('Name', { exact: true })).toHaveCount(0);
        await check(page.getByRole('button', { name: ACCEPT })).toHaveCount(0);
        await g.browser.shot(page, 'invite-used');
      });
    },
  );

  g.test('A5', 'IN-07 a wrong token, a revoked invite and an expired invite each say why and show no form', async () => {
    const slug = await createSpace(g.admin, `Invite revoked ${tag}`);
    const revoked = await newInvite(g, `invite.revoked.${tag}@example.com`, [{ node: slug, role: 'viewer' }]);
    await g.admin.json(`/api/invites/${revoked.id}`, 'DELETE');
    const expiring = await newInvite(g, `invite.expiring.${tag}@example.com`, [{ node: slug, role: 'viewer' }]);

    for (const [route, text] of [
      [invitePath(`no-such-token-${tag}`), "This invite wasn't found."],
      [invitePath(revoked.token), 'This invite link was revoked.'],
    ] as const) {
      await g.withPage(null, async (page) => {
        await g.browser.goto(page, route);
        await check(page.getByText(text)).toBeVisible();
        await check(page.getByLabel('Name', { exact: true })).toHaveCount(0);
        await check(page.getByRole('heading', { level: 1 })).toHaveCount(0);
      });
    }

    // The server refuses an invite that is already past its end, so the expired answer is the server's own words, replayed.
    await g.withPage(null, async (page) => {
      await page.route(
        (url) => url.pathname === `/api/invite/${expiring.token}`,
        (route) => route.fulfill({ status: 200, json: { valid: false, reason: 'expired', email: null, spaces: [], invitedBy: '' } }),
      );
      await g.browser.goto(page, invitePath(expiring.token));
      await check(page.getByText('This invite link has expired.')).toBeVisible();
      await check(page.getByLabel('Name', { exact: true })).toHaveCount(0);
      await g.browser.shot(page, 'invite-expired');
    });
  });

  g.test(
    'A5',
    'IN-01/04 the invite shows Loading while its read is held, and a failed read shows the load failed text with no form and no sign out',
    async () => {
      const slug = await createSpace(g.admin, `Invite hold ${tag}`);
      const { token } = await newInvite(g, `invite.hold.${tag}@example.com`, [{ node: slug, role: 'viewer' }]);
      await g.withPage(null, async (page) => {
        let release: () => void = () => undefined;

        const held = new Promise<void>((resolve) => {
          release = resolve;
        });

        const isRead = (url: URL) => url.pathname === `/api/invite/${token}`;
        await page.route(isRead, async (route) => {
          await held;
          await route.continue();
        });
        const loading = page.goto(g.browser.url(invitePath(token)));
        await check(page.getByText('Loading…')).toBeVisible();
        await check(page.getByLabel('Name', { exact: true })).toHaveCount(0);
        release();
        await loading;
        await check(field(page, 'Name')).toBeVisible();
        await page.unroute(isRead);
        await page.route(isRead, (route) => route.fulfill({ status: 500, json: { error: 'database down' } }));
        await page.reload();
        await check(page.getByText('Could not load the invite.')).toBeVisible();
        await check(page.getByLabel('Name', { exact: true })).toHaveCount(0);
        await check(page.getByRole('button', { name: 'Continue' })).toHaveCount(0);
        await g.browser.shot(page, 'invite-load-failed');
      });
    },
  );

  g.test('A5', 'IN-31/32 a refused accept keeps the typed values and the form, and the next press accepts for real', async () => {
    const slug = await createSpace(g.admin, `Invite retry ${tag}`);
    const email = `invite.retry.${tag}@example.com`;
    const { token } = await newInvite(g, email, [{ node: slug, role: 'viewer' }]);
    await g.withPage(null, async (page) => {
      const isAccept = (url: URL) => url.pathname === `/api/invite/${token}/accept`;
      let posts = 0;
      let release: () => void = () => undefined;

      const held = new Promise<void>((resolve) => {
        release = resolve;
      });

      await page.route(isAccept, async (route) => {
        posts++;

        if (posts === 1) {
          await held;
          await route.fulfill({ status: 409, json: { error: 'a user with this email already exists' } });
        } else await route.continue();
      });
      await g.browser.goto(page, invitePath(token));
      await field(page, 'Name').fill('Retry Person');
      await field(page, /^Username/).fill(`retry${tag}`);
      await field(page, /^Password/).fill(PASSWORD);
      await page.getByRole('button', { name: ACCEPT, exact: true }).click();
      await check(page.getByRole('button', { name: 'Accepting…', exact: true })).toBeDisabled();
      await field(page, 'Name').press('Enter');
      assert.equal(posts, 1, 'one accept while the first is on its way');
      release();
      await check(page.getByRole('alert')).toHaveText('A user with this email already exists.');
      await check(field(page, 'Name')).toHaveValue('Retry Person');
      await check(field(page, /^Username/)).toHaveValue(`retry${tag}`);
      await check(field(page, /^Password/)).toHaveValue(PASSWORD);
      assert.ok(new URL(page.url()).pathname.startsWith('/invite/'), 'the visitor stays on the invite route');
      await page.getByRole('button', { name: ACCEPT, exact: true }).click();
      assert.equal(await g.browser.onSpaceHome(page, slug), slug);
    });
  });

  g.test('A5', 'IN-40/44 a signed-in visitor sees Sign out with no Continue and no form, and Sign out shows the sign-up form', async () => {
    const slug = await createSpace(g.admin, `Invite signed in ${tag}`);
    const existing = await g.inviteUser(`invite.existing.${tag}@example.com`, [{ node: slug, role: 'viewer' }]);
    const { token } = await newInvite(g, `invite.other.${tag}@example.com`, [{ node: slug, role: 'editor' }]);
    await g.withPage(existing, async (page) => {
      await g.browser.goto(page, invitePath(token));
      await check(page.getByText(/^You're already signed in as /)).toBeVisible();
      await check(page.getByText('This invite is for a new account. Sign out to accept it.')).toBeVisible();
      await check(page.getByRole('button', { name: 'Continue', exact: true })).toHaveCount(0);
      await check(page.getByLabel('Name', { exact: true })).toHaveCount(0);
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
      await check(field(page, 'Name')).toBeVisible();
      await check(page.getByRole('button', { name: 'Continue', exact: true })).toHaveCount(0);
      await g.browser.shot(page, 'invite-signed-out');
    });
  });

  for (const [mode, viewport] of COMBOS)
    g.test('A5', `IN-50/51 the invite form fits ${mode} ${viewport} with no sideways scroll, long names wrap, and a refused accept wraps too`, async () => {
      const long = `An invite lab space with a very long name that has to wrap inside the card ${tag}`;
      const slug = await createSpace(g.admin, long);
      const { token } = await newInvite(g, `invite.fit.${mode}.${viewport}.${tag}@example.com`, [{ node: slug, role: 'editor' }]);
      await g.withPage(
        null,
        async (page) => {
          await page.route(
            (url) => url.pathname === `/api/invite/${token}/accept`,
            (route) =>
              route.fulfill({ status: 400, json: { error: `the server rejected this very long explanation of why it did that ${'word '.repeat(30)}` } }),
          );
          await g.browser.goto(page, invitePath(token));
          await check(page.getByText(`«${long}»`, { exact: false })).toBeVisible();
          await field(page, 'Name').fill('Wide Person');
          await field(page, /^Username/).fill(`wide${tag}`);
          await field(page, /^Password/).fill(PASSWORD);
          await page.getByRole('button', { name: ACCEPT, exact: true }).click();
          await check(page.getByRole('alert')).toBeVisible();

          const geometry = await page.evaluate(() => {
            const card = document.querySelector('h1')?.parentElement;

            if (!(card instanceof HTMLElement)) throw new Error('card prerequisite');
            const box = card.getBoundingClientRect();

            return { page: document.documentElement.scrollWidth, viewport: innerWidth, left: box.left, right: box.right };
          });

          assert.ok(geometry.page <= geometry.viewport + 1, `page scrolls sideways ${geometry.page} > ${geometry.viewport}`);
          assert.ok(geometry.left >= 0 && geometry.right <= geometry.viewport + 1, 'the card stays inside the frame');
          save(g.c.folder, `invite-geometry-${mode}-${viewport}.json`, geometry);
          assert.deepEqual(await g.browser.layout(page, `invite-${mode}-${viewport}`), []);
          assert.equal(await page.evaluate(() => document.querySelector('[data-sotai-shell]') === null), true, 'the invite draws in its own frame');
          await g.browser.shot(page, `invite-${mode}-${viewport}`);
        },
        mode,
        viewport,
      );
    });
}
