// S9 (a deep link survives Microsoft sign-in) and S10 (an MCP authorization
// continues after the password sign-in).

import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import type { Case } from '../theme/evidence.ts';
import type { Ctx } from './types.ts';
import { okRun, mailOf } from './syncUtil.ts';
import { BOOTSTRAP_EMAIL } from './stack.ts';
import { TOGGLE, emailField, microsoftButton } from './signinUi.ts';
import { PASSWORD, type World } from './world.ts';

export function flowCases(w: World, c: Ctx): Case[] {
  const b = c.browser;

  return [
    { id: 'S9', name: 'a deep link (path, query, fragment) survives the Microsoft round trip and the page opens', run: async () => {
      const person = w.graphUser('deep');
      await okRun(w, 'provision the person'); // the account exists and is bound to the object id, as in production
      const space = w.ok(await w.http('/api/spaces', 'POST', { name: `Deep space ${person.id.slice(0, 6)}` }, { cookie: w.admin.cookie }), 'space');
      const synced = (await w.scimUsers()).find((u) => u.externalId === person.id)!;
      w.ok(await w.http(`/api/nodes/${space.id}/grants/user/${synced.id}`, 'PUT', { role: 'viewer' }, { cookie: w.admin.cookie }), 'grant');
      const made = w.ok(await w.http('/api/pages', 'POST', { parent: space.id, title: 'Deep link page', kind: 'doc' }, { cookie: w.admin.cookie }), 'page');
      w.ok(await w.http(`/api/pages/${made.id}`, 'PUT', { markdown: '# Deep link page\n\nYou arrived by a link.' }, { cookie: w.admin.cookie }), 'write');
      const link = `/s/${space.slug}/p/${made.id}?probe=1#arrived`;
      const page = await b.page();
      await b.goto(page, link);
      await microsoftButton(page).waitFor();
      assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, `/s/${space.slug}/p/${made.id}?probe=1`, 'control: the sign-in screen sits on the link');
      c.fake.nextSignIn({ email: mailOf(person), oid: person.id, name: person.displayName ?? 'Deep' });
      await microsoftButton(page).click();
      await page.waitForURL((u) => u.origin === b.base && !u.pathname.startsWith('/api/auth/'), { timeout: 30_000 });
      await page.waitForTimeout(3000);
      await b.shot(page, 'deep-link-after-microsoft');
      const url = new URL(page.url());
      const shown = await page.locator('body').innerText();
      assert.equal(url.pathname, `/s/${space.slug}/p/${made.id}`, `landed on ${page.url()}; the screen says: ${shown.replace(/\s+/g, ' ').slice(0, 300)}`);
      assert.ok(shown.includes('You arrived by a link.'), `the page did not open at ${page.url()}: ${shown.replace(/\s+/g, ' ').slice(0, 300)}`);
      assert.equal(url.searchParams.get('probe'), '1', 'the query survives');
      assert.equal(url.hash, '#arrived', 'the fragment survives');
      assert.equal(url.searchParams.has('error'), false);
    } },

    { id: 'S10', name: 'an MCP authorization sent to the sign-in screen continues after the password sign-in, and the token works', run: async () => {
      const meta = w.ok(await w.http('/.well-known/oauth-authorization-server'), 'OAuth discovery');
      const redirect = `${b.base}/gate-callback`;
      const client = w.ok(await w.http(meta.registration_endpoint, 'POST', { client_name: 'Entra gate MCP client', redirect_uris: [redirect], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' }), 'register client');
      const verifier = randomBytes(32).toString('base64url'), state = randomBytes(12).toString('hex');
      const query = new URLSearchParams({ client_id: client.client_id, redirect_uri: redirect, response_type: 'code', scope: 'read write', resource: `${b.base}/mcp`, state, code_challenge_method: 'S256', code_challenge: createHash('sha256').update(verifier).digest('base64url') });
      const page = await b.page();
      await page.goto(`${meta.authorization_endpoint}?${query}`);
      await microsoftButton(page).waitFor();
      await b.shot(page, 'mcp-sign-in');
      await page.getByRole('button', { name: TOGGLE }).click();
      await emailField(page).fill(BOOTSTRAP_EMAIL);
      await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
      await page.locator('form button[type="submit"]').click();
      let code: string | null = null;

      for (let i = 0; i < 60 && !code; i++) {
        const url = new URL(page.url());
        code = url.pathname === '/gate-callback' ? url.searchParams.get('code') : null;

        if (!code) {
          const allow = page.getByRole('button', { name: /allow|accept|approve|authorize/i });

          if (await allow.count()) await allow.first().click().catch(() => undefined);
          await page.waitForTimeout(500);
        }
      }

      await b.shot(page, 'mcp-after-sign-in');
      assert.ok(code, `the authorization did not continue after the sign-in; the browser is at ${page.url()}`);
      assert.equal(new URL(page.url()).searchParams.get('state'), state);
      const token = await fetch(meta.token_endpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', client_id: client.client_id, code, code_verifier: verifier, redirect_uri: redirect, resource: `${b.base}/mcp` }) });
      const issued = await token.json() as { access_token?: string };
      assert.ok(issued.access_token, `token exchange: ${token.status}`);
      const mcp = await w.http('/mcp', 'POST', { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'entra-gate', version: '1' } } }, { token: issued.access_token, headers: { Accept: 'application/json, text/event-stream' } });
      assert.equal(mcp.status, 200, `MCP with the new token: ${mcp.status} ${mcp.text.slice(0, 100)}`);
    } },
  ];
}
