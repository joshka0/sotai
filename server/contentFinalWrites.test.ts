import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { createRequire } from 'node:module';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import * as rawStorage from './storage.js';
import * as collab from './collab.js';
import { makeElement } from './collabBoardsFixture.js';
import { readPageContentRow } from './content/pageContent.js';
import { listPageVersions } from './content/history.js';
import { cancelVersionTimer } from './content/versions.js';
import { updateColumn } from './tables/columns.js';
import { applyPatch } from './tables/core.js';

const control = vi.hoisted(() => ({ beforeWrite: undefined as undefined | (() => Promise<void>) }));

vi.mock('./content/pageContent.js', async (original) => {
  const actual = await original<typeof import('./content/pageContent.js')>();

  return { ...actual, writePageContent: async (...args: Parameters<typeof actual.writePageContent>) => {
    const pause = control.beforeWrite;
    control.beforeWrite = undefined;

    if (pause) await pause();

    return actual.writePageContent(...args);
  } };
});

const { docs } = createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };

let cleanup: () => Promise<void>;

const spaces: string[] = [];

const rooms: Y.Doc[] = [];

beforeAll(async () => { cleanup = await setUpTestSchema(); });

afterEach(async () => {
  control.beforeWrite = undefined;

  for (const [id, room] of docs) if (rooms.includes(room)) {
    await collab.flushDoc(id); docs.delete(id); cancelVersionTimer(id);
  }

  for (const room of rooms.splice(0)) room.destroy();

  for (const space of spaces.splice(0)) await deleteTestSpace(space);
});

afterAll(async () => { await cleanup(); });

async function page(kind: 'doc' | 'table' | 'form' | 'board' = 'doc') {
  const space = await storage.createSpace(`Final ${Date.now()}-${Math.random()}`, null);
  spaces.push(space.slug);

  return storage.createPage({ space: space.slug, parentPath: '', title: 'Original', kind });
}

async function open(id: string) {
  const room = new Y.Doc(); rooms.push(room); docs.set(id, room);
  await collab.bindState(id, room);

  return room;
}

function pauseWrite() {
  let release!: () => void, entered!: () => void;
  const reached = new Promise<void>(r => { entered = r; });
  const resume = new Promise<void>(r => { release = r; });
  control.beforeWrite = async () => { entered(); await resume; };

  return { reached, release };
}

it('FR1: a closed title rename keeps the snapshot and body equal on reopen', async () => {
  const p = await page();
  await storage.writeDocBody(p.id, '# Original\n\nBody\n');
  await rawStorage.renameDocDirect(p.id, 'Renamed');
  const room = await open(p.id);
  expect(room.getText('content').toString()).toBe('# Renamed\n\nBody\n');
  room.getText('content').insert(room.getText('content').length, 'later\n');
  await collab.persistDoc(p.id, room);
  expect(await storage.readFreshDocBody(p.id)).toBe('# Renamed\n\nBody\nlater\n');
});

it.each(['doc', 'table'] as const)('FR2: live %s title rename commits an explicit version before returning', async kind => {
  const p = await page(kind); await open(p.id);
  const before = (await readPageContentRow(p.id))!;
  expect(await collab.applyH1Rename(p.id, 'Renamed')).toBe(true);
  const after = (await readPageContentRow(p.id))!;
  expect(after.body).toContain('# Renamed');
  expect(after.rev).toBe(before.rev + 1);
  expect((await listPageVersions(p.id))[0].rev).toBe(after.rev);
});

it('FR3: a room opened after PUT chooses its branch receives the committed replacement', async () => {
  const p = await page(); await storage.writeDocBody(p.id, '# Original\n\nA\n');
  const pause = pauseWrite();
  const writing = collab.editDocBody(p.id, '# Original\n\nB\n');
  await pause.reached;
  const room = await open(p.id);
  room.getText('content').insert(room.getText('content').length, 'before replace');
  pause.release(); await writing;
  expect(room.getText('content').toString()).toBe('# Original\n\nB\n');
  expect(await storage.readFreshDocBody(p.id)).toBe(room.getText('content').toString());
});

it('FR5: a body-only PUT preserves metadata committed while it waited for the lock', async () => {
  const p = await page(); await storage.writeDocBody(p.id, '# Original\n', 'star');
  const pause = pauseWrite();
  const writing = collab.editDocBody(p.id, '# Original\n\nB\n');
  await pause.reached;
  await storage.setDocIconCover(await storage.requireEntry(p.id), 'sun', undefined);
  pause.release(); await writing;
  expect(await storage.readCommittedBody(p.id)).toContain('icon: sun');
});

it.each(['table', 'form'] as const)('FR5: a closed %s title rename preserves a concurrent content write', async kind => {
  const p = await page(kind);
  const pause = pauseWrite();
  const renamed = kind === 'table' ? rawStorage.renameTableFile(p.id, 'Renamed') : rawStorage.renameFormDirect(p.id, 'Renamed');
  await pause.reached;

  if (kind === 'table') {
    const current = await storage.readFreshTableDoc(p.id);
    await storage.writeTableDoc(p.id, { ...current, tail: '\nConcurrent prose\n' });
  } else {
    const current = await storage.readFreshFormDoc(p.id);
    await storage.writeFormDoc(p.id, { ...current, body: 'Concurrent prose' });
  }

  pause.release(); await renamed;
  expect(await storage.readCommittedBody(p.id)).toContain('Concurrent prose');
});

it('FR5: type conversion uses the cell value committed under the write lock', async () => {
  const p = await page('table');
  const initial = await storage.readFreshTableDoc(p.id);
  await storage.writeTableDoc(p.id, { ...initial, columns: [{ id: 'count', name: 'Count', type: 'text' }], rows: [{ id: 'r1', values: { count: '1' } }] });
  const pause = pauseWrite();
  const converting = updateColumn(p.id, 'count', { type: 'number' });
  await pause.reached;
  await applyPatch(p.id, { type: 'updateRows', rowIds: ['r1'], values: { count: '2' } });
  pause.release(); await converting;
  expect((await storage.readFreshTableDoc(p.id)).rows[0].values.count).toBe(2);
});

it('FR9: a PUT rejected by the deleted row returns not found', async () => {
  const p = await page();
  const pause = pauseWrite();
  const result = collab.editDocBody(p.id, '# Original\n\nUnsaved\n');
  const checked = expect(result).rejects.toMatchObject({ status: 404 });
  await pause.reached;
  await storage.deletePage(p.id);
  pause.release(); await checked;
  const row = (await readPageContentRow(p.id))!;
  expect(row.deleted).toBe(true);
  expect(row.body).not.toContain('Unsaved');
});


it('FR3: an unchanged table replacement removes edits in a room opened during the write', async () => {
  const p = await page('table');
  const target = await storage.readFreshTableDoc(p.id);
  const pause = pauseWrite();
  const writing = rawStorage.writeTableDoc(p.id, target);
  await pause.reached;
  const room = await open(p.id);
  collab.tableRoots(room).tail.insert(0, 'pending prose');
  pause.release(); await writing;
  expect(collab.tableDocFromYDoc(room)).toEqual(target);
});

it('FR3: an unchanged board replacement removes edits in a room opened during the write', async () => {
  const p = await page('board');
  const target = await storage.readBoardSvg(p.id);
  const pause = pauseWrite();
  const writing = rawStorage.writeBoardSvg(p.id, target);
  await pause.reached;
  const room = await open(p.id);
  collab.boardRoots(room).elements.set('pending', makeElement('pending'));
  pause.release(); await writing;
  expect(collab.boardSceneFromYDoc(room).elements.filter(element => !element.isDeleted)).toEqual([]);
});
