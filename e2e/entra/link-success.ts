// L1, L4, L5, L6, L22: the link that works, and what it enables (delegated tokens, Microsoft sign-in, the tenant).

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Case } from '../theme/evidence.ts';
import { note } from '../theme/evidence.ts';
import { APP_ID, TENANT } from './fakeEntra.ts';
import { sleep } from './world.ts';
import { LINKED, LABEL, shout, LINK_CALLER, type LinkKit } from './linkKit.ts';

export function successCases(k: LinkKit): Case[] {
  const { w, b, entraOf, userRow, person, linkHttp, succeeded, home, dialog, openSettings, linkButton, signedIn, linkInBrowser, f } = k;

  return [
    {
      id: 'L1',
      name: 'Microsoft on: a password user sees the Microsoft row with Link Microsoft account; no entra row exists',
      run: async () => {
        const actor = await person('settings-row');
        const { path } = await home(actor);
        const page = await signedIn(actor, path);
        await openSettings(page);
        await linkButton(page).waitFor();
        await b.shot(page, 'link-settings-unlinked');
        assert.ok((await dialog(page).innerText()).includes(LABEL), 'the row has no label');
        assert.equal(await dialog(page).getByText(LINKED).count(), 0);
        assert.deepEqual(await entraOf(actor.id), []);
      },
    },

    {
      id: 'L4',
      name: 'same email in other letter case, allowed tenant: one entra row (lowercase oid, the user, the tid); back on the same path with Settings showing linked and a clean address',
      run: async () => {
        const actor = await person('dana');
        const before = await userRow(actor.id);
        const oid = randomUUID();
        const { path } = await home(actor);
        const page = await signedIn(actor, `${path}?view=notes#budget`);
        await linkInBrowser(page, { email: shout(actor.email), oid, name: 'Dana Price (Microsoft)' });
        await dialog(page).getByText(LINKED).waitFor();
        await b.shot(page, 'link-linked');
        const url = new URL(page.url());
        assert.equal(url.pathname, path, `landed on ${page.url()}`);

        for (const p of ['microsoftLink', 'error', 'error_description']) assert.equal(url.searchParams.has(p), false, `the address keeps ${p}: ${page.url()}`);
        assert.equal(url.searchParams.get('view'), 'notes', 'another parameter was lost');
        assert.equal(url.hash, '#budget', 'the fragment was lost');
        assert.equal(await dialog(page).getByRole('alert').count(), 0, 'an error shows after a link that worked');
        assert.equal(await linkButton(page).count(), 0, 'the button is still offered');
        const rows = await w.rows("SELECT user_id, account_id, tenant_id FROM accounts WHERE provider_id = 'entra' AND account_id = $1", [oid.toLowerCase()]);
        assert.deepEqual(rows, [{ user_id: actor.id, account_id: oid.toLowerCase(), tenant_id: TENANT }]);
        assert.equal(await w.count("SELECT count(*) n FROM accounts WHERE user_id = $1 AND provider_id = 'entra'", [actor.id]), 1);
        assert.equal(await userRow(actor.id), before, "the link changed the user's name or email");
      },
    },

    {
      id: 'L5',
      name: 'after a link, an Entra delegated token for that oid is accepted on /mcp as that user',
      run: async () => {
        const actor = await person('teams');
        const oid = randomUUID();
        const own = await home(actor);
        const other = await person('teams-neighbour');
        const theirs = await home(other);
        const token = f.accessToken({ oid, azp: LINK_CALLER, scp: 'Sotai.Write', aud: `api://${APP_ID}` });
        const mcp = (body: unknown) => w.http('/mcp', 'POST', body, { token, headers: { Accept: 'application/json, text/event-stream' } });

        const initialize = {
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'entra-gate-link', version: '1' } },
        };

        assert.equal((await mcp(initialize)).status, 401, 'control: the token is refused before the link');
        succeeded(await linkHttp(actor, { email: actor.email, oid }), 'link');
        assert.equal((await mcp(initialize)).status, 200, 'the token is refused after the link');

        const read = async (id: string) => {
          const wire = await mcp({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'sotai_read_page', arguments: { id } } });

          const text =
            wire.text
              .split('\n')
              .filter((l) => l.startsWith('data:'))
              .map((l) => l.slice(5))
              .join('') || wire.text;

          return JSON.parse(text).result as { isError?: boolean; structuredContent?: { id?: string } };
        };

        const mine = await read(own.pageId);
        assert.notEqual(mine.isError, true, "the token cannot read the linked user's page");
        assert.equal(mine.structuredContent?.id, own.pageId);
        assert.equal((await read(theirs.pageId)).isError, true, "the token reads another user's page: it does not act as the linked user");
      },
    },

    {
      id: 'L6',
      name: 'after a link, a Microsoft sign-in with that identity signs in as the same user and creates no user',
      run: async () => {
        const actor = await person('returning');
        const oid = randomUUID();
        succeeded(await linkHttp(actor, { email: actor.email, oid }), 'link');
        const users = await w.count('SELECT count(*) n FROM users');
        const sso = await w.ssoHttp({ email: actor.email, oid });
        assert.equal(sso.user?.id, actor.id, `the Microsoft sign-in is ${sso.user?.id ?? 'no session'}, landed at ${sso.landed}`);
        assert.equal(await w.count('SELECT count(*) n FROM users'), users, 'a user was created');
      },
    },

    {
      id: 'L22',
      name: 'a linked row gets its tenant and a Graph email-proof read for its oid, as a sign-in does',
      run: async () => {
        const actor = await person('proof');
        const oid = randomUUID();
        f.addUser(actor.email, { id: oid });
        const mark = f.mark();
        succeeded(await linkHttp(actor, { email: actor.email, oid }), 'link');
        assert.deepEqual(
          (await entraOf(actor.id)).map((r) => [r.account_id, r.tenant_id]),
          [[oid, TENANT]],
        );
        let reads: ReturnType<typeof f.since> = [];

        for (let i = 0; i < 20 && reads.length === 0; i++) {
          reads = f.since(mark, new RegExp(`^/v1\\.0/users/${oid}`));

          if (!reads.length) await sleep(250);
        }

        assert.ok(
          reads.length > 0,
          `no Graph read for the oid after the link; requests: ${f
            .since(mark)
            .map((r) => r.path)
            .join(', ')}`,
        );
        note(
          `Graph reads after the link: ${f
            .since(mark)
            .map((r) => `${r.method} ${r.path.split('?')[0]} ${r.status}`)
            .join(', ')}`,
        );
      },
    },
  ];
}
