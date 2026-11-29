/** Retained content rows, revisions, live metadata and first-bind snapshots. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import * as collab from './collab.js';
import { loadSnapshot, storeClientSnapshot } from './content/roomSnapshot.js';
import { readPageContentRow } from './content/pageContent.js';
import { listPageVersions } from './content/history.js';

let teardownSchema: () => Promise<void>;

beforeAll(async () => {
  teardownSchema = await setUpTestSchema();
});

afterAll(async () => {
  await teardownSchema();
});

async function page(label: string, kind: Parameters<typeof storage.createPage>[0]['kind'] = 'doc'): Promise<{ space: string; id: string }> {
  const space = await storage.createSpace(`Retained ${label} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, null);
  const created = await storage.createPage({ space: space.slug, parentPath: '', title: label, kind });

  return { space: space.slug, id: created.id };
}

describe('icon and cover: set, clear, preserve (row and index)', () => {
  it('non-live set, clear and preserve', async () => {
    const { space, id } = await page('Icon NonLive');

    try {
      await storage.writeDocBody(id, '# Icon NonLive\n\nBody.\n', '🎯', '🖼');
      let entry = await storage.requireEntry(id);
      expect(entry.icon).toBe('🎯');
      expect(entry.cover).toBe('🖼');

      await storage.writeDocBody(id, '# Icon NonLive\n\nBody.\n', null, null);
      entry = await storage.requireEntry(id);
      expect(entry.icon).toBeUndefined();
      expect(entry.cover).toBeUndefined();
      expect((await storage.readCommittedBody(id))).not.toContain('icon:');

      await storage.writeDocBody(id, '# Icon NonLive\n\nBody.\n', '🎯', undefined);
      await storage.writeDocBody(id, '# Icon NonLive\n\nEdited body.\n');
      entry = await storage.requireEntry(id);
      expect(entry.icon).toBe('🎯'); // a body-only edit preserves it
    } finally {
      await deleteTestSpace(space);
    }
  });

  it('live set, clear and preserve commit at once', async () => {
    const { space, id } = await page('Icon Live');
    const bodyText = '# Icon Live\n\nBody.\n';
    await storage.writeDocBody(id, bodyText);
    const room = new Y.Doc();
    await collab.bindState(id, room);
    const { docs } = (await import('node:module')).createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
    docs.set(id, room);

    try {
      await collab.applyMarkdownUpdate(id, bodyText, '🎯', undefined);
      let entry = await storage.requireEntry(id);
      expect(entry.icon).toBe('🎯');
      expect((await readPageContentRow(id))!.body).toContain('icon:');

      await collab.applyMarkdownUpdate(id, bodyText, null, undefined); // body unchanged
      entry = await storage.requireEntry(id);
      expect(entry.icon).toBeUndefined();
      expect((await readPageContentRow(id))!.body).not.toContain('icon:');

      await collab.applyMarkdownUpdate(id, bodyText, '🎯', undefined);
      await collab.applyMarkdownUpdate(id, '# Icon Live\n\nEdited, no override.\n');
      entry = await storage.requireEntry(id);
      expect(entry.icon).toBe('🎯');
    } finally {
      docs.delete(id);
      await deleteTestSpace(space);
    }
  });

  it('the three-way resolveIconCoverOverride truth table still holds', () => {
    expect(storage.resolveIconCoverOverride(undefined, '🎯')).toBe('🎯');
    expect(storage.resolveIconCoverOverride(undefined, undefined)).toBeUndefined();
    expect(storage.resolveIconCoverOverride(null, '🎯')).toBeUndefined();
    expect(storage.resolveIconCoverOverride('🎯', '🎯')).toBe('🎯');
  });
});

describe('doc order', () => {
  it('persists an explicit order to the row and index, and a repeat is a no-op', async () => {
    const { space, id } = await page('Order');

    try {
      let entry = await storage.requireEntry(id);
      const revBefore = (await readPageContentRow(id))!.rev;
      await storage.setDocOrder(entry, 30);
      entry = await storage.requireEntry(id);
      expect(entry.explicitOrder).toBe(30);
      expect(entry.order).toBe(30);
      const row = (await readPageContentRow(id))!;
      expect(row.body).toContain('order: 30');
      expect(row.rev).toBe(revBefore + 1);
      expect((await listPageVersions(id))[0]!.rev).toBe(row.rev);

      await storage.setDocOrder(entry, 30);
      expect((await readPageContentRow(id))!.rev).toBe(row.rev); // no gratuitous write
    } finally {
      await deleteTestSpace(space);
    }
  });
});

describe('a client across a restart does not duplicate its text', () => {
  it('the room reopens from the committed snapshot and merges the client once', async () => {
    const { space, id } = await page('Doubling');

    try {
      await storage.writeDocBody(id, '# Doubling\n\nOriginal body text.\n');
      const before = new Y.Doc();
      await collab.bindState(id, before); // first open: seeds from the row and stores the snapshot
      const text = before.getText('content').toString();
      expect(text).toContain('Original body text.');

      const client = new Y.Doc();
      Y.applyUpdate(client, Y.encodeStateAsUpdate(before));
      expect(client.getText('content').toString()).toBe(text);

      const after = new Y.Doc();
      await collab.bindState(id, after); // the restart
      Y.applyUpdate(after, Y.encodeStateAsUpdate(client));
      Y.applyUpdate(client, Y.encodeStateAsUpdate(after));
      expect(after.getText('content').toString()).toBe(text);
      expect(client.getText('content').toString()).toBe(text);
      expect(after.getText('content').toString()).not.toContain('Original body text.\n\n# Doubling');
    } finally {
      await deleteTestSpace(space);
    }
  });

  it('the first bind stores a committed snapshot', async () => {
    const { space, id } = await page('SnapshotFirst');

    try {
      expect(await loadSnapshot(id)).toBeUndefined();
      const room = new Y.Doc();
      await collab.bindState(id, room);
      expect(await loadSnapshot(id)).toBeDefined();
    } finally {
      await deleteTestSpace(space);
    }
  });
});

describe('tree and templates', () => {
  it('_templates/ is hidden from the tree but reachable via listTemplates', async () => {
    const space = await storage.createSpace(`Retained Templates ${Date.now()}`, null);

    try {
      await storage.createPage({ space: space.slug, parentPath: '_templates', title: 'Weekly Update', kind: 'doc' });
      const tree = await storage.getTree(space.slug);
      expect(tree[0].children.some((c) => c.path.startsWith('_templates'))).toBe(false);
      const templates = await storage.listTemplates(space.slug);
      expect(templates.some((t) => t.title === 'Weekly Update')).toBe(true);
    } finally {
      await deleteTestSpace(space.slug);
    }
  });
});

describe('page metadata', () => {
  it('foreign frontmatter keys survive a body write and a rename; the version holds the row body', async () => {
    const { space, id } = await page('Metadata');

    try {
      await storage.rewriteDocFrontmatter(id, (raw) =>
        `${['---', 'title: Hand written', 'tags:', '  - alpha', '---', ''].join('\n')}${storage.splitLeadingFrontmatter(raw).body}`,
      );
      expect((await storage.requireEntry(id)).title).toBe('Metadata');

      await collab.editDocBody(id, '# Metadata\n\nEdited body.\n');
      const body = await storage.readCommittedBody(id);
      expect(body).toContain('tags:\n  - alpha');
      expect(body).toContain('title: Hand written');
      expect(body).toContain('# Metadata');
      expect(body).toContain('Edited body.');

      await collab.renamePageSlug(id, 'metadata-renamed');
      const renamed = await storage.readCommittedBody(id);
      expect(renamed).toContain('tags:\n  - alpha');
      const row = (await readPageContentRow(id))!;
      expect((await listPageVersions(id))[0]!.rev).toBe(row.rev);
    } finally {
      await deleteTestSpace(space);
    }
  });
});
