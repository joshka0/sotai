import { describe, expect, it } from "vitest";
import { deleteTestSpace } from "../db/testSchema.js";
import * as storage from "../fixture.js";
import * as authStore from "../fixture.js";
import { chooseRootBaseDir, getJob, resolveOrCreateTargetSpace, startImportJob } from "../confluenceImport.js";
import { pollUntil, startMockConfluence, writeIndexedPage } from './common0.js';
import { sessionCaller } from './caller.js';



export function cases6_1():void {


  describe('chooseRootBaseDir (where the imported root page lands)', () => {
    it('empty space (placeholder home only): the root becomes the space home, as before', async () => {
      const user = await authStore.createUser({ email: 'base-empty@confimport-test.local', name: 'Owner', isAdmin: false });
      await authStore.grantCreator(user.id);
      const { slug } = await resolveOrCreateTargetSpace(`Base Empty ${Date.now()}`, user.id);

      try {
        expect(await chooseRootBaseDir(slug, '', 'r1', 'Root', {})).toBe('');
      } finally {
        await deleteTestSpace(slug);
      }
    });

    it('space with other pages: the root goes into its own sub-directory; a taken slug gets -2; a re-import reuses the earlier sub-directory', async () => {
      const user = await authStore.createUser({ email: 'base-busy@confimport-test.local', name: 'Owner', isAdmin: false });
      await authStore.grantCreator(user.id);
      const { slug } = await resolveOrCreateTargetSpace(`Base Busy ${Date.now()}`, user.id);

      try {
        await storage.createPage({ space: slug, parentPath: '', title: 'Some Page', kind: 'doc' });
        expect(await chooseRootBaseDir(slug, '', 'r1', 'Q3 2026', {})).toBe('q3-2026');
        // A page already occupying the natural slug pushes the import to -2.
        await storage.createPage({ space: slug, parentPath: '', title: 'Q3 2026', kind: 'doc' });
        expect(await chooseRootBaseDir(slug, '', 'r1', 'Q3 2026', {})).toBe('q3-2026-2');
        // Re-import: the map says r1 already lives at q3-2026-2/index.md (indexed) -> same place.
        await writeIndexedPage(slug, 'q3-2026-2/index.md', 'Q3 2026');
        expect(await chooseRootBaseDir(slug, '', 'r1', 'Q3 2026', { r1: 'q3-2026-2/index.md' })).toBe('q3-2026-2');
        // A map entry pointing at the space-root index.md (the old buggy placement) is NOT reused in a busy space.
        expect(await chooseRootBaseDir(slug, '', 'r2', 'Fresh', { r2: 'index.md' })).toBe('fresh');
      } finally {
        await deleteTestSpace(slug);
      }
    });

    it('nested target: a folder with its own index.md gets the root as a child instead of being replaced; a folder without one keeps the old behaviour', async () => {
      const user = await authStore.createUser({ email: 'base-nested@confimport-test.local', name: 'Owner', isAdmin: false });
      await authStore.grantCreator(user.id);
      const { slug } = await resolveOrCreateTargetSpace(`Base Nested ${Date.now()}`, user.id);

      try {
        await writeIndexedPage(slug, 'parent/index.md', 'Parent');
        await writeIndexedPage(slug, 'bare/kid.md', 'Kid');
        expect(await chooseRootBaseDir(slug, 'parent', 'r1', 'Imported', {})).toBe('parent/imported');
        expect(await chooseRootBaseDir(slug, 'bare', 'r1', 'Imported', {})).toBe('bare');
        expect(await chooseRootBaseDir(slug, 'no-such-folder', 'r1', 'Imported', {})).toBe('no-such-folder');
      } finally {
        await deleteTestSpace(slug);
      }
    });
  });


  it('round 19 point 5b, end-to-end: a genuinely empty Confluence page imports with a valid `[!NOTE]` placeholder, not a blank body', async () => {
    const user = await authStore.createUser({ email: 'empty-page@confimport-test.local', name: 'Owner', isAdmin: false });
      await authStore.grantCreator(user.id);
    // export_view for a page that's blank in Confluence -- e.g. a title-only "folder" page -- often comes back as just a stray empty paragraph.
    const { base, server } = await startMockConfluence('43', 'An Empty Page', '<p> </p>');
    let slug: string | undefined;

    try {
      const desiredName = `Empty Page Import ${Date.now()}`;
      const resolved = await resolveOrCreateTargetSpace(desiredName, user.id);
      slug = resolved.slug;

      const job = await startImportJob(
        { pageUrl: `${base}/wiki/spaces/ENG/pages/43/Empty`, auth: { kind: 'pat', token: 'mock-token' }, targetPath: '', includeChildren: false, targetSpace: resolved.slug },
        sessionCaller(user),
        { name: user.name, email: user.email },
      );

      await pollUntil(async () => (await getJob(job.id))?.status === 'done', 15_000);
      expect((await getJob(job.id))?.error).toBeNull();

      const rootPage = await storage.resolve(resolved.slug, '');
      const body = await storage.readFreshDocBody(rootPage.id);
      expect(body).toContain('# An Empty Page');
      expect(body).toContain('> [!NOTE]'); // valid bracket syntax -- what web/src/markdown/alerts.ts actually recognizes
      expect(body).not.toMatch(/>\s*!NOTE(?!\])/); // never the broken bracket-less form seen in prod
    } finally {
      await new Promise((r) => server.close(r));

      if (slug) await deleteTestSpace(slug);
    }
  }, 20_000);
}
