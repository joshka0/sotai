/**
 * The room save owner at its edges (F5, N4, N1): a write during a structured
 * bind is not acknowledged before it commits, a deleted page is not a success,
 * ids are unique per collection, and a form submission's transaction never
 * waits on a save that is blocked by its own row lock.
 *
 * `writePageContent` and `initRoomSnapshot` are wrapped only to pause a save or
 * its first snapshot at a named point; the row work is the real implementation.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import * as Y from 'yjs';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import { query } from './db/pool.js';
import { setPersistRetryBaseMsForTests } from './content/retryPolicy.js';
import * as authorization from './authorization/store.js';
import * as tables from './tables/service.js';
import { systemColumns } from '../shared/forms/index.js';

const control = vi.hoisted(() => ({
  failures: 0,
  /** Set to pause a save after `apply` computed its body, before the UPDATE. */
  pause: undefined as undefined | { reached: () => Promise<void> },
  /** Pause only the next save. */
  pauseNext: false,
  /** Pause the NEXT initializer after it seeds the table, before bindState attaches its listener. */
  pauseSnapshot: false,
  snapshotEntered: undefined as undefined | (() => void),
  snapshotRelease: undefined as undefined | Promise<void>,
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

vi.mock('./content/roomSnapshot.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./content/roomSnapshot.js')>();

  return {
    ...actual,
    initRoomSnapshot: async (...args: Parameters<typeof actual.initRoomSnapshot>) => {
      await actual.initRoomSnapshot(...args);

      if (control.pauseSnapshot) {
        control.pauseSnapshot = false;
        control.snapshotEntered?.();
        await control.snapshotRelease;
      }
    },
  };
});

const collab = await import('./collab.js');

const require = createRequire(import.meta.url);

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

describe('F5: an opening structured room is not acknowledged before its commit', () => {
  it('a request that lands while the table is binding is not acknowledged before it commits', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const space = await storage.createSpace(`Writer F5 Bind ${Date.now()}`, null);

    try {
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'F5 Bind', kind: 'table' });
      await storage.writeTableDoc(page.id, {
        meta: { id: page.id, version: 1, rowIds: 'column' },
        head: '# F5 Bind\n\n', tail: '',
        columns: [{ id: 'a', name: 'A', type: 'text' }],
        views: [{ id: 'all', name: 'All', columns: { hidden: [], order: [], width: {} }, sort: [], filter: { op: 'and', rules: [] }, frozen: 0, rowHeight: 'short' }],
        rows: [{ id: 'r1', values: { a: 'a1' } }],
      });
      const room = new Y.Doc();
      const { docs } = require('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
      docs.set(page.id, room);
      let entered!: () => void;
      const reached = new Promise<void>((resolve) => (entered = resolve));
      let release!: () => void;
      const released = new Promise<void>((resolve) => (release = resolve));
      control.snapshotEntered = entered;
      control.snapshotRelease = released;
      control.pauseSnapshot = true;

      try {
        // The marker is seeded and the room is live, but bindTableState is
        // still returning from initialization and bindState has not finished.
        const binding = collab.bindState(page.id, room);
        await reached;
        await collab.editTableDoc(page.id, { type: 'insertRows', rows: [{ id: 'r2', values: { a: 'a2' } }] });
        release();
        await binding;

        // The acknowledged row is in the committed body, not only in the room.
        expect((await storage.readFreshTableDoc(page.id)).rows.map((r) => r.id)).toEqual(['r1', 'r2']);
      } finally {
        control.pauseSnapshot = false;
        docs.delete(page.id);
      }
    } finally {
      vi.restoreAllMocks();
      await deleteTestSpace(space.slug);
    }
  });
  it('a live table patch onto a deleted page rejects instead of resolving', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    setPersistRetryBaseMsForTests(20);
    const space = await storage.createSpace(`Writer F5 Deleted ${Date.now()}`, null);

    try {
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'F5 Deleted', kind: 'table' });
      await storage.writeTableDoc(page.id, {
        meta: { id: page.id, version: 1, rowIds: 'column' },
        head: '# F5 Deleted\n\n', tail: '',
        columns: [{ id: 'a', name: 'A', type: 'text' }],
        views: [{ id: 'all', name: 'All', columns: { hidden: [], order: [], width: {} }, sort: [], filter: { op: 'and', rules: [] }, frozen: 0, rowHeight: 'short' }],
        rows: [{ id: 'r1', values: { a: 'a1' } }],
      });
      const room = new Y.Doc();
      await collab.bindState(page.id, room);
      const { docs } = require('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
      docs.set(page.id, room);

      try {
        const { markPageDeleted } = await import('./content/pageContent.js');
        const { withTransaction } = await import('./db/pool.js');
        await withTransaction((db) => markPageDeleted(db, page.id, `trash/${page.id}`));
        await expect(
          collab.editTableDoc(page.id, { type: 'insertRows', rows: [{ id: 'r2', values: { a: 'a2' } }] }),
        ).rejects.toThrow(/commit|failed/i);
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

describe('N4: ids are unique per collection, not across collections', () => {
  it('a column and a view that share an id do not block table saves', async () => {
    const space = await storage.createSpace(`Writer N4 ${Date.now()}`, null);

    try {
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'N4', kind: 'table' });
      // Valid schema: the column id "all" and the default view id "all" are
      // separate namespaces.
      await storage.writeTableDoc(page.id, {
        meta: { id: page.id, version: 1, rowIds: 'column' },
        head: '# N4\n\n', tail: '',
        columns: [{ id: 'all', name: 'All', type: 'text' }],
        views: [{ id: 'all', name: 'All', columns: { hidden: [], order: [], width: {} }, sort: [], filter: { op: 'and', rules: [] }, frozen: 0, rowHeight: 'short' }],
        rows: [{ id: 'r1', values: { all: 'a1' } }],
      });
      const room = new Y.Doc();
      await collab.bindState(page.id, room);
      const { docs } = require('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
      docs.set(page.id, room);

      try {
        await collab.editTableDoc(page.id, { type: 'insertRows', rows: [{ id: 'r2', values: { all: 'a2' } }] });
        expect((await storage.readFreshTableDoc(page.id)).rows.map((row) => row.id)).toEqual(['r1', 'r2']);
      } finally {
        docs.delete(page.id);
      }
    } finally {
      await deleteTestSpace(space.slug);
    }
  });
});

describe('N1: a structural transaction never waits on a flush', () => {
  it('a form submission holds the table row lock without waiting on an independent save', async () => {
    const space = await storage.createSpace(`Writer N1 Form ${Date.now()}`, null);

    try {
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'N1 Form', kind: 'table' });
      await storage.writeTableDoc(page.id, {
        meta: { id: page.id, version: 1, rowIds: 'column' },
        head: '# N1 Form\n\n', tail: '',
        columns: [{ id: 'name', name: 'Name', type: 'text' }],
        views: [{ id: 'all', name: 'All', columns: { hidden: [], order: [], width: {} }, sort: [], filter: { op: 'and', rules: [] }, frozen: 0, rowHeight: 'short' }],
        rows: [],
      });
      const form = await storage.createFormFromTable(page.id);
      const formEntry = await storage.requireEntry(form.id);
      const room = new Y.Doc();
      await collab.bindState(page.id, room);
      const { docs } = require('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
      docs.set(page.id, room);

      try {
        let signalA!: () => void;
        const aFirstWriteDone = new Promise<void>((resolve) => (signalA = resolve));
        let continueA!: () => void;
        const proceed = new Promise<void>((resolve) => (continueA = resolve));
        let aPid = 0;

        // The form route's own wrapper: one authorization transaction around
        // ensureSystemColumns + insertRows.
        const submission = authorization.transaction(async () => {
          await tables.addColumn(page.id, systemColumns()[0]!);
          // The first live table write committed its row inside A and holds
          // that row's lock until A commits.
          const pid = await query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
          aPid = pid[0]!.pid;
          signalA();
          await proceed;
          const { submitForm } = await import('./forms/service.js');

          return submitForm(formEntry, 'Respondent', { name: 'Ada' });
        });

        await aFirstWriteDone;
        // An independent table request B starts its own save in its own
        // transaction; it blocks on A's row lock.
        const independent = tables.addColumn(page.id, { name: 'Independent', type: 'text' });
        await waitFor(async () => {
          const blocked = await query<{ count: number }>(
            'SELECT COUNT(*)::int AS count FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))',
            [aPid],
          );

          expect(blocked[0]!.count).toBeGreaterThan(0);
        });
        continueA();
        await Promise.race([
          submission,
          new Promise((_, reject) => setTimeout(() => reject(new Error('the form submission waited for a blocked save (N1 deadlock)')), 6_000)),
        ]);
        await independent;

        const committed = await storage.readFreshTableDoc(page.id);
        expect(committed.columns.map((c) => c.id)).toContain(systemColumns()[0]!.id);
        expect(committed.rows).toHaveLength(1);
      } finally {
        docs.delete(page.id);
      }
    } finally {
      await deleteTestSpace(space.slug);
    }
  }, 20_000);
});
