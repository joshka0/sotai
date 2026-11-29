import { textPage } from './content/fixture.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import matter from 'gray-matter';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';

let teardownSchema: () => Promise<void>;

beforeAll(async () => {
  teardownSchema = await setUpTestSchema();
});

afterAll(async () => {
  await teardownSchema();
});

describe('a doc body write keeps foreign frontmatter', () => {
  it('a rewrite keeps front matter keys other tools wrote (only id, order, status, icon, cover are Sotai\'s)', async () => {
    const space = await storage.createSpace(`Vitest Extra Keys ${Date.now()}`, null);
    await textPage(space.slug, 'hand-written.md', '---\ntitle: Hand written\ntags:\n  - alpha\nstatus: draft\n---\n# Hand Written\n');
    const entry = (await storage.listEntries(space.slug)).find((e) => e.relPath === 'hand-written.md');
    expect(entry).toBeDefined();
    let raw = await storage.readCommittedBody(entry!.id);
    expect(raw).toBe(`---\ntitle: Hand written\ntags:\n  - alpha\nstatus: draft\nid: ${entry!.id}\n---\n# Hand Written\n`);

    // An ordinary body write keeps the keys other tools wrote.
    await storage.writeDocBody(entry!.id, '# Hand Written\n\nEdited.\n');
    raw = await storage.readCommittedBody(entry!.id);
    const data = matter(raw).data as Record<string, unknown>;
    expect(data.title).toBe('Hand written'); // exact, not a substring
    expect(data.tags).toEqual(['alpha']);
    expect(data.id).toBe(entry!.id);
    expect(raw).toContain('# Hand Written\n\nEdited.');

    await deleteTestSpace(space.slug);
  });

});
