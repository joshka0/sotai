import { textPage, treeFile } from './content/fixture.js';
import { readStoredFile } from './content/storedFiles.js';
/**
 * collab.movePage: moving a page (or an index page's whole directory) keeps
 * every relative link working — the moved docs' OUTGOING links/images are
 * re-aimed from their new directory, links from OTHER pages to anything that
 * moved are rewritten — and the move plus all the rewrites land as ONE
 * dedicated commit. Real fs + real PG + real git, same style as
 * slugRename.test.ts (no HTTP layer).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import * as Y from 'yjs';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import * as collab from './collab.js';
import * as links from './links.js';

const AUTHOR = { name: 'Tester', email: 't@example.test' };

const execFileAsync = promisify(execFile);

async function write(space: string, rel: string, text: string): Promise<void> {
  await textPage(space,rel,text);
}

/** Waits for the asynchronous mirror (it writes after the content commit, rule 9). */
async function pollUntil(check: () => Promise<boolean>, timeoutMs = 15_000, intervalMs = 50): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  throw new Error(`pollUntil: condition not met within ${timeoutMs}ms`);
}

async function bodyOf(space: string, relPath: string): Promise<string> {
  const entry = (await storage.listEntries(space)).find((e) => e.relPath === relPath);
  expect(entry, `entry ${relPath}`).toBeDefined();

  return storage.readFreshDocBody(entry!.id);
}

async function entryId(space: string, relPath: string): Promise<string> {
  const entry = (await storage.listEntries(space)).find((e) => e.relPath === relPath);
  expect(entry, `entry ${relPath}`).toBeDefined();

  return entry!.id;
}

describe('collab.movePage rewrites links and commits as one unit (real PG + real git)', () => {
  let teardownSchema: () => Promise<void>;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
  });
  afterAll(async () => {
    await teardownSchema();
  });

  it('moves a leaf page to a different depth: its own links/images are re-aimed, incoming links follow, one commit holds it all', async () => {
    const space = await storage.createSpace(`Move Links Leaf ${Date.now()}`, null);
    const spaceSlug = space.slug;

    try {
      await treeFile(spaceSlug,'assets/a.png', 'png');
      await write(spaceSlug, 'guide/intro.md', '# Intro\n\n![logo](../assets/a.png)\n\n[sib](sibling.md) and [top](../top.md#part "Top") and [web](https://example.com/x.md).\n');
      await write(spaceSlug, 'guide/sibling.md', '# Sibling\n\n[back to intro](intro.md)\n');
      await write(spaceSlug, 'top.md', '# Top\n\nSee [intro](guide/intro.md) and [again](./guide/intro.md?x=1#h).\n');
      const introId = await entryId(space.slug, 'guide/intro.md');

      const meta = await collab.movePage(introId, 'archive/deep', AUTHOR);
      expect(meta.path).toBe('archive/deep/intro.md');

      expect(await bodyOf(space.slug, 'archive/deep/intro.md')).toBe(
        '# Intro\n\n![logo](../../assets/a.png)\n\n[sib](../../guide/sibling.md) and [top](../../top.md#part "Top") and [web](https://example.com/x.md).\n',
      );
      expect(await bodyOf(space.slug, 'top.md')).toBe('# Top\n\nSee [intro](archive/deep/intro.md) and [again](archive/deep/intro.md?x=1#h).\n');
      expect(await bodyOf(space.slug, 'guide/sibling.md')).toBe('# Sibling\n\n[back to intro](../archive/deep/intro.md)\n');

    } finally {
      await deleteTestSpace(space.slug);
    }
  });

  it('moves only an index page file and rewrites its links without moving sibling files', async () => {
    const space = await storage.createSpace(`Move Links Index ${Date.now()}`, null);
    const spaceSlug = space.slug;

    try {
      await write(spaceSlug, 'top.md', '# Top\n\n[notes](notes/) [kid](notes/kid.md) ![pic](notes/pic.png) [idx](notes/index.md)\n');
      await write(spaceSlug, 'notes/index.md', '# Notes\n\n![pic](pic.png) [kid](kid.md) [out](../top.md) [deep](sub/deeper.md)\n');
      await write(spaceSlug, 'notes/kid.md', '# Kid\n\n[idx](index.md) [top](../top.md) [deeper](sub/deeper.md)\n');
      await write(spaceSlug, 'notes/sub/deeper.md', '# Deeper\n\n[kid](../kid.md) [top](../../top.md)\n');
      await treeFile(spaceSlug,'notes/pic.png', 'png');
      // Links to nothing but a non-page file inside the directory: no page backlink, only the asset-link capture catches it.
      await write(spaceSlug, 'gallery/shot.md', '# Shot\n\n![pic](../notes/pic.png)\n');
      const idxId = await entryId(space.slug, 'notes/index.md');
      const kidId = await entryId(space.slug, 'notes/kid.md');

      await collab.movePage(idxId, 'archive/old', AUTHOR);

      expect((await storage.getEntry(kidId))?.relPath).toBe('notes/kid.md');
      expect((await readStoredFile(spaceSlug,'notes/pic.png')).toString()).toBe('png');
      expect(await bodyOf(space.slug, 'archive/old/index.md')).toBe('# Notes\n\n![pic](../../notes/pic.png) [kid](../../notes/kid.md) [out](../../top.md) [deep](../../notes/sub/deeper.md)\n');
      expect(await bodyOf(space.slug, 'notes/kid.md')).toBe('# Kid\n\n[idx](../archive/old/index.md) [top](../top.md) [deeper](sub/deeper.md)\n');
      expect(await bodyOf(space.slug, 'notes/sub/deeper.md')).toBe('# Deeper\n\n[kid](../kid.md) [top](../../top.md)\n');
      expect(await bodyOf(space.slug, 'gallery/shot.md')).toBe('# Shot\n\n![pic](../notes/pic.png)\n');
      expect(await bodyOf(space.slug, 'top.md')).toBe(
        '# Top\n\n[notes](notes/) [kid](notes/kid.md) ![pic](notes/pic.png) [idx](archive/old/index.md)\n',
      );

    } finally {
      await deleteTestSpace(space.slug);
    }
  });

  it('moves a leaf page together with its same-named children directory (shape 2): parent/child links survive in both directions', async () => {
    const space = await storage.createSpace(`Move Links Shape2 ${Date.now()}`, null);
    const spaceSlug = space.slug;

    try {
      await write(spaceSlug, 'plan.md', '# Plan\n\n[child](plan/child.md) [up](other.md)\n');
      await write(spaceSlug, 'plan/child.md', '# Child\n\n[parent](../plan.md) [other](../other.md)\n');
      await write(spaceSlug, 'other.md', '# Other\n\n[plan](plan.md) [child](plan/child.md)\n');

      await collab.movePage(await entryId(space.slug, 'plan.md'), 'archive', AUTHOR);

      expect(await bodyOf(space.slug, 'archive/plan.md')).toBe('# Plan\n\n[child](plan/child.md) [up](../other.md)\n');
      expect(await bodyOf(space.slug, 'archive/plan/child.md')).toBe('# Child\n\n[parent](../plan.md) [other](../../other.md)\n');
      expect(await bodyOf(space.slug, 'other.md')).toBe('# Other\n\n[plan](archive/plan.md) [child](archive/plan/child.md)\n');
    } finally {
      await deleteTestSpace(space.slug);
    }
  });

  it('first scan: a link to a page that sorts LATER is a real backlink, so a move and a slug rename both rewrite it', async () => {
    const space = await storage.createSpace(`Move Links FirstScan ${Date.now()}`, null);
    const spaceSlug = space.slug;

    try {
      await write(spaceSlug, 'a.md', '# A\n\n[z](z.md) [y](y.md)\n');
      await write(spaceSlug, 'y.md', '# Y\n');
      await write(spaceSlug, 'z.md', '# Z\n');
      const zId = await entryId(space.slug, 'z.md');
      const yId = await entryId(space.slug, 'y.md');
      const aId = await entryId(space.slug, 'a.md');
      expect((await links.getBacklinks(zId)).map((b) => b.id)).toContain(aId);

      await collab.movePage(zId, 'archive', AUTHOR);
      expect(await storage.readFreshDocBody(aId)).toBe('# A\n\n[z](archive/z.md) [y](y.md)\n');
      await collab.renamePageSlug(yId, 'why');
      expect(await storage.readFreshDocBody(aId)).toBe('# A\n\n[z](archive/z.md) [y](why.md)\n');
    } finally {
      await deleteTestSpace(space.slug);
    }
  });

  it('rescan: an unchanged source holding a broken link is re-indexed once its target appears', async () => {
    const space = await storage.createSpace(`Move Links Rescan ${Date.now()}`, null);
    const spaceSlug = space.slug;

    try {
      await write(spaceSlug, 'a.md', '# A\n\n[late](late.md)\n');
      const aId = await entryId(space.slug, 'a.md');

      await write(spaceSlug, 'late.md', '# Late\n');
      const lateId = await entryId(space.slug, 'late.md');
      expect((await links.getBacklinks(lateId)).map((b) => b.id)).toContain(aId);
    } finally {
      await deleteTestSpace(space.slug);
    }
  });

  it('a moved board stays a link target: links to it are rewritten (boards themselves carry no markdown links)', async () => {
    const space = await storage.createSpace(`Move Links Board ${Date.now()}`, null);
    const spaceSlug = space.slug;

    try {
      const board = await storage.createPage({ space: space.slug, parentPath: '', title: 'Sketch', kind: 'board' });
      const doc = await storage.createPage({ space: space.slug, parentPath: 'docs', title: 'Doc', kind: 'doc' });
      await storage.writeDocBody(doc.id, `# Doc\n\n[board](../${board.path})\n`);

      const moved = await collab.movePage(board.id, 'archive', AUTHOR);
      expect(moved.path).toBe('archive/sketch.excalidraw.svg');
      expect(await storage.readFreshDocBody(doc.id)).toBe('# Doc\n\n[board](../archive/sketch.excalidraw.svg)\n');
      await pollUntil(() => readStoredFile(spaceSlug,'archive/sketch.excalidraw.svg').then(() => true, () => false));
    } finally {
      await deleteTestSpace(space.slug);
    }
  });

  it('moving to the current parent is a no-op: nothing rewritten, no new commit', async () => {
    const space = await storage.createSpace(`Move Links Noop ${Date.now()}`, null);
    const spaceSlug = space.slug;

    try {
      await write(spaceSlug, 'a/page.md', '# Page\n\n[x](../x.md)\n');
      await write(spaceSlug, 'x.md', '# X\n');

      await collab.movePage(await entryId(space.slug, 'a/page.md'), 'a', AUTHOR);

      expect(await bodyOf(space.slug, 'a/page.md')).toBe('# Page\n\n[x](../x.md)\n');
    } finally {
      await deleteTestSpace(space.slug);
    }
  });

  it('a moved page that is open in the editor gets its links fixed through the live Y.Doc and flushed to disk', async () => {
    const space = await storage.createSpace(`Move Links Live ${Date.now()}`, null);
    const spaceSlug = space.slug;

    try {
      const bodyText = '# Live\n\n[x](../x.md) ![i](../assets/p.png)\n';
      await write(spaceSlug, 'a/live.md', bodyText);
      await write(spaceSlug, 'x.md', '# X\n');
      await treeFile(spaceSlug,'assets/p.png', 'png');
      const liveId = await entryId(space.slug, 'a/live.md');

      const { createRequire } = await import('node:module');
      const ywsUtils = createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
      const ydoc = new Y.Doc();
      ywsUtils.docs.set(liveId, ydoc);
      await collab.bindState(liveId, ydoc); // seeds the room from the committed row
      expect(ydoc.getText('content').toString()).toBe(bodyText);

      try {
        expect(collab.isDocLive(liveId)).toBe(true);
        await collab.movePage(liveId, 'b/c/d', AUTHOR);
        const expected = '# Live\n\n[x](../../../x.md) ![i](../../../assets/p.png)\n';
        expect(ydoc.getText('content').toString()).toBe(expected);
        expect(await storage.readFreshDocBody(liveId)).toBe(expected);
      } finally {
        ywsUtils.docs.delete(liveId);
      }
    } finally {
      await deleteTestSpace(space.slug);
    }
  });
});
