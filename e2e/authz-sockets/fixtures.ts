import { afterEach, beforeAll, test } from 'vitest';
import * as c from './client.ts';

// Item ids come from FAILURE-LIST.md. Every case builds its own space and
// users, so cases share the server but no access state.
export const item = (id: string, name: string, run: () => Promise<void>, timeout = 90_000) => test(`[${id}] ${name}`, run, timeout);

export let admin: c.Person;

export function setup() {
  beforeAll(async () => { admin = await c.admin(); }, 60_000);
  afterEach(() => c.closeAll());
}

// A space created by the admin (its manager, rule 30) with one page.
export async function spaceWithPage(title = 'Live page') {
  const spaceId = await c.space(admin.cookie);
  const pageId = await c.page(admin.cookie, spaceId, title);

  return { spaceId, pageId };
}

export async function member(spaceId: string, role: string | undefined, label: string) {
  const p = await c.person(admin.cookie, label);

  if (role) await c.grant(admin.cookie, spaceId, `user/${p.id}`, role);

  return p;
}
