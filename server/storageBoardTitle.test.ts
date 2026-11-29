import { reindexPage } from './testWait.js';
/**
 * A board title is stored base64-encoded in the header, so a hostile title can
 * never add a line or corrupt the scene. A full reindex from disk must recover
 * it exactly; the mirror writes after the commit, so wait for the file.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as fs from 'node:fs/promises';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';

describe('board title/icon (doc-shaped metadata in the header, filename left alone)', () => {
  let teardownSchema: () => Promise<void>;
  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
  });
  afterAll(async () => {
    await teardownSchema();
  });

  const readFile = async (slug: string, rel: string) => {
    const id = await storage.getEntryIdByExactPath(slug, rel);

    if (!id) throw new Error(`no page ${slug}/${rel}`);

    return storage.readCommittedBody(id);
  };

  /** Waits for the asynchronous mirror (it writes after the content commit, rule 9). */
  const pollUntil = async (check: () => Promise<boolean>, timeoutMs = 15_000): Promise<void> => {
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      if (await check()) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }

    throw new Error(`pollUntil: condition not met within ${timeoutMs}ms`);
  };

  it('a hostile title (quotes, -->, angle brackets, embedded newlines, emoji, Cyrillic) round-trips exactly, without corrupting the file', async () => {
    const space = await storage.createSpace(`Vitest Board Hostile ${Date.now()}`, null);

    try {
      const board = await storage.createPage({ space: space.slug, parentPath: '', title: 'Board', kind: 'board' });
      const before = await readFile(space.slug, board.path);

      // Everything after the leading sotai-* comment run. (Creation writes id AND
      // title since QA-3, so "skip one line" would silently include the title line.)
      const scenePart = before
        .split('\n')
        .filter((line, i, all) => i >= all.findIndex((l) => !l.startsWith('<!-- sotai-')))
        .join('\n');

      const hostile = 'Evil "quoted" <tag> --> breakout\nsecond line 😀 Ünïcödé text';
      const meta = await storage.setBoardTitle(board.id, hostile);
      expect(meta.title).toBe(hostile);

      const raw = await readFile(space.slug, board.path);
      const lines = raw.split('\n');
      // exactly two header lines (id, title) — the base64-encoded value can never
      // introduce a stray newline, so the hostile title cannot smuggle a THIRD line
      // or corrupt/shorten the header run.
      expect(lines[0]).toBe(`<!-- sotai-id: ${board.id} -->`);
      expect(lines[1]).toMatch(/^<!-- sotai-title: [A-Za-z0-9+/=]+ -->$/);
      expect(lines.slice(2).join('\n')).toBe(scenePart); // the scene/svg itself is untouched, byte for byte

      await reindexPage(board.id);
      expect((await storage.requireEntry(board.id)).title).toBe(hostile);
    } finally {
      await deleteTestSpace(space.slug);
    }
  });
});
