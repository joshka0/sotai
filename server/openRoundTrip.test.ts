import { textPage, readStoredText } from './content/fixture.js';
/**
 * Opening a page must not rewrite its file (docs-as-code compatibility test,
 * 14.10.2026, finding 2). The trigger: a page opened in ANY mode (reading
 * included) joins its collab room, and when the last tab leaves, the room's
 * writer is flushed (collab.ts writeState -> createDebouncedWriter.flush, which
 * runs even with nothing pending) — persistDoc -> writeDocBody rewrote the file
 * every time: the executable bit dropped (writeFileAtomic), a trailing newline
 * added, CRLF turned into LF, and a `# Title\r` heading read as no heading at
 * all, so the "new" H1 auto-renamed the file.
 *
 * Here a room is opened (bindState) and flushed (persistDoc) exactly the way
 * y-websocket does it on close. Real PG + real git (a light-footprint space,
 * as in lightFootprint.test.ts).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import * as Y from 'yjs';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import * as collab from './collab.js';
import { query } from './db/pool.js';
import { buildEmbed } from './embed.js';
import { getPageMetadata } from './indexV2/read.js';

const execFileAsync = promisify(execFile);

const RUN = `open-${Date.now().toString(36)}`;

const createdSlugs = new Set<string>();

const tmpDirs: string[] = [];

const FILES: Record<string, string> = {
  'docs/script-like.md': '# Shortcodes\n\nNo trailing newline here.',
  'docs/deprecated.md': '---\ntitle: Old API\nstatus: deprecated\n---\n# Old API\n\nBody.\n',
  'docs/crlf.md': '# CRLF page\r\n\r\nFirst line.\r\nSecond line.\r\n',
  'docs/empty-body.md': '---\ntitle: Only front matter\n---\n',
  // Obsidian-flavoured markup (wave 2) is only ever READ: a page full of it must open, render and embed without a byte changing.
  'docs/obsidian.md':
    '---\ntags: [vault]\naliases: [Vault note]\ncssclasses: wide\n---\n# Vault note\n\n' +
    'Links [[script-like]], [[deprecated|old]], [[crlf#CRLF page]], [[Ghost]] and ![[empty-body]] %%a comment%% #idea/x $e^{i\\pi}$ ^para-1\n\n' +
    '> [!Info]- Folded title\n> body with [[Ghost]]\n\n%%\nblock\ncomment\n%%\n\n$$\n\\frac{a}{b}\n$$\n\n![[pic.png|300]]\n',
};

async function snapshotBodies(space: string): Promise<Map<string,string>> {
  const out = new Map<string,string>();

  for(const entry of await storage.listEntries(space)) out.set(entry.relPath,await storage.readCommittedBody(entry.id));

  return out;
}

/** Open the page's room, then close it the way y-websocket does (writeState flushes the writer). */
async function openAndClose(pageId: string): Promise<Y.Doc> {
  const room = new Y.Doc();
  await collab.bindState(pageId, room);
  expect(await collab.persistDoc(pageId, room)).toBe(true);

  return room;
}

describe('opening a page leaves its file alone (real PG)', () => {
  let teardownSchema: () => Promise<void>;
  let slug: string;
  let repo: string;
  let content: string;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    slug=(await storage.createSpace(`${RUN} Docs`,null)).slug;
    createdSlugs.add(slug);

    for(const [rel,body] of Object.entries(FILES)) await textPage(slug,rel.slice('docs/'.length),body);

  });
  afterAll(async () => {
    for (const s of createdSlugs) await deleteTestSpace(s);

    for (const dir of tmpDirs) await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    await teardownSchema();
  });

  async function pageId(rel: string): Promise<string> {
    const id = await storage.getEntryIdByExactPath(slug, rel);
    expect(id).toBeTruthy();

    return id!;
  }



  it('open + close, then reopen + close, changes no body byte and renames nothing', async () => {
    const before = await snapshotBodies(slug);
    // The CRLF heading is a heading: the title is not the file name.
    expect((await storage.getEntry(await pageId('crlf.md')))?.title).toBe('CRLF page');

    for (const rel of before.keys()) await openAndClose(await pageId(rel));
    expect(await snapshotBodies(slug)).toEqual(before);

    // Second open resumes the stored snapshot: a body without its final newline
    // is not "changed outside" (no whole-text replace, nothing backed up).
    for (const rel of before.keys()) await openAndClose(await pageId(rel));
    expect(await snapshotBodies(slug)).toEqual(before);
    const backups = await query('SELECT 1 FROM page_text_backups p JOIN pages_index i ON i.id = p.page_id WHERE i.space_slug = $1', [slug]);
    expect(backups).toHaveLength(0);

    expect(await storage.getEntryIdByExactPath(slug, 'crlf.md')).toBeTruthy();
  });

  it('reading Obsidian markup (page metadata, embeds of the page, a section, a block) changes no byte either', async () => {
    const before = await snapshotBodies(slug);
    const id = await pageId('obsidian.md');
    const entry = await storage.requireEntry(id);
    // What the reading view asks for: the page's typed links, and the embed route's slices.
    const meta = await getPageMetadata({ id }, { kind: 'public', space: slug });
    expect(meta.links.map((l) => l.syntax).sort()).toEqual(expect.arrayContaining(['wikilink', 'embed']));
    expect((await buildEmbed(entry, null)).markdown).toContain('[[Ghost]]');
    expect((await buildEmbed(entry, '^para-1')).markdown).toContain('Links [[script-like]]');
    await openAndClose(id);
    expect(await snapshotBodies(slug)).toEqual(before);
  });

  it('an edit keeps CRLF line endings, the missing final newline ', async () => {
    const crlfId = await pageId('crlf.md');
    await storage.writeDocBody(crlfId, '# CRLF page\n\nFirst line, edited.\nSecond line.\n');
    expect(await storage.readFreshDocBody(crlfId)).toBe('# CRLF page\r\n\r\nFirst line, edited.\r\nSecond line.\r\n');

    const scriptId = await pageId('script-like.md');
    await storage.writeDocBody(scriptId, '# Shortcodes\n\nEdited, still no trailing newline.');
    const rel = 'script-like.md';
    expect(await storage.readFreshDocBody(scriptId)).toBe('# Shortcodes\n\nEdited, still no trailing newline.');

    const deprecatedId = await pageId('deprecated.md');
    await storage.writeDocBody(deprecatedId, '# Old API\n\nEdited.\n');
    expect(await readStoredText(slug,'deprecated.md')).toBe(FILES['docs/deprecated.md'].replace('---\n# Old API',`id: ${deprecatedId}\n---\n# Old API`).replace('Body.', 'Edited.'));
  });
});
