/**
 * Search: titles match by word similarity (failure list F1-F10). Real PostgreSQL with pg_trgm and unaccent: run it in a gate that has a database
 * (`npx vitest run server/searchTitles.test.ts`).
 */
import { describe, expect, it } from 'vitest';
import { useSearchWorld } from './searchPrefix.fixture.js';

// F5 (the title match keeps using the trigram index) has no test: the ACL join drives the plan from the
// authorization nodes, so a plan check passes or fails for reasons that are not the title condition.
describe('search: titles by similarity (real PG)', () => {
  const w = useSearchWorld();
  const { paths } = w;

  describe('titles by similarity', () => {
    it('F1: a misspelled title word finds the page, and a partial title word does too', async () => {
      expect(await paths('kapenter')).toContain('karpenter.md');
      expect(await paths('kubernets')).toContain('kubernetes.md');
      expect(await paths('dashbord')).toContain('dashboard.md');
      expect(await paths('migr')).toContain('migration.md');
    });

    it('F2: a long title is found by a word that is close to one of its words (a longer form, which no prefix or whole-string match reaches)', async () => {
      expect(await paths('karpenters')).toContain('migration.md');
    });

    it('F3: ranking: a title that has the word first, then a title with a typo, then a page that has it only in its body', async () => {
      const found = await paths('karpenter');
      const rank = (path: string) => found.indexOf(path);
      expect(rank('typo.md')).toBeGreaterThan(-1);
      expect(rank('only-karpenter.md')).toBeGreaterThan(-1);
      expect(rank('karpenter.md')).toBeLessThan(rank('typo.md'));
      expect(rank('typo.md')).toBeLessThan(rank('only-karpenter.md'));
    });

    it.each(['zzzz', 'xq', 'qwertyui'])('F4: %j, unrelated to any title or text, finds nothing', async (word) => {
      expect(await paths(word)).toEqual([]);
    });

    it('F6: pinned limit: a dropped letter in a long title word is below the similarity threshold, so "kapenter" finds the short title and not the long one', async () => {
      const found = await paths('kapenter');
      expect(found).toContain('karpenter.md');
      expect(found).not.toContain('migration.md');
    });

    it('F7: a typo keeps the other operators, and an exclusion is never fuzzy', async () => {
      expect(await paths('karpenters tag:ops')).toEqual(['ops/runbook.md']);
      expect(await paths('cluster -kapenter')).toEqual(await paths('cluster'));
    });

    it('F8: a phrase-only query is exact; with words, the typo stands in for the words only and the phrase must still match', async () => {
      expect(await paths('"karpentar"')).not.toContain('karpenter.md');
      expect(await paths('"karpenter"')).toContain('karpenter.md');
      const withPhrase = await paths('karpenters "node pool"');
      expect(withPhrase).toContain('pool-karpenter.md');
      expect(withPhrase).not.toContain('karpenter.md');
    });

    it('F9: case and accents do not change what a misspelled word finds', async () => {
      expect(await paths('KAPENTER')).toEqual(await paths('kapenter'));
      expect(await paths('Kärpenter')).toContain('karpenter.md');
    });

    it('F10: a title that is a file name or has an emoji is searched without an error', async () => {
      expect(await paths('launch')).toContain('emoji.md');
      expect(await paths('lanch')).toContain('emoji.md');
      await expect(paths('meeting')).resolves.toBeInstanceOf(Array);
      await expect(paths('🚀')).resolves.toBeInstanceOf(Array);
    });
  });

});
