/**
 * The shared read tools answer for their viewer only (Bedrock layer 3 review,
 * fix round 4). Cursor, MCP and Bedrock use the same tools, so each case goes
 * through the shared tool handle:
 *  - F1: a public run never sees front matter: no properties, no front matter tags;
 *  - F3: sotai_list_spaces counts only the pages the caller may read;
 *  - F4: a link to a page the caller cannot read is listed and drawn exactly
 *    like a link to a page that does not exist.
 * PostgreSQL, storage, authorization and MCP are real.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { User } from '../../shared/contracts.js';
import { RunWrites } from '../db/runWrites.js';

const { setUpTestSchema, deleteTestSpace } = await import('../db/testSchema.js');

const fixture = await import('../fixture.js');

const { setSpacePublicSettings } = await import('../publicSites.js');

const { openAssistantTools } = await import('./tools.js');

const storage = await import('../storage.js');

type Handle = Awaited<ReturnType<typeof openAssistantTools>>;

describe('shared read tools filter for their viewer (real PG, in-process MCP)', () => {
  let teardownSchema: () => Promise<void>;
  const stamp = Date.now();
  let admin: User;
  let viewer: User;
  let visitor: User;
  let slug: string;
  const handles: Handle[] = [];
  const ids = { secretDoc: '', linking: '' };

  async function tools(user: User, publicSpace?: string): Promise<Handle> {
    const handle = await openAssistantTools(user, 'ask', {
      writes: new RunWrites(), runId: 'r', conversationId: 'c', space: slug, pageId: null, signal: new AbortController().signal,
      ...(publicSpace ? { publicSpace } : {}),
    });

    handles.push(handle);

    return handle;
  }

  async function call(handle: Handle, name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
    const result = await handle.call(name, args);

    if (result.isError) throw new Error(`${name} failed: ${result.text}`);

    return JSON.parse(result.text) as Record<string, unknown>;
  }

  async function page(title: string, docBody: string): Promise<string> {
    return (await fixture.createPage({ space: slug, parentPath: '', title, kind: 'doc' }, { docBody })).id;
  }

  async function restrict(id: string): Promise<void> {
    await fixture.setAccess(admin, await storage.requireEntry(id), 'restricted', []);
  }

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    admin = await fixture.createUser({ email: `filters-admin-${stamp}@test.local`, name: 'Admin', isAdmin: true });
    viewer = await fixture.createUser({ email: `filters-viewer-${stamp}@test.local`, name: 'Viewer', isAdmin: false });
    visitor = (await fixture.findUserById(fixture.PUBLIC_VISITOR_USER_ID))!;
    slug = (await fixture.createSpace(`Filters ${stamp}`, admin.id)).slug;
    await fixture.setMembership(slug, admin.id, 'admin');
    await fixture.setMembership(slug, viewer.id, 'viewer');
    ids.secretDoc = await page('Costed', '---\ninternal_cost: 12345\ntags: [fmsecret]\n---\n# Costed\n\nPublic text #bodytag\n');
    await fixture.setSpaceVisibility(slug, 'public');
    await setSpacePublicSettings(slug, { subdomain: null, domain: null, allowDownload: false, allowAssistant: true });
  });

  afterAll(async () => {
    await Promise.all(handles.map((h) => h.close()));
    await deleteTestSpace(slug).catch(() => {});
    await teardownSchema();
  });

  it('F1: a public run sees no property and no front matter tag through sotai_get_page_metadata or sotai_list_tags', async () => {
    // Positive control: a member does see the front matter.
    const member = await tools(viewer);
    expect(JSON.stringify(await call(member, 'sotai_get_page_metadata', { id: ids.secretDoc }))).toContain('internal_cost');

    const visitorTools = await tools(visitor, slug);
    const metadata = JSON.stringify(await call(visitorTools, 'sotai_get_page_metadata', { id: ids.secretDoc }));
    expect(metadata).toContain('bodytag');
    expect(metadata).not.toContain('internal_cost');
    expect(metadata).not.toContain('12345');
    expect(metadata).not.toContain('fmsecret');
    const tags = JSON.stringify(await call(visitorTools, 'sotai_list_tags', { space: slug }));
    expect(tags).toContain('bodytag');
    expect(tags).not.toContain('fmsecret');
  });

  it('F3: sotai_list_spaces counts only readable pages; a new restricted page does not change the count', async () => {
    const member = await tools(viewer);
    // The text form of sotai_list_spaces is the bare array.
    const count = async () => ((await call(member, 'sotai_list_spaces', {})) as unknown as Array<{ slug: string; pageCount: number }>).find((s) => s.slug === slug)!.pageCount;
    const before = await count();
    await restrict(await page(`Hidden count ${stamp}`, '# Hidden count\n\nHidden.\n'));
    expect(await count()).toBe(before);
  });

  it('F4: a link to a hidden page is listed and drawn like a link to an absent page', async () => {
    const hidden = await page('Hidden target', '# Hidden target\n\nHidden.\n');
    await restrict(hidden);
    const hiddenPath = (await storage.requireEntry(hidden)).relPath;
    // Linked by path, so the wikilink resolves to the hidden page.
    ids.linking = await page('Linking', `# Linking\n\nSee [[${hiddenPath.replace(/\.md$/, '')}]] and [[absent-target]].\n`);
    const member = await tools(viewer);
    const listing = await call(member, 'sotai_list_unresolved_links', { space: slug });
    const fromLinking = (listing.links as Array<{ sourceId: string; targetPath: string }>).filter((l) => l.sourceId === ids.linking);
    // Each shows the path its written link names, as an absent target would.
    expect(fromLinking.map((l) => l.targetPath).sort()).toEqual(['absent-target.md', hiddenPath].sort());

    const graph = JSON.stringify(await call(member, 'sotai_get_graph', { space: slug, unresolved: true }));
    const ghosts = (JSON.parse(graph).nodes as Array<{ id: string; kind?: string; path?: string }>).filter((n) => JSON.stringify(n).includes('absent-target') || JSON.stringify(n).includes(hiddenPath.replace(/\.md$/, '')));
    expect(ghosts).toHaveLength(2);
  });
});
