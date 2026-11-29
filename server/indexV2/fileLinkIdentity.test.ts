/**
 * G03: a Markdown file link is a URL path. The index must name the file that
 * the browser requests for it: with `assets/diagram#1.png` and
 * `assets/diagram%231.png` both present, `assets/diagram%231.png` as written
 * means the first one, as the /files route decodes it. Real PG and indexing.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const { setUpTestSchema, deleteTestSpace } = await import('../db/testSchema.js');

const fixture = await import('../fixture.js');

const { query } = await import('../db/pool.js');

describe('the file a Markdown link names in the index', () => {
  let teardown: () => Promise<void>;
  let space: string;

  beforeAll(async () => {
    teardown = await setUpTestSchema();
    const user = await fixture.createUser({ email: `file-identity-${Date.now()}@test.local`, name: 'Writer', isAdmin: false });
    space = (await fixture.createSpace(`File identity ${Date.now()}`, user.id)).slug;
  }, 30_000);
  afterAll(async () => {
    await deleteTestSpace(space).catch(() => {});
    await teardown();
  });

  it('is the decoded path when both the decoded and the literal file exist', async () => {
    for (const [path, sha] of [['assets/diagram#1.png', 'a'], ['assets/diagram%231.png', 'b']]) {
      await query('INSERT INTO space_files (space_slug,path,size,mtime,sha256) VALUES ($1,$2,1,now(),$3)', [space, path, sha.repeat(64)]);
    }

    const page = await fixture.createPage({ space, parentPath: '', title: 'Setup', kind: 'doc' }, { docBody: '# Setup\n\n![d](assets/diagram%231.png)\n' });
    const links = await query<{ kind: string; target_path: string }>("SELECT kind, target_path FROM page_links WHERE source_page_id = $1 AND link_path = 'assets/diagram%231.png'", [page.id]);
    expect(links).toEqual([{ kind: 'asset', target_path: 'assets/diagram#1.png' }]);
  });
});
