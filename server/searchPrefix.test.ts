/**
 * Search: the last typed word matches as a prefix (failure list S1-S13). Real PostgreSQL with pg_trgm and
 * unaccent: run it in a gate that has a database (`npx vitest run server/searchPrefix.test.ts`).
 * The expectations come from the failure list and from what a reader of the words would expect, not from the
 * SQL. Where the list says "decide and pin" the pinned choice is named in the test.
 */
import { describe, expect, it } from 'vitest';
import { searchPages } from './search.js';
import { useSearchWorld } from './searchPrefix.fixture.js';

describe('search: prefix of the last word (real PG)', () => {
  const w = useSearchWorld();
  const { paths } = w;

  describe('prefix of the last word', () => {
    it('S1: "karp" finds a page titled Karpenter and a page that has Karpenter only in its body', async () => {
      const found = await paths('karp');
      expect(found).toEqual(expect.arrayContaining(['karpenter.md', 'only-karpenter.md', 'nodes.md']));
    });

    it('S2: only the last word is a prefix: "karpenter no" finds "karpenter nodes", "karp nodes" does not (the first words are whole words)', async () => {
      expect(await paths('karpenter no')).toContain('nodes.md');
      expect(await paths('karp nodes')).not.toContain('nodes.md');
    });

    it('S3: a trailing space does not end the prefix', async () => {
      expect(await paths('karp ')).toEqual(await paths('karp'));
      expect((await paths('karp ')).length).toBeGreaterThan(0);
    });

    // The last four are letters or digits to the query parser, but may be no word to PostgreSQL's text parser or
    // unaccent (Arabic-Indic and full-width digits, a modifier-letter apostrophe, an ordinal sign): a prefix built
    // from an empty lexeme would be a tsquery syntax error.
    it.each(['&', '|', '!', ':', '*', '(', ')', '<->', "'", '\\', '%', '_', 'a:*', "'a", 'a)(b', "it's", '50%', 'x<->y', '!!', ':*', '٣', '１２', 'ʼ', 'ª'])(
      'S4/S5: a query with %j in the last word neither raises an error nor changes the meaning of the query',
      async (word) => {
        await expect(searchPages(`karp ${word}`, { userId: w.owner.id, space: w.spaceA })).resolves.toBeInstanceOf(Array);
        await expect(searchPages(word, { userId: w.owner.id, space: w.spaceA })).resolves.toBeInstanceOf(Array);
      },
    );

    it('S4/S5: a symbol is not an operator: "karpenter | cafe" and "karpenter & cafe" find nothing (no page has both), and a symbol-only last word is dropped', async () => {
      expect(await paths('karpenter | cafe')).toEqual([]);
      expect(await paths('karpenter & cafe')).toEqual([]);

      for (const symbol of ['&', '|', '!', '%', '_']) expect(await paths(`karp ${symbol}`), symbol).toEqual(await paths('karp'));
    });

    it('S6: a last word with punctuation stays a whole word: example.com, v1.2, foo_bar and well-known keep matching, example.co does not match as a prefix', async () => {
      expect(await paths('example.com')).toContain('host.md');
      expect(await paths('v1.2')).toContain('host.md');
      expect(await paths('foo_bar')).toContain('host.md');
      expect(await paths('well-known')).toContain('wk.md');
      expect(await paths('example.co')).not.toContain('host.md');
    });

    it('S7: accents, case and Cyrillic: "cafe" and "caf" find Café, "KARP" finds karpenter, "карп" finds Карпентер', async () => {
      expect(await paths('cafe')).toContain('cafe.md');
      expect(await paths('caf')).toContain('cafe.md');
      expect(await paths('KARP')).toContain('karpenter.md');
      expect(await paths('карп')).toContain('cyr.md');
    });

    it('S8: a very long word and a very long query are answered, not a server error', async () => {
      await expect(searchPages('a'.repeat(5000), { userId: w.owner.id, space: w.spaceA })).resolves.toEqual([]);
      await expect(searchPages(`karp ${'ж'.repeat(3000)}`, { userId: w.owner.id, space: w.spaceA })).resolves.toBeInstanceOf(Array);
      await expect(searchPages(Array.from({ length: 200 }, (_, i) => `word${i}`).join(' '), { userId: w.owner.id, space: w.spaceA })).resolves.toEqual([]);
    });

    it('S9: phrases stay exact ("node pool" finds the page, "node po" does not) and an exclusion removes whole words only', async () => {
      expect(await paths('"node pool"')).toContain('pools.md');
      expect(await paths('"node po"')).not.toContain('pools.md');
      expect(await paths('cluster')).toContain('migration.md');
      expect(await paths('cluster -karpenter')).not.toContain('migration.md');
      expect(await paths('cluster -karp')).toContain('migration.md'); // "karp" is not the word "karpenter"
    });

    it('S10: filters keep working with a prefix, and a query of filters alone is unchanged', async () => {
      expect(await paths('karp tag:ops kind:doc in:ops/ status:draft')).toEqual(['ops/runbook.md']);
      expect(await paths('karp tag:ops')).toEqual(['ops/runbook.md']);
      expect(await paths('karp tag:nothing')).toEqual([]);
      expect(await paths('in:ops/')).toEqual(['ops/runbook.md']);
    });

    it('S11: one-letter queries are answered within the limit', async () => {
      expect((await paths('a')).length).toBeLessThanOrEqual(50);
      expect((await paths('a b')).length).toBeLessThanOrEqual(50);
      expect(await paths('a', { limit: 3 })).toHaveLength(3);
    });

    it('S12: the snippet of a prefix match is plain text from the matching page, without markers', async () => {
      const hit = (await searchPages('karpenter no', { userId: w.owner.id, space: w.spaceA })).find((h) => h.path === 'nodes.md')!;
      expect(hit.snippet.toLowerCase()).toContain('karpenter');
      expect(hit.snippet).not.toMatch(/<\/?b>/);
    });

    it('S13: a query with nothing to search for answers nothing, and limit and offset still page', async () => {
      expect(await paths('   ')).toEqual([]);
      expect(await paths('&')).toEqual([]);
      const all = await paths('karp');
      expect(await paths('karp', { limit: 2 })).toEqual(all.slice(0, 2));
      expect((await searchPages('karp', { userId: w.owner.id, space: w.spaceA, limit: 2, offset: 2 })).map((h) => h.path)).toEqual(all.slice(2, 4));
      expect((await searchPages('karp', { userId: w.owner.id, space: w.spaceA, limit: 1000 })).length).toBeLessThanOrEqual(100);
    });
  });

});
