// AF21 print gate fixture: a space with a viewer, pages whose body an editor stores through the product route,
// and the two print URLs (the page route and the single-use ticket). Product routes only.
import { world } from './fixture.ts';
import type { Person, World } from './world.ts';

export interface PrintKit { w: World; space: string; viewer: Person }

let printKit: Promise<PrintKit> | undefined;

export function printWorld(): Promise<PrintKit> {
  printKit ??= (async () => {
    const w = world();
    const space = await w.space(w.admin, 'Print space');
    const viewer = await w.person('PrintViewer');
    await w.grant(space, 'user', viewer.id, 'viewer');

    return { w, space, viewer };
  })();

  return printKit;
}

/** A page in `space` whose body is `markdown`, written by the administrator with PUT /api/pages/:id. */
export async function storedPage(w: World, space: string, title: string, markdown: string): Promise<{ id: string }> {
  const page = await w.page(w.admin, space, '', `${title} ${w.unique('')}`);
  const put = await w.http(`/api/pages/${page.id}`, 'PUT', { markdown }, w.as(w.admin));

  if (put.status !== 200) throw new Error(`fixture page body: HTTP ${put.status} ${put.text.slice(0, 200)}`);

  return { id: page.id };
}

/** The page route, opened with the viewer's session. */
export const pageRoute = (w: World, id: string) => async () => `${w.base}/api/pages/${id}/print`;

/** A fresh single-use ticket URL on every call, minted with the viewer's session. */
export const ticketRoute = (w: World, id: string, viewer: Person) => async () => {
  const minted = await w.http(`/api/pages/${id}/print?ticket=1`, 'GET', undefined, w.as(viewer));

  if (minted.status !== 200 || typeof minted.body?.url !== 'string') throw new Error(`fixture print ticket: HTTP ${minted.status} ${minted.text.slice(0, 200)}`);

  return minted.body.url as string;
};
