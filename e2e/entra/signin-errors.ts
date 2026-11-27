// S6, S7, S8: the error codes a Microsoft sign-in can end with. The code list is
// read from Better Auth's own files and from the server's sign-in sources at run
// time, not copied from the screen's table. Four codes are also produced by a real
// round trip through the fake Microsoft and the real callback.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Case } from '../theme/evidence.ts';
import { note } from '../theme/evidence.ts';
import { OTHER_TENANT } from './fakeEntra.ts';
import type { Ctx } from './types.ts';
import { ROOT } from './stack.ts';
import { MICROSOFT, alertText, microsoftButton } from './signinUi.ts';
import { email, type World } from './world.ts';

const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');

/** Every `?error=` code the callback can append: Better Auth's names, the server's refusals, and RFC 6749 section 4.1.2.1. */
export function callbackCodes(): string[] {
  const betterAuth = 'node_modules/better-auth/dist';
  const codes = new Set<string>();

  for (const m of read(`${betterAuth}/oauth2/errors.mjs`).matchAll(/^\t[A-Z_]+: "([a-z_]+)"/gm)) codes.add(m[1]);

  for (const m of read(`${betterAuth}/oauth2/link-account.mjs`).matchAll(/error: "([a-z ]+)"/g)) codes.add(m[1].replaceAll(' ', '_'));

  for (const m of read(`${betterAuth}/api/routes/callback.mjs`).matchAll(/error: "([a-z_]+)"/g)) codes.add(m[1]);

  for (const m of read('server/auth/signupPolicy.ts').matchAll(/error: '([a-z_]+)'/g)) if (!m[1].startsWith('invitation')) codes.add(m[1]);

  for (const m of read('server/auth/betterAuth.ts').matchAll(/(?:error|code): '([a-zA-Z_]+)'/g)) if (!m[1].startsWith('invitation')) codes.add(m[1]);

  for (const rfc of ['invalid_request', 'unauthorized_client', 'access_denied', 'unsupported_response_type', 'invalid_scope', 'server_error', 'temporarily_unavailable']) codes.add(rfc);
  codes.add('state_not_found'); // callback.mjs builds this one by hand
  // State parsing (R8): a failed parse redirects with the StateError code; oauth2/state.mjs renames state_security_mismatch to state_mismatch, and state_generation_error only happens when a sign-in starts.
  assert.match(read(`${betterAuth}/oauth2/state.mjs`), /state_security_mismatch" \? "state_mismatch"/, 'Better Auth no longer renames state_security_mismatch: update this extractor');

  for (const file of ['state.mjs', 'oauth2/state.mjs']) for (const m of read(`${betterAuth}/${file}`).matchAll(/code: "(state_[a-z_]+)"/g)) if (!['state_security_mismatch', 'state_generation_error'].includes(m[1])) codes.add(m[1]);

  return [...codes].sort();
}

export function errorCases(w: World, c: Ctx): Case[] {
  const b = c.browser;
  const f = w.fake;

  /** Click the Microsoft button with `identity` staged; returns the page after the round trip. */
  async function roundTrip(identity: Parameters<typeof f.nextSignIn>[0], at = '/') {
    const page = await b.page();
    await b.goto(page, at);
    f.nextSignIn(identity);
    const start = page.url();
    await microsoftButton(page).click();
    await page.waitForURL((u) => u.origin === b.base && u.href !== start, { timeout: 60_000 });
    await page.waitForLoadState('load');
    await page.waitForTimeout(1500);

    return page;
  }

  const generic = async () => {
    const page = await b.page();
    await b.goto(page, `/?error=${randomUUID().slice(0, 8)}`);

    return (await alertText(page)).replace(/Error code:.*/, '').trim();
  };

  return [
    { id: 'S6', name: 'a real round trip for each outcome the server decides shows its own message: cancelled, wrong organisation, account exists, disabled', run: async () => {
      const genericText = await generic();
      const local = await w.localAccount('existing');
      const seen = new Map<string, string>();

      const check = async (label: string, page: Awaited<ReturnType<typeof roundTrip>>, pattern: RegExp) => {
        await b.shot(page, label);

        if (new URL(page.url()).pathname.startsWith('/api/auth/')) assert.fail(`${label}: the browser is left on ${page.url().split('?')[0]} and shows: ${(await page.locator('body').innerText()).slice(0, 200)}`);
        const text = await alertText(page);
        assert.ok(!page.url().includes('error='), `${label}: the error stays in the address bar (${page.url()})`);
        assert.notEqual(text, genericText, `${label}: shows the generic text`);
        assert.doesNotMatch(text, /Error code:/, `${label}: a known outcome shows an unknown-code line`);
        assert.match(text, pattern, `${label}: ${text}`);

        for (const [other, t] of seen) assert.notEqual(text, t, `${label} and ${other} share one message`);
        seen.set(label, text);
      };

      await check('cancelled', await roundTrip({ email: email('cancel'), oid: randomUUID(), mode: 'cancel' }), /cancel|approve/i);
      await check('tenant', await roundTrip({ email: email('tenant'), oid: randomUUID(), tenant: OTHER_TENANT }), /organi[sz]ation.*not allowed/i);

      const usersBefore = await w.count('SELECT count(*) n FROM users');
      const exists = await roundTrip({ email: local.email, oid: randomUUID() });
      await check('account-exists', exists, /already exists/i);
      assert.match(seen.get('account-exists')!, /email and password/i, 'it tells the user the way in');
      // The message must be what the server did: no new account, no link, and the password still works.
      assert.equal(await w.count('SELECT count(*) n FROM users'), usersBefore, 'the refused sign-in created an account');
      assert.equal((await w.passwordLogin(local.email)).status, 200, 'the password account still works, as the message says');

      const person = { email: email('disabled'), oid: randomUUID() };
      const first = await w.ssoHttp(person);
      assert.ok(first.user, 'control: this Microsoft identity signs in');
      w.ok(await w.http(`/api/users/${first.user.id}`, 'PATCH', { disabled: true }, { cookie: w.admin.cookie }), 'disable the user');
      await check('disabled', await roundTrip(person), /disabled/i);
      note(`4 round trips, messages: ${[...seen.keys()].join(', ')}`);
    } },

    { id: 'R10', name: 'a disabled user who completes a Microsoft sign-in is sent to the sign-in screen with ?error=ACCOUNT_DISABLED, not left on a raw 401; no session is made', run: async () => {
      const person = { email: email('disabled-callback'), oid: randomUUID() };
      const first = await w.ssoHttp(person);
      assert.ok(first.user, 'control: this Microsoft identity signs in while enabled');
      assert.equal(new URL(first.landed).searchParams.get('error'), null, 'control: an enabled user lands without an error');
      w.ok(await w.http(`/api/users/${first.user.id}`, 'PATCH', { disabled: true }, { cookie: w.admin.cookie }), 'disable the user');
      const sessions = () => w.count('SELECT count(*) n FROM sessions WHERE user_id = $1', [first.user!.id]);
      const accountBefore = (await w.rows('SELECT updated_at FROM accounts WHERE user_id = $1 AND provider_id = $2', [first.user.id, 'entra']))[0].updated_at;
      const before = await sessions();
      const again = await w.ssoHttp(person);
      const landed = new URL(again.landed);
      assert.equal(landed.origin, w.base, `the browser is sent back to the app, not left at ${again.landed.split('?')[0]}`);
      assert.ok(!landed.pathname.startsWith('/api/'), `the browser is left on ${landed.pathname}`);
      assert.equal(landed.searchParams.get('error'), 'ACCOUNT_DISABLED', `landed at ${again.landed}`);
      assert.ok(!again.user, 'no session for a disabled user');
      assert.equal(await sessions(), before, 'the refused sign-in made a session');
      assert.deepEqual((await w.rows('SELECT updated_at FROM accounts WHERE user_id = $1 AND provider_id = $2', [first.user.id, 'entra']))[0].updated_at, accountBefore, 'the personal-data fence: the refused sign-in wrote the account tokens');
    } },

    { id: 'S6', name: 'every code the callback can append shows a message of its own, not the generic text', run: async () => {
      const genericText = await generic();
      const codes = callbackCodes();
      assert.ok(codes.length >= 25, `only ${codes.length} codes found in the sources; the extractor is broken: ${codes.join(',')}`);

      for (const must of ['access_denied', 'tenant_not_allowed', 'account_not_linked', 'ACCOUNT_DISABLED', 'state_not_found', 'state_mismatch', 'state_invalid', 'unable_to_update_account', 'invalid_code', 'email_not_found']) assert.ok(codes.includes(must), `the extractor missed ${must}`);
      const page = await b.page();
      const generics: string[] = [];

      for (const code of codes) {
        await page.goto(new URL(`/?error=${encodeURIComponent(code)}`, b.base).href);
        const text = await alertText(page);

        if (text.replace(/Error code:.*/, '').trim() === genericText) generics.push(code);
      }

      assert.deepEqual(generics, [], `these codes show the generic text: ${generics.join(', ')}`);
      note(`${codes.length} codes: ${codes.join(' ')}`);
    } },

    { id: 'S7', name: 'an unknown code shows the generic text and the code', run: async () => {
      const page = await b.page();
      await b.goto(page, '/?error=weird_code_42');
      const text = await alertText(page);
      assert.match(text, /Could not sign in with Microsoft/);
      assert.match(text, /weird_code_42/, 'the code is shown so a user can report it');
      const long = 'x'.repeat(500);
      await page.goto(new URL(`/?error=${long}`, b.base).href);
      assert.ok((await alertText(page)).length < 400, 'a very long code does not flood the screen');
      await page.goto(new URL('/?error=%3Cb%3Ebold%3C%2Fb%3E', b.base).href);
      assert.equal(await page.locator('[role="alert"] b').count(), 0, 'the code is text, not markup');
    } },

    { id: 'S8', name: 'the error leaves the address bar after load; a reload shows no error; other parameters stay', run: async () => {
      const page = await b.page();
      await b.goto(page, '/s/docs/p/abc?keep=1&error=access_denied&error_description=declined#section');
      await alertText(page);
      await page.waitForFunction(() => !location.search.includes('error'));
      const url = new URL(page.url());
      assert.equal(url.searchParams.has('error'), false); assert.equal(url.searchParams.has('error_description'), false);
      assert.equal(url.searchParams.get('keep'), '1', 'other parameters stay');
      assert.equal(url.pathname, '/s/docs/p/abc'); assert.equal(url.hash, '#section');
      await page.reload();
      await microsoftButton(page).waitFor();
      assert.equal(await page.getByRole('alert').count(), 0, 'a reload shows the error again');
      assert.equal(new URL(page.url()).searchParams.has('error'), false);
      void MICROSOFT;
    } },
  ];
}
