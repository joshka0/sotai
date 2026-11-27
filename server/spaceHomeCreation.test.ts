/**
 * A new space gets the template home page (failure list H1-H5, H9-H13, H15, X1). Real PostgreSQL, the real HTTP
 * routes, the real authorization kernel: run it in a gate that has a database
 * (`npx vitest run server/spaceHomeCreation.test.ts`). The shape of the template text for hostile names is
 * checked without a database in spaceHomeTemplate.test.ts.
 */
import { describe, expect, it, vi } from 'vitest';
import type { PageDoc } from '../shared/contracts.js';
import { queryOne } from './db/pool.js';
import * as S from './authorization/store.js';
import { useSpaceHomeWorld } from './spaceHome.fixture.js';
import * as rawStorage from './storage.js';
import { deleteTestSpace } from './db/testSchema.js';

// A fault for the next home write, to see what a failed creation leaves behind.
const fault = vi.hoisted(() => ({ next: undefined as Error | undefined }));

vi.mock('./spaceHome.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('./spaceHome.js')>();

  return {
    ...real,
    seedSpaceHome: async (...args: Parameters<typeof real.seedSpaceHome>) => {
      if (fault.next) {
        const error = fault.next;
        fault.next = undefined;
        throw error;
      }

      return real.seedSpaceHome(...args);
    },
  };
});

const collapse = (name: string) => name.replace(/\s+/g, ' ').trim();

describe('space home: a new space (real PG)', () => {
  const w = useSpaceHomeWorld();
  const { call, createViaApi, treeOf, pagesOf, bodyOf } = w;

  describe('a new space', () => {
    it('H1/H2/H4/H10/H12/H13/H15: gets one home page, titled with the space name, that its creator reads and the editor opens with the template text', async () => {
      const { slug } = await createViaApi('Platform Engineering');

      const pages = await pagesOf(slug);
      expect(pages.map((page) => page.path)).toEqual(['index.md']);
      expect(pages[0].title).toBe('Platform Engineering');
      expect(pages[0].is_index).toBe(true);
      expect(Math.abs(Date.now() - new Date(pages[0].updated_at).getTime())).toBeLessThan(60_000);

      // The creator sees it in the tree and opens it (an admission to the authorization tree happened).
      const home = (await treeOf(w.owner, slug)).find((node) => node.path === 'index.md');
      expect(home?.title).toBe('Platform Engineering');
      expect((await call(w.owner, 'GET', `/api/resolve?space=${slug}&path=index.md`)).json<{ id: string }>().id).toBe(home!.id);
      const doc = (await call(w.owner, 'GET', `/api/pages/${home!.id}`)).json<PageDoc>();
      const lines = (doc.markdown ?? '').split('\n');
      expect(lines[0]).toBe('# Platform Engineering');
      expect(doc.markdown).toContain('Welcome to the Platform Engineering space.');
      expect(lines).toContain('## About this space');
      expect(lines.some((line) => /^_.+_$/.test(line))).toBe(true); // the italic prompt
      expect((doc.markdown ?? '').match(/Platform Engineering/g)).toHaveLength(2); // heading and welcome sentence

      // History starts with this text, so the first edit does not lose it.
      const history = (await call(w.owner, 'GET', `/api/pages/${home!.id}/history`)).json<{ history: Array<{ rev: number }> }>().history;
      expect(history).toHaveLength(1);
    });

    it('H3/H4: a name with markup characters, a line break or an emoji keeps its title and one heading line', async () => {
      for (const name of ['C# team', 'Q&A *live*', '---', 'two\nlines', 'Tom & Jerry <b>x</b>', '🚀 Launch', 'trailing backslash\\']) {
        const { slug } = await createViaApi(name);
        const home = (await treeOf(w.owner, slug)).find((node) => node.path === 'index.md');
        expect(home?.title, JSON.stringify(name)).toBe(collapse(name));
        expect((await pagesOf(slug)).map((page) => page.path), JSON.stringify(name)).toEqual(['index.md']);
      }
    });

    it('H5: the starter template keeps its own pages and its own home, and gets no second one', async () => {
      const { slug } = await createViaApi('Starter Team', 'starter');

      const pages = await pagesOf(slug);
      expect(pages.map((page) => page.path)).toEqual(['_templates/meeting-notes.md', 'how-we-work.md', 'index.md']);
      const home = pages.find((page) => page.path === 'index.md')!;
      expect(home.title).toBe('Home');
      expect(await bodyOf(home.id)).toContain('Welcome to your team workspace.');

      for (const page of pages) expect(await bodyOf(page.id), page.path).not.toContain('About this space');
      expect((await treeOf(w.owner, slug)).some((node) => node.kind === 'folder' && node.path === 'Runbooks')).toBe(true);
    });

    it('H9: storage.createSpace alone still writes no page; the home belongs to the authorized creation', async () => {
      const slug = (await S.transaction(() => rawStorage.createSpace(`Bare Storage ${Date.now()}`, w.owner.id))).slug;
      expect(await pagesOf(slug)).toEqual([]);
      await deleteTestSpace(slug); // it has no administrator: a later full backfill run would report it as failed
    });

    it('H11: two spaces of one name are two spaces, each with its own home', async () => {
      const first = await createViaApi('Twin Space');
      const second = await createViaApi('Twin Space');
      expect(second.slug).not.toBe(first.slug);
      const [a, b] = [await pagesOf(first.slug), await pagesOf(second.slug)];
      expect(a.map((page) => page.path)).toEqual(['index.md']);
      expect(b.map((page) => page.path)).toEqual(['index.md']);
      expect(a[0].id).not.toBe(b[0].id);
    });

    it('H11: a failure while the home is written leaves no space and no registration behind, and the same name can be w.created next', async () => {
      const name = `Rolled Back ${Date.now()}`;
      fault.next = new Error('disk full');
      const failed = await call(w.owner, 'POST', '/api/spaces', { name });
      expect(failed.statusCode).toBe(500);

      expect(await queryOne('SELECT 1 FROM spaces WHERE name = $1', [name])).toBeUndefined();
      expect((await S.current()).nodes.some((node) => node.name === name)).toBe(false);

      const { slug } = await createViaApi(name);
      expect((await pagesOf(slug)).map((page) => page.path)).toEqual(['index.md']);
    });

    it('X1: the home of a space is not readable or searchable by someone outside it', async () => {
      const { slug } = await createViaApi('Closed Room');
      const home = (await treeOf(w.owner, slug)).find((node) => node.path === 'index.md')!;

      expect([403, 404]).toContain((await call(w.stranger, 'GET', `/api/pages/${home.id}`)).statusCode);
      expect([403, 404]).toContain((await call(w.stranger, 'GET', `/api/spaces/${slug}/tree`)).statusCode);
      const hits = (await call(w.stranger, 'GET', '/api/search?q=closed')).json<{ hits: Array<{ space: string }> }>().hits;
      expect(hits.some((hit) => hit.space === slug)).toBe(false);
    });
  });
});
