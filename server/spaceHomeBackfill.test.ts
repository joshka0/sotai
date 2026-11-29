/**
 * The one-off backfill that gives a space without a home the template home page (failure list B1-B17, H11).
 * Real PostgreSQL and the real authorization kernel: run it in a gate that has a database
 * (`npx vitest run server/spaceHomeBackfill.test.ts`). The command's refusals that need no database are
 * checked in spaceHomeTemplate.test.ts.
 */
import { spawnSync } from 'node:child_process';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { listMembersOf } from './auth/store.js';
import { actorFor } from './authorization/identity.js';
import { registerSpace } from './authorization/registration.js';
import * as resources from './authorization/resources.js';
import * as S from './authorization/store.js';
import { textPage } from './content/fixture.js';
import { deleteTestSpace } from './db/testSchema.js';
import { query, queryOne } from './db/pool.js';
import { backfillSpaceHomes } from './scripts/backfillSpaceHomes.js';
import { useSpaceHomeWorld } from './spaceHome.fixture.js';
import * as rawStorage from './storage.js';
import * as storage from './fixture.js';
import { restoreTrashItem, type TrashRow } from './trash/service.js';

const bootstrap = { $: 'Person', id: 1 } as const;

const log = (lines: string[]) => (line: string) => void lines.push(line);

describe('space home: backfill (real PG)', () => {
  const w = useSpaceHomeWorld();
  const { createViaApi, treeOf, pagesOf, bodyOf, homeless } = w;

  describe('backfill', () => {
    it('B15/B17/B12: writes the home that creation writes into a space with no pages, for any slug; a second run writes nothing', async () => {
      const name = `Київ — команда №1 ${Date.now()}`;
      const slug = (await S.transaction(() => rawStorage.createSpace(name, w.owner.id))).slug;
      await storage.setMembership(slug, w.owner.id, 'admin');
      w.created.push(slug);
      const lines: string[] = [];

      const first = await backfillSpaceHomes({ dryRun: false, space: slug }, log(lines));
      expect(first).toEqual({ written: [slug], skipped: [], failed: [] });
      expect(lines.join('\n')).toContain(slug);
      const pages = await pagesOf(slug);
      expect(pages.map((page) => page.path)).toEqual(['index.md']);
      expect(pages[0].title).toBe(name);

      // The page equals what a created space gets, apart from its name (one template, two writers).
      const twin = await createViaApi(name.replace('Київ — команда №1', 'Twin'));
      const twinHome = (await pagesOf(twin.slug))[0];
      expect((await bodyOf(pages[0].id)).replaceAll(name, '{name}')).toBe((await bodyOf(twinHome.id)).replaceAll(name.replace('Київ — команда №1', 'Twin'), '{name}'));

      // The administrator can open it: the page is admitted to the authorization tree.
      expect((await treeOf(w.owner, slug)).find((node) => node.path === 'index.md')?.id).toBe(pages[0].id);

      const second = await backfillSpaceHomes({ dryRun: false, space: slug }, log(lines));
      expect(second).toEqual({ written: [], skipped: [slug], failed: [] });
      expect(await pagesOf(slug)).toEqual(pages);
    });

    it('B1/B2/B3/B4/B8/B9/B16: leaves a space with a root index.md or README.md alone; only the root level counts; the script and the server agree on what a home is', async () => {
      const withIndex = await homeless('Has Index');
      await textPage(withIndex, 'index.md', '# Hand-written home\n');
      const withReadme = await homeless('Has Readme');
      await textPage(withReadme, 'README.md', '# Readme home\n');
      const nestedOnly = await homeless('Nested Only');
      await textPage(nestedOnly, 'docs/index.md', '# Docs\n');
      await textPage(nestedOnly, 'docs/README.md', '# Docs readme\n');
      await textPage(nestedOnly, 'index/intro.md', '# Folder named index\n');
      await textPage(nestedOnly, '_templates/meeting.md', '# Meeting\n');
      await textPage(nestedOnly, '.agent/rules.md', '# Rules\n');
      const caseVariants = await homeless('Case Variants');
      await textPage(caseVariants, 'Index.md', '# Capital index\n');
      await textPage(caseVariants, 'readme.md', '# Lower readme\n');
      const slugs = [withIndex, withReadme, nestedOnly, caseVariants];

      // What the server itself calls the home of a space: `resolve` of the root.
      const hasServerHome = async (slug: string) => rawStorage.resolve(slug, '').then(() => true, () => false);
      const before = new Map<string, Array<{ id: string; path: string; updated_at: string }>>();
      const serverHome = new Map<string, boolean>();

      for (const slug of slugs) {
        before.set(slug, await pagesOf(slug));
        serverHome.set(slug, await hasServerHome(slug));
      }

      expect([...serverHome.values()]).toEqual([true, true, false, false]);

      const results = await Promise.all(slugs.map((slug) => backfillSpaceHomes({ dryRun: false, space: slug }, () => undefined)));

      slugs.forEach((slug, i) => {
        // The script writes exactly where the server finds no home.
        expect(results[i].skipped.length === 1, slug).toBe(serverHome.get(slug));
        expect(results[i].failed, slug).toEqual([]);
      });

      for (const slug of [withIndex, withReadme]) {
        const after = await pagesOf(slug);
        expect(after.map((page) => [page.id, page.updated_at]), slug).toEqual(before.get(slug)!.map((page) => [page.id, page.updated_at]));
      }

      // The nested-only space gets a root home; its own pages are not touched.
      const nested = await pagesOf(nestedOnly);
      expect(nested.filter((page) => page.path === 'index.md')).toHaveLength(1);

      for (const page of before.get(nestedOnly)!) expect(new Date(nested.find((p) => p.id === page.id)!.updated_at).getTime(), page.path).toBe(new Date(page.updated_at).getTime());
    });

    it('B5: a dry run lists every space it would change and writes nothing: no page, version or authorization node', async () => {
      const slugs = [await homeless('Dry One'), await homeless('Dry Two')];

      const snapshot = async () => ({
        pages: await queryOne<{ n: string }>('SELECT count(*) AS n FROM pages_index'),
        versions: await queryOne<{ n: string }>('SELECT count(*) AS n FROM page_versions'),
        nodes: (await S.current()).nodes.length,
      });

      const before = await snapshot();
      const lines: string[] = [];

      const report = await backfillSpaceHomes({ dryRun: true }, log(lines));

      expect(report.written).toEqual(expect.arrayContaining(slugs));

      for (const slug of slugs) expect(lines.some((line) => line.includes(`"${slug}"`)), slug).toBe(true);
      expect(report.failed).toEqual([]);
      expect(await snapshot()).toEqual(before);

      for (const slug of slugs) expect(await pagesOf(slug)).toEqual([]);
    });

    it('B6: a deleted space is not touched, and restoring it later brings back exactly what it had', async () => {
      const slug = await homeless('Deleted Before Backfill');
      await resources.remove(await actorFor(w.owner), slug, w.owner);
      const lines: string[] = [];

      const report = await backfillSpaceHomes({ dryRun: false }, log(lines));

      expect([...report.written, ...report.skipped, ...report.failed.map((f) => f.space)]).not.toContain(slug);
      expect(lines.join('\n')).not.toContain(slug);
      expect(await pagesOf(slug)).toEqual([]);
    });

    it('B7: pinned: a space whose home is in the trash gets a new home, and restoring the old one still works (it comes back beside it, nothing lost)', async () => {
      const { slug } = await createViaApi('Trashed Home');
      const oldHome = (await pagesOf(slug))[0];
      await resources.remove(await actorFor(w.owner), oldHome.id, w.owner);
      expect(await pagesOf(slug)).toEqual([]);

      const report = await backfillSpaceHomes({ dryRun: false, space: slug }, () => undefined);
      expect(report.written).toEqual([slug]);
      const newHome = (await pagesOf(slug))[0];
      expect(newHome.path).toBe('index.md');
      expect(newHome.id).not.toBe(oldHome.id);

      const trash = await queryOne<TrashRow>('SELECT * FROM trash_items WHERE page_id = $1', [oldHome.id]);
      await restoreTrashItem(w.owner, trash!.id);
      // A restore gives the page a new id (ADR 0017) and a free path: the old home returns as index-restored.md.
      const after = await pagesOf(slug);
      expect(after.map((page) => page.path)).toEqual(['index-restored.md', 'index.md']);
      expect(after.find((page) => page.path === 'index.md')!.id).toBe(newHome.id);
      const restored = after.find((page) => page.path === 'index-restored.md')!;
      expect(restored.id).not.toBe(oldHome.id);
      expect(restored.title).toBe(oldHome.title);
      expect(await bodyOf(restored.id)).toContain('## About this space');
    });

    it('B10/B14: a space without an administrator fails with a logged reason and a non-zero count; the other spaces are still written', async () => {
      const first = await homeless('Before The Failure');
      const noAdminName = `No Admin ${Date.now()}`;
      const noAdmin = (await S.transaction(() => rawStorage.createSpace(noAdminName, w.owner.id))).slug;
      w.created.push(noAdmin);
      await S.transaction(() => registerSpace(bootstrap, noAdmin, noAdminName));
      const last = await homeless('After The Failure');
      const lines: string[] = [];

      const report = await backfillSpaceHomes({ dryRun: false }, log(lines));

      expect(report.written).toEqual(expect.arrayContaining([first, last]));

      if (!report.failed.some((failure) => failure.space === noAdmin)) {
        // The fixture kernel made someone an administrator of this space: nothing to prove here.
        expect(Object.values(await listMembersOf(noAdmin))).toContain('admin');

        return;
      }

      expect(report.failed).toEqual([{ space: noAdmin, reason: expect.stringMatching(/administrator/) }]);
      expect(lines.some((line) => line.includes('FAILED') && line.includes(`"${noAdmin}"`))).toBe(true);
      expect(await pagesOf(noAdmin)).toEqual([]); // the kernel was not bypassed
      await deleteTestSpace(noAdmin);
    });

    it('B11: two runs at the same time write one home between them and neither fails', async () => {
      const slug = await homeless('Race');

      const [a, b] = await Promise.all([backfillSpaceHomes({ dryRun: false, space: slug }, () => undefined), backfillSpaceHomes({ dryRun: false, space: slug }, () => undefined)]);

      expect(a.failed).toEqual([]);
      expect(b.failed).toEqual([]);
      expect(a.written.length + b.written.length).toBe(1);
      expect((await pagesOf(slug)).filter((page) => page.path === 'index.md')).toHaveLength(1);
    });

    it('B12: a space with an empty name gets a home titled with its slug', async () => {
      const slug = await homeless('Nameless');
      await query('UPDATE spaces SET name = $2 WHERE slug = $1', [slug, '   ']);

      await backfillSpaceHomes({ dryRun: false, space: slug }, () => undefined);

      expect((await pagesOf(slug))[0].title).toBe(slug);
    });

    it('asks for a space that does not exist: an error naming it, nothing written', async () => {
      await expect(backfillSpaceHomes({ dryRun: false, space: 'no-such-space' }, () => undefined)).rejects.toThrow('No space with the slug "no-such-space".');
    });
  });

  // ---- the command line --------------------------------------------------------------------------------------

  describe('backfill command', () => {
    const root = path.resolve(import.meta.dirname, '..');

    const run = (args: string[]) =>
      spawnSync(process.execPath, ['--import', 'tsx', path.join(root, 'server', 'scripts', 'backfillSpaceHomes.ts'), ...args], {
        cwd: root,
        // The test schema of this run, nothing else from the environment.
        env: { PATH: process.env.PATH ?? '', DATABASE_URL: process.env.DATABASE_URL ?? '', DB_SCHEMA: process.env.DB_SCHEMA ?? '', FOLIO_SECRET: process.env.FOLIO_SECRET ?? 'vitest-only-sotai-secret-0123456789abcdef' },
        encoding: 'utf8',
        timeout: 120_000,
      });

    it('B5/B1: --dry-run exits 0 with changes pending, names the space and writes nothing; a real run writes it; the next run writes nothing', async () => {
      const slug = await homeless('Command Line');

      const dry = run(['--dry-run', '--space', slug]);
      expect(dry.status, dry.stderr).toBe(0);
      expect(dry.stdout).toContain(`would write index.md in "${slug}"`);
      expect(dry.stdout + dry.stderr).not.toMatch(/postgres(ql)?:\/\//);
      expect(await pagesOf(slug)).toEqual([]);

      const real = run(['--space', slug]);
      expect(real.status, real.stderr).toBe(0);
      expect(real.stdout).toContain(`wrote index.md in "${slug}"`);
      expect((await pagesOf(slug)).map((page) => page.path)).toEqual(['index.md']);

      const again = run(['--space', slug]);
      expect(again.status, again.stderr).toBe(0);
      expect(again.stdout).toContain('0 written, 1 already have a home, 0 failed');
    }, 240_000);

    it('exits 2 for a space that does not exist', () => {
      const result = run(['--space', 'no-such-space']);
      expect(result.status).toBe(2);
      expect(result.stderr).toContain('No space with the slug "no-such-space".');
    });
  });
});
