/**
 * The destination of a running Markdown import. Real PG, the worker called
 * directly. A hook runs when the worker announces the page it converts next.
 * R05: when the importer loses CreatePage authority on a page's exact
 * destination, nothing of that page is published and the job stops.
 * R06: the job follows its root folder by identity: a moved root receives the
 * later pages, and a trashed root is never recreated.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { User } from '../../shared/contracts.js';
import type { Node } from '../authorization/store.js';

const hook = vi.hoisted(() => ({ title: '', run: null as null | (() => Promise<void>) }));

vi.mock('../importJobs.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../importJobs.js')>();

  return {
    ...actual,
    setJob: async (id: string, patch: Parameters<typeof actual.setJob>[1]) => {
      if (hook.run && patch.currentTitle === hook.title) { const run = hook.run; hook.run = null; await run(); }

      return actual.setJob(id, patch);
    },
  };
});

const { setUpTestSchema, deleteTestSpace } = await import('../db/testSchema.js');

const fixture = await import('../fixture.js');

const store = await import('../authorization/store.js');

const resources = await import('../authorization/resources.js');

const { actorFor } = await import('../authorization/identity.js');

const { query } = await import('../db/pool.js');

const { getStoredJob, insertJob, newJob } = await import('../importJobs.js');

const { buildManifest } = await import('./manifest.js');

const { runMarkdownImport } = await import('./job.js');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

describe('the destination of a running Markdown import', () => {
  let teardown: () => Promise<void>;
  let owner: User;
  let importer: User;
  const spaces: string[] = [];

  async function run(files: Record<string, Buffer | string>, title: string, during: (space: string, root: () => Promise<Node>) => Promise<void>) {
    const space = (await fixture.createSpace(`Import destination ${Date.now()}`, owner.id)).slug;
    spaces.push(space);
    await fixture.setMembership(space, owner.id, 'admin');
    await fixture.setMembership(space, importer.id, 'editor');
    const name = `Import ${randomUUID().slice(0, 8)}`;
    const root = async () => (await store.current()).nodes.find((n) => n.space === space && n.type === 'folder' && n.name === name)!;
    hook.title = title;
    hook.run = () => during(space, root);
    const job = newJob(randomUUID(), 'markdown', space);
    await insertJob(job, importer.id);
    const caller = { userId: importer.id, kind: 'session' as const, credentialId: 'job-test', reauthenticate: async () => ({ user: importer, kind: 'session' as const, credentialId: 'job-test' }) };
    const manifest = buildManifest(Object.entries(files).map(([path, bytes]) => ({ path, bytes: Buffer.from(bytes) })));
    await runMarkdownImport(job.id, caller, { space, targetPath: '', name }, manifest);

    return { space, root, job: (await getStoredJob(job.id))! };
  }

  beforeAll(async () => {
    teardown = await setUpTestSchema();
    owner = await fixture.createUser({ email: `import-dest-owner-${Date.now()}@test.local`, name: 'Owner', isAdmin: false });
    importer = await fixture.createUser({ email: `import-dest-${Date.now()}@test.local`, name: 'Importer', isAdmin: false });
  }, 30_000);

  afterAll(async () => {
    await Promise.all(spaces.map((s) => deleteTestSpace(s).catch(() => {})));
    await teardown();
  });

  it('stops before publishing an attachment whose page lost its destination authority (R05)', async () => {
    const marked = Buffer.concat([PNG, Buffer.from(randomUUID())]);

    const { job } = await run({ 'A.md': '# A\n', 'A/child.md': '# Child\n\n![p](../pic.png)\n', 'pic.png': marked, 'z/other.md': '# Other\n' }, 'Child', async (space) => {
      const a = (await store.current()).nodes.find((n) => n.space === space && n.type === 'page' && n.name === 'A')!;
      await fixture.setAccess(owner, (await fixture.getEntry(a.id))!, 'restricted', []);
    });

    expect(job).toMatchObject({ status: 'error', reasonCode: 'forbidden' });
    expect(job.report.imported.map((page) => page.title)).toEqual(['A']);
    expect(await query('SELECT 1 FROM assets WHERE size = $1', [marked.length])).toEqual([]);
  });

  it('writes later pages into the moved root (R06)', async () => {
    const { job, root } = await run({ 'one.md': '# One\n', 'two.md': '# Two\n' }, 'Two', async (space, current) => {
      const actor = await actorFor(owner);
      const elsewhere = await resources.createFolder(actor, space, 'Elsewhere');
      await resources.move(actor, (await current()).id, elsewhere.id, owner);
    });

    expect(job.status).toBe('done');
    const pages = (await store.current()).nodes.filter((n) => job.report.imported.some((page) => page.id === n.id));
    expect(pages.map((page) => page.parent)).toEqual([(await root()).id, (await root()).id]);
  });

  it('imports pages whose folders it creates under the root', async () => {
    const { job } = await run({ 'top.md': '# Top\n', 'guides/deep/page.md': '# Deep\n' }, '', async () => {});
    expect(job.status).toBe('done');
    expect(job.report.imported.map((page) => page.title).sort()).toEqual(['Deep', 'Top']);
  });

  it('stops without recreating a trashed root (R06)', async () => {
    let rootPath = '';

    const { job, space } = await run({ 'one.md': '# One\n', 'two.md': '# Two\n' }, 'Two', async (_space, current) => {
      const node = await current();
      rootPath = node.path;
      await resources.remove(await actorFor(owner), node.id, owner);
    });

    expect(job.status).toBe('error');
    expect(job.report.imported.map((page) => page.title)).toEqual(['One']);
    expect((await store.current()).nodes.filter((n) => n.space === space && !n.deleted && n.path === rootPath)).toEqual([]);
  });
});
