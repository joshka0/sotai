// L1-L30: "Link Microsoft account". A signed-in user links a Microsoft identity to their own account through
// /api/auth/link-social, the fake Microsoft and the real callback. The HTTP cases follow the same redirects a browser
// follows; the browser cases click the real button in Settings. The helpers are in linkKit.ts.

import assert from 'node:assert/strict';
import type { Case } from '../theme/evidence.ts';
import type { Ctx } from './types.ts';
import type { World } from './world.ts';
import { LABEL, LINK, linkKit } from './linkKit.ts';
import { refusalCases } from './link-refusals.ts';
import { raceCases } from './link-races.ts';
import { successCases } from './link-success.ts';
import { screenCases } from './link-screen.ts';

export { LINK_ENV } from './linkKit.ts';

/** The security cases first, then the races, the link that works, and the screen. */
export function linkCases(w: World, c: Ctx): Case[] {
  const k = linkKit(w, c);

  return [...refusalCases(k), ...raceCases(k), ...successCases(k), ...screenCases(k)];
}


/** L2: Microsoft is off. */
export function linkOffCases(w: World, c: Ctx): Case[] {
  const b = c.browser;

  return [
    { id: 'L2', name: 'Microsoft off: no Microsoft row in Settings; POST /link-social {provider:entra} is 404 and writes no row', run: async () => {
      const actor = await w.localAccount('no-microsoft');
      const space = w.ok(await w.http('/api/spaces', 'POST', { name: 'Offline space' }, { cookie: w.admin.cookie }), 'space');
      w.ok(await w.http(`/api/nodes/${space.id}/grants/user/${actor.id}`, 'PUT', { role: 'editor' }, { cookie: w.admin.cookie }), 'grant');
      const page = await b.page({ actor });
      await b.goto(page, `/s/${space.slug}`);
      await page.getByRole('button', { name: 'User menu', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
      await page.getByRole('dialog').getByText('Language').first().waitFor();
      await page.waitForTimeout(1500);
      await b.shot(page, 'link-off-settings');
      const shown = await page.getByRole('dialog').innerText();
      assert.equal(shown.includes(LABEL), false, 'a Microsoft row shows');
      assert.equal(shown.includes(LINK), false, 'the link button shows');
      const wire = await w.http('/api/auth/link-social', 'POST', { provider: 'entra', callbackURL: `${w.base}/` }, { cookie: actor.cookie });
      assert.equal(wire.status, 404, `link-social: ${wire.status} ${wire.text.slice(0, 200)}`);
      assert.equal(await w.count("SELECT count(*) n FROM accounts WHERE provider_id = 'entra'"), 0);
    } },
  ];
}
