import { afterAll, beforeAll, expect, it } from 'vitest';
import { setUpTestSchema, deleteTestSpace } from '../db/testSchema.js';
import * as fixture from '../fixture.js';
import { query } from '../db/pool.js';

let cleanup: () => Promise<void>;

beforeAll(async () => { cleanup=await setUpTestSchema(); });

afterAll(async () => { await cleanup(); });

it.each(['page','trash','link'] as const)('the database refuses the removed canvas %s value',async target => {
  const space=await fixture.createSpace(`Removed kind ${target} ${Date.now()}`,null);

  try {
    const page=await fixture.createPage({space:space.slug,parentPath:'',title:'Document',kind:'doc'});

    if(target==='page') await expect(query("UPDATE pages_index SET kind='canvas' WHERE id=$1",[page.id])).rejects.toMatchObject({code:'23514'});
    else if(target==='trash') {
      await fixture.deletePage(page.id);
      await expect(query("UPDATE trash_items SET kind='canvas' WHERE page_id=$1",[page.id])).rejects.toMatchObject({code:'23514'});
    } else {
      await fixture.writeDocBody(page.id,'# Document\n\n[link](https://example.com)\n');
      expect(await query('SELECT id FROM page_links WHERE source_page_id=$1',[page.id])).toHaveLength(1);
      await expect(query("UPDATE page_links SET syntax='canvas' WHERE source_page_id=$1",[page.id])).rejects.toMatchObject({code:'23514'});
    }
  } finally {await deleteTestSpace(space.slug);}
});
