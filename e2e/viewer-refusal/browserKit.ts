// Shared pieces of the browser cases.
import { test, type Browser, type BrowserContext } from '@playwright/test';
import * as b from './browser.ts';

const contexts: BrowserContext[] = [];

/** Closes every context a case opened; each spec file calls it once. */
export function setupWorlds() {
  test.afterEach(async () => { for (const ctx of contexts.splice(0)) await ctx.close(); });
}

export async function world(browser: Browser, opts: Parameters<typeof b.newWorld>[1] = {}) {
  const w = await b.newWorld(browser, opts);
  contexts.push(w.context);

  return w;
}

export const leave = async (w: b.World) => { await b.spaNavigate(w.page, `/s/${w.spaceId}`); await w.page.waitForTimeout(5_000); };

/** After a refusal the editor is promoted again and has not reconnected: the retained work must still be there. */
export async function refusedThenPromoted(w: b.World, kind: b.Edit) {
  const local = await b.demotedEditorReconnects(w, kind);
  await w.page.waitForTimeout(6_000);
  await leave(w);
  await b.expectRefusalFrame(w);
  await b.demote(w, 'editor');
  await w.page.waitForTimeout(3_000);
  await b.expectRetained(w, local, 'after edit access returned but before a fresh connection');

  return local;
}
