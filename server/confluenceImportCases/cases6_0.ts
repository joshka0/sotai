import { textPage } from '../content/fixture.js';
import path from 'node:path';
import { describe, expect, it } from "vitest";
import { deleteTestSpace } from "../db/testSchema.js";
import * as storage from "../fixture.js";
import * as authStore from "../fixture.js";
import { getJob, resolveOrCreateTargetSpace, startImportJob } from "../confluenceImport.js";
import { pollUntil, startMockConfluence } from './common0.js';
import { sessionCaller } from './caller.js';





export function cases6_0():void {


  describe('resolveOrCreateTargetSpace', () => {
    it('a name that matches no existing space (by slug or by translit) creates a new one, with the caller as admin', async () => {
      const user = await authStore.createUser({ email: 'new-space@confimport-test.local', name: 'Owner', isAdmin: false });
      await authStore.grantCreator(user.id);
      const name = `Brand New Space ${Date.now()}`;
      const resolved = await resolveOrCreateTargetSpace(name, user.id);
      expect(resolved.isNew).toBe(true);
      expect(await storage.spaceExists(resolved.slug)).toBe(true);
      expect(await authStore.getMembershipRole(resolved.slug, user.id)).toBe('admin');
      await deleteTestSpace(resolved.slug);
    });

    it('an input that IS already an existing slug resolves to it, isNew:false (no duplicate created)', async () => {
      const user = await authStore.createUser({ email: 'existing-slug@confimport-test.local', name: 'Owner', isAdmin: false });
      await authStore.grantCreator(user.id);
      const existing = await storage.createSpace(`Pre Existing ${Date.now()}`, user.id);
      const resolved = await resolveOrCreateTargetSpace(existing.slug, user.id);
      expect(resolved).toEqual({ slug: existing.slug, isNew: false });
      await deleteTestSpace(existing.slug);
    });

    it('a NAME that translit-slugs to an already-existing space resolves to THAT space, not a fresh "-2" duplicate', async () => {
      const user = await authStore.createUser({ email: 'translit-match@confimport-test.local', name: 'Owner', isAdmin: false });
      await authStore.grantCreator(user.id);
      const stamp = Date.now();
      const existing = await storage.createSpace(`Engineering Docs ${stamp}`, user.id); // slug becomes "engineering-docs-<stamp>"-ish (translit'd + lowercased)
      // Re-typing the EXACT same display name (as "new space" mode's free-text field would) must resolve to the space that name already maps to, not create a near-duplicate.
      const resolved = await resolveOrCreateTargetSpace(`Engineering Docs ${stamp}`, user.id);
      expect(resolved).toEqual({ slug: existing.slug, isNew: false });
      const allWithPrefix = (await storage.listSpaces()).filter((s) => s.slug.startsWith(`engineering-docs-${stamp}`));
      expect(allWithPrefix.length).toBe(1); // exactly the original -- no "-2" sibling got created
      await deleteTestSpace(existing.slug);
    });
  });


  it('THE BUG, reproduced then fixed: importing into a nonexistent target-space NAME creates the space (creator admin) and the job proceeds past space resolution into the actual network walk', async () => {
    const user = await authStore.createUser({ email: 'proceeds@confimport-test.local', name: 'Owner', isAdmin: false });
      await authStore.grantCreator(user.id);
    const desiredName = `New Import Target ${Date.now()}`;

    // Mirrors exactly what the route now does: resolve/create BEFORE starting the job.
    const resolved = await resolveOrCreateTargetSpace(desiredName, user.id);
    expect(resolved.isNew).toBe(true);
    expect(await storage.spaceExists(resolved.slug)).toBe(true);
    expect(await authStore.getMembershipRole(resolved.slug, user.id)).toBe('admin');

    const job = await startImportJob(
      {
        pageUrl: 'https://nonexistent-confluence-host-xyz.invalid/wiki/spaces/ENG/pages/999/Test',
        auth: { kind: 'pat', token: 'irrelevant-for-this-test' },
        targetPath: '',
        includeChildren: false,
        targetSpace: resolved.slug,
      },
      sessionCaller(user),
      { name: user.name, email: user.email },
    );

    // Pre-fix, this never even got this far: the ROUTE itself 404'd on "space not
    // found" before startImportJob was ever called. Now the job's targetSpace is
    // correct from its very first (queued/running) state, not just once it finishes.
    expect(job.targetSpace).toBe(resolved.slug);

    await pollUntil(async () => (await getJob(job.id))?.status === 'error', 15_000);
    expect((await getJob(job.id))?.error).toBeTruthy();
    expect((await getJob(job.id))?.error).not.toContain('irrelevant-for-this-test'); // token never leaks into the error

    // The space itself is untouched by the later network failure -- it was
    // already fully created (and the creator already admin) before the walk began.
    expect(await storage.spaceExists(resolved.slug)).toBe(true);
    expect(await authStore.getMembershipRole(resolved.slug, user.id)).toBe('admin');

    await deleteTestSpace(resolved.slug);
    // Real PG + git init + a mock HTTP server: under a full parallel suite this
    // brushes against the default 5s (seen at 5006ms) while passing comfortably
    // in isolation.
  }, 15_000);


  it('HAPPY PATH end-to-end against a real local mock Confluence server: new space created, page imported, content correct, job reaches done', async () => {
    const user = await authStore.createUser({ email: 'happy-path@confimport-test.local', name: 'Owner', isAdmin: false });
      await authStore.grantCreator(user.id);
    const { base, server } = await startMockConfluence('42', 'Hello From Mock Confluence', '<p>Hello <strong>world</strong>.</p>');
    let slug: string | undefined;

    try {
      const desiredName = `Happy Path Import ${Date.now()}`;
      const resolved = await resolveOrCreateTargetSpace(desiredName, user.id);
      slug = resolved.slug;

      const job = await startImportJob(
        { pageUrl: `${base}/wiki/spaces/ENG/pages/42/Hello`, auth: { kind: 'pat', token: 'mock-token' }, targetPath: '', includeChildren: false, targetSpace: resolved.slug },
        sessionCaller(user),
        { name: user.name, email: user.email },
      );

      await pollUntil(async () => (await getJob(job.id))?.status === 'done', 15_000);
      expect((await getJob(job.id))?.error).toBeNull();
      expect((await getJob(job.id))?.targetSpace).toBe(resolved.slug);

      const rootPage = await storage.resolve(resolved.slug, ''); // '' -> falls back to the space's own index.md
      const body = await storage.readFreshDocBody(rootPage.id);
      expect(body).toContain('# Hello From Mock Confluence');
      expect(body).toContain('Hello **world**.');
    } finally {
      await new Promise((r) => server.close(r));

      if (slug) await deleteTestSpace(slug);
    }
  }, 20_000);
 // vitest's default 5s test-level timeout is shorter than the pollUntil ceiling above

  it('REGRESSION: importing into an existing space with pages (target = space root) must not take over the space home index.md -- the page lands as a visible tree node', async () => {
    const user = await authStore.createUser({ email: 'visible-root@confimport-test.local', name: 'Owner', isAdmin: false });
      await authStore.grantCreator(user.id);
    const { base, server } = await startMockConfluence('44', 'Q3 2026', '<p>Backlog.</p>');
    let slug: string | undefined;

    try {
      const resolved = await resolveOrCreateTargetSpace(`Visible Root ${Date.now()}`, user.id);
      slug = resolved.slug;
      const existing = await storage.createPage({ space: slug, parentPath: '', title: 'Existing Page', kind: 'doc' });
      await textPage(slug,'index.md','# Space home\n');
      const homeBefore = await storage.resolve(slug, '');
      const homeBodyBefore = await storage.readFreshDocBody(homeBefore.id);

      const job = await startImportJob(
        { pageUrl: `${base}/wiki/spaces/ENG/pages/44/Q3`, auth: { kind: 'pat', token: 'mock-token' }, targetPath: '', includeChildren: false, targetSpace: slug },
        sessionCaller(user),
        { name: user.name, email: user.email },
      );

      await pollUntil(async () => (await getJob(job.id))?.status === 'done', 15_000);
      expect((await getJob(job.id))?.error).toBeNull();

      // The space home is untouched ...
      const homeAfter = await storage.resolve(slug, '');
      expect(homeAfter.id).toBe(homeBefore.id);
      expect(await storage.readFreshDocBody(homeAfter.id)).toBe(homeBodyBefore);

      // ... and the imported root is a real, listed tree node (the sidebar hides only the root index.md).
      const tree = await storage.getTree(slug);
      const flat: Array<{ id: string; path: string; title: string }> = [];

      const walk = (nodes: Array<{ id: string; path: string; title: string; children: unknown[] }>): void => {
        for (const n of nodes) {
          flat.push(n);
          walk(n.children as typeof nodes);
        }
      };

      walk(tree);
      const imported = flat.find((n) => n.title === 'Q3 2026');
      expect(imported).toBeDefined();
      expect(imported!.path).toBe('q3-2026/index.md');
      expect(flat.some((n) => n.id === existing.id)).toBe(true);
      expect(tree[0].kind).toBe('folder');
      expect(tree[0].children.flatMap(n => [n, ...n.children]).some(n => n.id === imported!.id)).toBe(true);
    } finally {
      await new Promise((r) => server.close(r));

      if (slug) await deleteTestSpace(slug);
    }
  }, 30_000);
}
