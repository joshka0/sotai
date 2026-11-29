import { afterAll, beforeAll, expect, it } from 'vitest';
import { ulid } from 'ulidx';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as fixture from './fixture.js';
import * as S from './authorization/store.js';
import { actorFor } from './authorization/identity.js';
import * as resources from './authorization/resources.js';
import { query } from './db/pool.js';

let cleanup: () => Promise<void>;

beforeAll(async () => { cleanup = await setUpTestSchema(); });

afterAll(async () => { await cleanup(); });

// The seed pages are created and admitted in one transaction, before the index runs after the commit (ADR 0025 R1):
// the title of each page, and the name of its authorization node, are the ones the creator gave.
it('a starter space lists its pages by their headings, in the index and in the authorization nodes', async () => {
  const admin = await fixture.createUser({ email: `starter-${ulid()}@example.test`, name: 'Starter', isAdmin: true });
  const created = await resources.createSpace(await actorFor(admin), admin, `Starter ${Date.now()}`, 'starter');

  try {
    const rows = await query<{ path: string; title: string }>('SELECT path, title FROM pages_index WHERE space_slug = $1 ORDER BY path', [created.slug]);
    const expected = [['_templates/meeting-notes.md', 'Meeting notes'], ['how-we-work.md', 'How we work'], ['index.md', 'Home']];
    expect(rows.map((r) => [r.path, r.title])).toEqual(expected);
    const names = (await S.current()).nodes.filter((n) => n.space === created.slug && n.type === 'page').map((n) => [n.path, n.name]).sort();
    expect(names).toEqual(expected);
  } finally { await deleteTestSpace(created.slug); }
});
