import { textPage, readStoredText } from './content/fixture.js';
/**
 * Front matter written by other tools (Docusaurus, MkDocs, Hugo, Jekyll)
 * survives every Sotai write path: the first scan stamping an id, a body save
 * (direct and full-file PUT), icon/cover, order, H1 rename, copy and
 * duplicate. Real PG + real fs, a plain local space (rootPath '', so ids ARE
 * written into files here — see lightFootprint.test.ts for the other mode).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';

const FOREIGN = [
  '# Docusaurus page settings',
  'title: "Getting started: the basics"',
  "description: 'It''s quick'",
  'sidebar_position: 2',
  'slug: /getting-started',
  'tags:',
  '  - intro',
  '  - setup',
  'keywords: [docs, sotai]',
  'summary: |',
  '  First line.',
  '',
  '  Second paragraph.',
  'nested:',
  '  deep: 1 # comment',
];

const FOREIGN_TEXT = FOREIGN.join('\n');

/** The block's lines minus Sotai's own keys — must equal FOREIGN exactly. */
function foreignLines(raw: string): string[] {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(raw);
  expect(m).not.toBeNull();

  return m![1].split('\n').filter((line) => !/^(id|order|status|icon|cover):/.test(line));
}

describe('front matter preservation (real PG + fs)', () => {
  let teardownSchema: () => Promise<void>;
  let slug: string;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    const space = await storage.createSpace(`FM Preserve ${Date.now()}`, null);
    slug = space.slug;
  });
  afterAll(async () => {
    await deleteTestSpace(slug);
    await teardownSchema();
  });

  async function seed(name: string): Promise<{ id: string; abs: string }> {
    const abs = name;
    await textPage(slug, abs, `---\n${FOREIGN_TEXT}\n---\n# Seeded\n\nBody.\n`);
    const id = await storage.getEntryIdByExactPath(slug, name);
    expect(id).toBeTruthy();

    return { id: id!, abs };
  }



  it('writeDocBody / full-file PUT / icon / order / rename keep foreign keys', async () => {
    const { id, abs } = await seed('edits.md');

    await storage.writeDocBody(id, '# Seeded\n\nChanged body.\n');
    let raw = await storage.readCommittedBody(id);
    expect(raw).toBe(`---\n${FOREIGN_TEXT}\nid: ${id}\n---\n# Seeded\n\nChanged body.\n`);

    // A client PUT of a whole file (block + body): only icon/cover are taken from its block.
    const split = storage.splitLeadingFrontmatter('---\nicon: star\ntitle: ignored\n---\n# Seeded\n\nPUT body.\n');
    await storage.writeDocBody(id, split.body, split.icon, split.cover);
    raw = await storage.readCommittedBody(id);
    expect(foreignLines(raw)).toEqual(FOREIGN);
    expect(raw).toContain('icon: star\n');
    expect(raw.endsWith('---\n# Seeded\n\nPUT body.\n')).toBe(true);

    const entry = (await storage.getEntry(id))!;
    await storage.setDocIconCover(entry, null, 'https://example.com/c.png');
    await storage.setDocOrder(entry, 5);
    raw = await storage.readCommittedBody(id);
    expect(foreignLines(raw)).toEqual(FOREIGN);
    expect(raw).not.toContain('icon:');
    expect(raw).toContain("cover: 'https://example.com/c.png'\n");
    expect(raw).toContain('order: 5\n');

    await storage.renameDocDirect(id, 'Renamed');
    raw = await storage.readCommittedBody(id);
    expect(foreignLines(raw)).toEqual(FOREIGN);
    expect(raw).toContain('# Renamed');
    expect((await storage.getEntry(id))?.id).toBe(id);
  });

  it('copy and duplicate carry the foreign keys, with a fresh id and no order', async () => {
    const { id } = await seed('source.md');
    const entry = (await storage.getEntry(id))!;
    await storage.setDocOrder(entry, 3);

    const copy = await storage.copyPage(id, slug, 'copies');
    const copyRaw = await storage.readCommittedBody(copy.id);
    expect(copy.id).not.toBe(id);
    expect(foreignLines(copyRaw)).toEqual(FOREIGN);
    expect(copyRaw).toContain(`id: ${copy.id}\n`);
    expect(copyRaw).not.toContain('order:');

    const dup = await storage.duplicatePage(id, undefined, 'Source (copy)');
    const dupRaw = await storage.readCommittedBody(dup.id);
    expect(foreignLines(dupRaw)).toEqual(FOREIGN);
    expect(dupRaw).toContain(`id: ${dup.id}\n`);
  });

  it('a subtree copy keeps the foreign keys of every page in it', async () => {
    await textPage(slug, 'tree.md', `---\n${FOREIGN_TEXT}\n---\n# Tree\n`);
    await textPage(slug, 'tree/leaf.md', `---\n${FOREIGN_TEXT}\n---\n# Leaf\n`);
    const rootId = (await storage.getEntryIdByExactPath(slug, 'tree.md'))!;
    const copy = await storage.copyPage(rootId, slug, '');
    const copyDir = copy.path.replace(/\.md$/, '');
    expect(foreignLines(await readStoredText(slug,copy.path))).toEqual(FOREIGN);
    expect(foreignLines(await readStoredText(slug,copyDir+'/leaf.md'))).toEqual(FOREIGN);
  });

  it('another tool’s value under a Sotai key (MkDocs `status: deprecated`) survives the scan and a save', async () => {
    const abs = 'deprecated.md';
    await textPage(slug, abs, '---\ntitle: Old API\nstatus: deprecated\n---\n# Old API\n\nBody.\n');
    const id = (await storage.getEntryIdByExactPath(slug, 'deprecated.md'))!;
    expect(await readStoredText(slug,abs)).toBe(`---\ntitle: Old API\nstatus: deprecated\nid: ${id}\n---\n# Old API\n\nBody.\n`);
    await storage.writeDocBody(id, '# Old API\n\nEdited.\n');
    expect(await readStoredText(slug,abs)).toBe(`---\ntitle: Old API\nstatus: deprecated\nid: ${id}\n---\n# Old API\n\nEdited.\n`);
  });

  it('a file with mixed line endings (LF block, CRLF body): a body edit changes exactly the edited line', async () => {
    const abs = 'mixed.md';
    const id = '01MIXEDEOLPAGE0000000000AA';
    const raw = `---\nid: ${id}\ntitle: Mixed\n---\r\n# Mixed\r\n\r\nOne\r\nTwo\r\nThree\r\n`;
    await textPage(slug, abs, raw, id);
    expect(await storage.getEntryIdByExactPath(slug, 'mixed.md')).toBe(id);
    expect(await readStoredText(slug,abs)).toBe(raw);
    await storage.writeDocBody(id, '# Mixed\n\nOne\nTwo, edited\nThree\n');
    expect(await readStoredText(slug,abs)).toBe(raw.replace('Two\r\n', 'Two, edited\r\n'));
  });


});
