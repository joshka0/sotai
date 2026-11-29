import { type World, as, marker } from './client.ts';

export type Spaces = { slug: string; id: string; name: string };

/** Spaces and people with distinct names so that a header or row can be found by its text. */
export async function fixture(w: World) {
  const [s1, s2, s3] = [await w.space('Alpha'), await w.space('Bravo'), await w.space('Charlie')];
  const [ana, ben] = [await w.person('ana'), await w.person('ben')];
  const key = `team-${marker('g').replace(/[^a-z0-9-]/g, '')}`;
  w.ok(await w.http('/api/groups', 'POST', { key, name: `Finance ${key}` }, as(w.admin)), 'create group');
  await w.grant(s1.id, ana, 'editor');
  await w.grant(s2.id, { id: 'everyone' }, 'viewer', 'group');

  return { s1, s2, s3, ana, ben, key };
}

export const writes = <T extends { method: string; url: string }>(requests: T[]) =>
  requests.filter((r) => r.method !== 'GET' && new URL(r.url).pathname.startsWith('/api/'));

/** Chooses `role` in the cell and returns the answer of the batch that saves it; the listener is set before the choice so that a fast answer is not missed. */
export async function saved(page: import('@playwright/test').Page, cell: import('@playwright/test').Locator, role: string) {
  const answer = page.waitForResponse((r) => r.url().includes('/api/admin/access/batch') && r.request().method() === 'POST');
  await cell.selectOption(role);

  return answer;
}
