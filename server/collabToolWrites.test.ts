/**
 * An assistant tool edit of a live table or board reaches the room only after
 * its own COMMIT (Bedrock layer 3, fix round 2; tla/assistant-runtime
 * RoomToolWrites.cfg, NoWriteStartsAfterAbort). The case: a shared room save
 * is in flight, the tool edits inside its run's write scope, the run aborts,
 * and the room saves again afterwards. Nothing of the aborted edit may be
 * committed or stay in the room. PostgreSQL, storage and the rooms are real.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import * as Y from 'yjs';
import type { PoolClient } from 'pg';
import { setUpTestSchema } from './db/testSchema.js';
import * as storage from './fixture.js';
import { getPool } from './db/pool.js';
import { RunWrites } from './db/runWrites.js';
import { readFileScene } from './collabBoardsHelpers.js';
import { fixtureScene, makeElement, makeScene } from './collabBoardsFixture.js';
import { renderSceneSvg } from './confluenceWhiteboard.js';

const collab = await import('./collab.js');

const require = createRequire(import.meta.url);

const { docs } = require('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };

let teardownSchema: () => Promise<void>;

beforeAll(async () => {
  teardownSchema = await setUpTestSchema();
});

afterAll(async () => {
  await teardownSchema();
});

/** Holds every content transaction of `pageId` at its row lock until `release`. */
async function holdRow(pageId: string): Promise<{ release: () => Promise<void> }> {
  const lock: PoolClient = await getPool().connect();
  await lock.query('BEGIN');
  await lock.query('SELECT 1 FROM page_content WHERE page_id = $1 FOR UPDATE', [pageId]);

  return {
    release: async () => {
      await lock.query('COMMIT');
      lock.release();
    },
  };
}

/** The shared save is in flight, the tool edits in its run scope, the run aborts, the lock goes, the room saves again. */
async function abortedToolEdit(pageId: string, shared: () => Promise<unknown>, tool: () => Promise<unknown>): Promise<void> {
  const row = await holdRow(pageId);
  const run = new AbortController();
  const writes = new RunWrites();
  let released = false;

  try {
    const sharedSave = shared().catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 300));
    const toolEdit = writes.run(run.signal, tool).catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 300));
    run.abort();
    await row.release();
    released = true;
    await Promise.all([sharedSave, toolEdit, writes.settled()]);
    // The room's own later saves (debounce, retry) run after the abort.
    await collab.flushDoc(pageId);
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    await collab.flushDoc(pageId);
  } finally {
    if (!released) await row.release();
  }
}

describe('an aborted assistant tool edit never reaches a live room or its row', () => {
  it('table: the aborted tool row is neither committed nor in the room', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const space = await storage.createSpace(`Tool Table ${Date.now()}`, null);
    const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Tool Table', kind: 'table' });
    await storage.writeTableDoc(page.id, {
      meta: { id: page.id, version: 1, rowIds: 'column' },
      head: '# Tool Table\n\n', tail: '',
      columns: [{ id: 'a', name: 'A', type: 'text' }],
      views: [{ id: 'all', name: 'All', columns: { hidden: [], order: [], width: {} }, sort: [], filter: { op: 'and', rules: [] }, frozen: 0, rowHeight: 'short' }],
      rows: [{ id: 'r1', values: { a: 'a1' } }],
    });
    const room = new Y.Doc();
    await collab.bindState(page.id, room);
    docs.set(page.id, room);

    try {
      await abortedToolEdit(
        page.id,
        () => collab.editTableDoc(page.id, { type: 'insertRows', rows: [{ id: 'rShared', values: { a: 'shared' } }] }),
        () => collab.editTableDoc(page.id, { type: 'insertRows', rows: [{ id: 'rTool', values: { a: 'tool' } }] }),
      );
      expect((await storage.readFreshTableDoc(page.id)).rows.map((r) => r.id)).not.toContain('rTool');
      expect(collab.tableDocFromYDoc(room).rows.map((r) => r.id)).not.toContain('rTool');
    } finally {
      docs.delete(page.id);
      vi.restoreAllMocks();
    }
  }, 60_000);

  it('board: the aborted tool element is neither committed nor in the room', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const space = await storage.createSpace(`Tool Board ${Date.now()}`, null);
    const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Board', kind: 'board' });
    const base = fixtureScene();
    await storage.writeBoardSvg(page.id, renderSceneSvg(base), true);
    const room = new Y.Doc();
    await collab.bindState(page.id, room);
    docs.set(page.id, room);

    try {
      await abortedToolEdit(
        page.id,
        () => collab.editBoardScene(page.id, makeScene([...base.elements, makeElement('el-shared', { index: 'a8' })])),
        () => collab.editBoardScene(page.id, makeScene([...base.elements, makeElement('el-tool', { index: 'a9' })])),
      );
      const committed = (await readFileScene(page.id)).elements.filter((e) => !e.isDeleted).map((e) => e.id);
      expect(committed).not.toContain('el-tool');
      const live = collab.boardSceneFromYDoc(room).elements.filter((e) => !e.isDeleted).map((e) => e.id);
      expect(live).not.toContain('el-tool');
    } finally {
      docs.delete(page.id);
      vi.restoreAllMocks();
    }
  }, 60_000);
});
