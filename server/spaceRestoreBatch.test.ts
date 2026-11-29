/**
 * F10 (wrong batch): restoring a deleted space must unfence only the rows of
 * that space's trash item, never every deleted row of the old slug.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as authStore from './fixture.js';
import * as resources from './authorization/resources.js';
import { actorFor } from './authorization/identity.js';
import { queryOne } from './db/pool.js';
import { readPageContentRow } from './content/pageContent.js';
import { restoreTrashItem, type TrashRow } from './trash/service.js';

let teardownSchema: () => Promise<void>;

let user: Awaited<ReturnType<typeof authStore.createUser>>;

beforeAll(async () => {
  teardownSchema = await setUpTestSchema();
  user = await authStore.createUser({ email: `f10-${Date.now()}@test.local`, name: 'Owner', isAdmin: true });
});

afterAll(async () => {
  await teardownSchema();
});

describe('a space restore takes only its own deleted rows (F10)', () => {
  it('a separately trashed page with the same path survives the space restore', async () => {
    const info = await authStore.createSpace(`Space Batch ${Date.now()}`, user.id);
    const slug = info.slug;
    const principal = await actorFor(user);

    try {
      const a = await resources.createPage(principal, { space: slug, parentPath: '', title: 'Note', kind: 'doc' });
      await authStore.writeDocBody(a.meta.id, '# Note\n\ntrash me separately\n');
      await resources.remove(principal, a.meta.id, user);
      const aBefore = (await readPageContentRow(a.meta.id))!;
      expect(aBefore.deleted).toBe(true);

      // The path is free again: B replaces A at the same path, then the space
      // is trashed while A's separate trash item still exists.
      const b = await resources.createPage(principal, { space: slug, parentPath: '', title: 'Note', kind: 'doc' });
      await authStore.writeDocBody(b.meta.id, '# Note\n\nspace batch\n');
      await resources.remove(principal, slug, user);

      const spaceTrash = await queryOne<TrashRow>("SELECT * FROM trash_items WHERE kind = 'space' AND space_slug = $1", [slug]);
      const restoredSpace = await restoreTrashItem(user, spaceTrash!.id);

      const aAfter = await readPageContentRow(a.meta.id);
      expect(aAfter?.deleted).toBe(true); // still in its own trash batch
      expect(aAfter?.body).toBe(aBefore.body);
      const aTrash = await queryOne<TrashRow>('SELECT * FROM trash_items WHERE page_id = $1', [a.meta.id]);
      expect(aTrash).toBeDefined();
      await deleteTestSpace(restoredSpace.space);
    } finally {
      await deleteTestSpace(slug);
    }
  });
});
