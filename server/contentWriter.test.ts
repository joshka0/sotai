/**
 * The room save owner (protocol rules 1, 2, 6, 14; review findings 1, 2, 6):
 *  - an edit that lands while a save waits is not cleared by that save;
 *  - closing the last client keeps saving until the row commits;
 *  - a structured persistence error is a failure, not a success.
 *
 * `writePageContent` is wrapped here only to control when a save is slow or
 * fails; the row work is the real implementation.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import { query } from './db/pool.js';
import { setPersistRetryBaseMsForTests } from './content/retryPolicy.js';
import * as authorization from './authorization/store.js';

const control = vi.hoisted(() => ({
  failures: 0,
  /** Set to pause a save after `apply` computed its body, before the UPDATE. */
  pause: undefined as undefined | { reached: () => Promise<void> },
  /** Pause only the next save (the two-patch race test). */
  pauseNext: false,
}));

vi.mock('./content/pageContent.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./content/pageContent.js')>();

  return {
    ...actual,
    writePageContent: async (
      scope: Parameters<typeof actual.writePageContent>[0],
      pageId: string,
      apply: Parameters<typeof actual.writePageContent>[2],
      opts?: Parameters<typeof actual.writePageContent>[3],
    ) => {
      if (control.failures > 0) {
        control.failures -= 1;
        throw new Error('simulated Postgres failure');
      }

      const pause = control.pauseNext ? control.pause : undefined;
      control.pauseNext = false;

      if (!pause) return actual.writePageContent(scope, pageId, apply, opts);

      return actual.writePageContent(
        scope,
        pageId,
        async (row, db) => {
          const result = await apply(row, db);
          await pause.reached();

          return result;
        },
        opts,
      );
    },
  };
});

const collab = await import('./collab.js');

let teardownSchema: () => Promise<void>;

beforeAll(async () => {
  teardownSchema = await setUpTestSchema();
});

afterAll(async () => {
  await teardownSchema();
});

async function waitFor(assertion: () => Promise<void>, ms = 2_500): Promise<void> {
  const end = Date.now() + ms;

  for (;;) {
    try {
      await assertion();

      return;
    } catch (err) {
      if (Date.now() > end) throw err;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
}

describe('an edit during a flush is not lost (finding 1)', () => {
  it('a save must not clear an edit that arrived while it waited', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const space = await storage.createSpace(`Writer Dirty ${Date.now()}`, null);

    try {
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Writer', kind: 'doc' });
      await storage.writeDocBody(page.id, '# Writer\n\nbase\n');
      const room = new Y.Doc();
      await collab.bindState(page.id, room);
      const text = room.getText('content');

      let release!: () => void;
      const released = new Promise<void>((resolve) => (release = resolve));
      let entered!: () => void;
      const reached = new Promise<void>((resolve) => (entered = resolve));
      control.pause = {
        reached: () => {
          entered();

          return released;
        },
      };
      control.pauseNext = true;

      text.insert(text.length, 'A');
      await reached; // the save has computed its body from a room that holds "A"
      text.insert(text.length, 'B'); // arrives while the save waits to commit
      release();
      control.pause = undefined;

      await waitFor(async () => {
        expect(await storage.readFreshDocBody(page.id)).toContain('B');
      });
    } finally {
      control.pause = undefined;
      vi.restoreAllMocks();
      await deleteTestSpace(space.slug);
    }
  });
});

describe('closing the last client keeps saving (finding 2)', () => {
  it('a failed close flush is retried until the row commits', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    setPersistRetryBaseMsForTests(20);
    const space = await storage.createSpace(`Writer Close ${Date.now()}`, null);

    try {
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Close', kind: 'doc' });
      await storage.writeDocBody(page.id, '# Close\n\nbase\n');
      const room = new Y.Doc();
      await collab.bindState(page.id, room);
      room.getText('content').insert(room.getText('content').length, 'typed before close\n');

      control.failures = 2;
      await collab.writeState(page.id, room);
      expect(await storage.readFreshDocBody(page.id)).toContain('typed before close');
    } finally {
      setPersistRetryBaseMsForTests(2_000);
      vi.restoreAllMocks();
      await deleteTestSpace(space.slug);
    }
  });
});

describe('two closed table patches cannot erase each other (finding 8)', () => {
  it('the second patch keeps the first cell, because each applies to the locked table', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const space = await storage.createSpace(`Writer Table Race ${Date.now()}`, null);

    try {
      const page = await storage.createPage({
        space: space.slug,
        parentPath: '',
        title: 'Race',
        kind: 'table',
        columns: [
          { id: 'a', name: 'A', type: 'text' },
          { id: 'b', name: 'B', type: 'text' },
        ],
      });

      const base = await storage.readFreshTableDoc(page.id);
      const seed = { ...base, rows: [{ id: 'r1', values: { a: 'a0', b: 'b0' } }] };
      await storage.writeTableDoc(page.id, seed);

      let release!: () => void;
      const released = new Promise<void>((resolve) => (release = resolve));
      let entered!: () => void;
      const reached = new Promise<void>((resolve) => (entered = resolve));
      control.pause = {
        reached: () => {
          entered();

          return released;
        },
      };
      const { applyPatch } = await import('./tables/core.js');
      control.pauseNext = true;
      const first = applyPatch(page.id, { type: 'updateRows', rowIds: ['r1'], values: { a: 'a1' } });
      await reached;
      // Stale-read shape: this patch computes while the first save is paused.
      const second = applyPatch(page.id, { type: 'updateRows', rowIds: ['r1'], values: { b: 'b1' } });
      await new Promise((resolve) => setTimeout(resolve, 50));
      release();
      control.pause = undefined;
      await Promise.all([first, second]);

      const row = (await storage.readFreshTableDoc(page.id)).rows[0]!;
      expect(row.values.a).toBe('a1');
      expect(row.values.b).toBe('b1');
    } finally {
      control.pause = undefined;
      vi.restoreAllMocks();
      await deleteTestSpace(space.slug);
    }
  });
});

describe('N2: a read-only close commits nothing', () => {
  it('closing an unedited doc leaves rev and versions unchanged', async () => {
    const space = await storage.createSpace(`Writer N2 ${Date.now()}`, null);

    try {
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'N2', kind: 'doc' });
      await storage.writeDocBody(page.id, '# N2\n\nbody\n');
      const before = await query<{ rev: string }>('SELECT rev FROM page_content WHERE page_id = $1', [page.id]);
      const versions = await query<{ count: string }>('SELECT COUNT(*)::text AS count FROM page_versions WHERE page_id = $1', [page.id]);
      const room = new Y.Doc();
      await collab.bindState(page.id, room);
      await collab.writeState(page.id, room);
      const after = await query<{ rev: string }>('SELECT rev FROM page_content WHERE page_id = $1', [page.id]);
      const afterVersions = await query<{ count: string }>('SELECT COUNT(*)::text AS count FROM page_versions WHERE page_id = $1', [page.id]);
      expect(after[0]!.rev).toBe(before[0]!.rev);
      expect(afterVersions[0]!.count).toBe(versions[0]!.count);
    } finally {
      await deleteTestSpace(space.slug);
    }
  });
});

describe('F5: an explicit structured save does not acknowledge a failed commit', () => {
  it('a live table patch rejects when its commit fails, and neither the room nor the row changes', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    setPersistRetryBaseMsForTests(20);
    const space = await storage.createSpace(`Writer F5 ${Date.now()}`, null);

    try {
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'F5', kind: 'table' });
      await storage.writeTableDoc(page.id, {
        meta: { id: page.id, version: 1, rowIds: 'column' },
        head: '# F5\n\n',
        tail: '',
        columns: [{ id: 'a', name: 'A', type: 'text' }],
        views: [
          { id: 'all', name: 'All', columns: { hidden: [], order: [], width: {} }, sort: [], filter: { op: 'and', rules: [] }, frozen: 0, rowHeight: 'short' },
        ],
        rows: [{ id: 'r1', values: { a: 'a1' } }],
      });
      const room = new Y.Doc();
      await collab.bindState(page.id, room);
      const { docs } = (await import('node:module')).createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
      docs.set(page.id, room);

      try {
        control.failures = 1;
        await expect(collab.editTableDoc(page.id, { type: 'insertRows', rows: [{ id: 'r2', values: { a: 'a2' } }] })).rejects.toThrow();
        // The patch commits before it reaches the room, so a failed commit
        // leaves both unchanged and there is nothing for the room to retry.
        expect(collab.getLiveTable(page.id)?.rows.map((r) => r.id)).toEqual(['r1']);
        expect((await storage.readFreshTableDoc(page.id)).rows.map((r) => r.id)).toEqual(['r1']);
      } finally {
        docs.delete(page.id);
      }
    } finally {
      setPersistRetryBaseMsForTests(2_000);
      vi.restoreAllMocks();
      await deleteTestSpace(space.slug);
    }
  });
});

describe('N1: a structural transaction never waits on a flush', () => {
  it('a rename holding a row lock while a save waits still completes', async () => {
    const space = await storage.createSpace(`Writer N1 ${Date.now()}`, null);

    try {
      const a = await storage.createPage({ space: space.slug, parentPath: '', title: 'A', kind: 'doc' });
      await storage.writeDocBody(a.id, '# A\n\nbase\n');
      const b = await storage.createPage({ space: space.slug, parentPath: '', title: 'B', kind: 'doc' });
      await storage.writeDocBody(b.id, '# B\n\n[to a](./a.md)\n');
      const room = new Y.Doc();
      await collab.bindState(b.id, room);
      const { docs } = (await import('node:module')).createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
      docs.set(b.id, room);
      room.getText('content').insert(room.getText('content').length, 'typed\n');

      let release!: () => void;
      const released = new Promise<void>((resolve) => (release = resolve));
      let entered!: () => void;
      const reached = new Promise<void>((resolve) => (entered = resolve));
      control.pause = {
        reached: () => {
          entered();

          return released;
        },
      };
      control.pauseNext = true;

      const rename = authorization.transaction(() => collab.renamePageSlug(a.id, 'a-renamed'));
      await reached; // the rename holds B's row lock inside its transaction
      await new Promise((resolve) => setTimeout(resolve, 1_000)); // B's debounce save now waits for that lock
      release();
      control.pause = undefined;
      await Promise.race([rename, new Promise((_, reject) => setTimeout(() => reject(new Error('the rename waited for a flush (N1 deadlock)')), 4_000))]);
      docs.delete(b.id);
    } finally {
      control.pause = undefined;
      await deleteTestSpace(space.slug);
    }
  });
});

describe('a structured persistence error is a failure (finding 6)', () => {
  it('a table flush reports false when its transaction fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const space = await storage.createSpace(`Writer Table ${Date.now()}`, null);

    try {
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Writer Table', kind: 'table' });
      const room = new Y.Doc();
      await collab.bindState(page.id, room);
      const before = await query<{ rev: string }>('SELECT rev FROM page_content WHERE page_id = $1', [page.id]);
      control.failures = 1;
      expect(await collab.persistDoc(page.id, room)).toBe(false);
      const after = await query<{ rev: string }>('SELECT rev FROM page_content WHERE page_id = $1', [page.id]);
      expect(after[0]!.rev).toBe(before[0]!.rev);
    } finally {
      vi.restoreAllMocks();
      await deleteTestSpace(space.slug);
    }
  });
});
