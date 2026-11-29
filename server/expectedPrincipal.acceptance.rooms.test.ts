import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import * as Y from 'yjs';
import type { Identity } from './auth/identity.js';
import { z } from 'zod';
import type { Db } from './db/pool.js';
import { writePageContent } from './content/pageContent.js';
import { transaction, transactionDb } from './authorization/store.js';
const hooks = vi.hoisted(() => ({ resolved: null as null | ((identity: Identity) => Promise<void>) }));
vi.mock('./auth/identity.js', async original => {
  const actual = await original<typeof import('./auth/identity.js')>();
  return { ...actual, resolveIdentity: async (...args: Parameters<typeof actual.resolveIdentity>) => {
    const identity = await actual.resolveIdentity(...args); if (identity && hooks.resolved) { const pause = hooks.resolved; hooks.resolved = null; await pause(identity); } return identity;
  } };
});
const { principalServer } = await import('./expectedPrincipal.acceptance.steps.js');
const { latch, external, sessionCredential, personalCredential } = await import('./expectedPrincipal.acceptance.credential.steps.js');
const db = await import('./db/pool.js'), collab = await import('./collab.js'), storage = await import('./storage.js'), fixture = await import('./fixture.js');
const { docs } = await import('./content/roomRegistry.js');
const tables = await import('./tables/service.js');
const { makeScene, makeElement } = await import('./collabBoardsFixture.js');
const { COLUMNS, fixtureDoc } = await import('./collabTables.fixture.js');
const { renderSceneSvg } = await import('./confluenceWhiteboard.js');
const { readFileScene } = await import('./collabBoardsHelpers.js');
const realTimeout = setTimeout, realClear = clearTimeout;
async function bounded<A>(name: string, promise: Promise<A>, ms = 3000): Promise<A> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([promise, new Promise<never>((_resolve, reject) => { timeout = realTimeout(() => reject(new Error(`Pending product/fixture call: ${name}`)), ms); })]); }
  finally { realClear(timeout); }
}
let f: Awaited<ReturnType<typeof principalServer>>, listener: ReturnType<typeof db.newListenClient>;
const rooms = new Map<string, Y.Doc>(), gates = new Map<string, { arrived: ReturnType<typeof latch>; release: ReturnType<typeof latch> }>();
const notices: string[] = [], noticeWaiters = new Map<string, () => void>();
async function wait(key: string) { const gate = gates.get(key); if (gate) { gate.arrived.release(); await gate.release.promise; } }
function pause() { const key = crypto.randomUUID(), gate = { arrived: latch(), release: latch() }; gates.set(key, gate); return { key, ...gate }; }
async function drainNotices() {
  const marker = `barrier-${crypto.randomUUID()}`, complete = latch(); noticeWaiters.set(marker, complete.release);
  await external("SELECT pg_notify('sotai_tree_changed',$1)", [marker]); await bounded('Postgres notice barrier', complete.promise);
}
beforeAll(async () => {
  f = await principalServer(scope => scope.addHook('preHandler', async request => { const key = request.headers['x-ep-pause']; if (typeof key === 'string') await wait(key); }));
  listener = db.newListenClient(); await listener.connect(); listener.on('notification', notification => {
    const key = notification.payload ?? ''; if (noticeWaiters.has(key)) { noticeWaiters.get(key)?.(); noticeWaiters.delete(key); return; }
    try { const parsed = z.object({ space: z.string() }).safeParse(JSON.parse(key)); if (parsed.success && parsed.data.space === f.space) notices.push(key); } catch { /* unrelated notice */ }
  }); await listener.query('LISTEN sotai_tree_changed');
}, 60_000);
afterEach(async () => {
  for (const gate of gates.values()) gate.release.release(); gates.clear(); hooks.resolved = null; vi.useRealTimers();
  for (const [id, room] of rooms) { await bounded('cleanup flushDoc', collab.flushDoc(id)).catch(() => {}); docs.delete(id); room.destroy(); } rooms.clear();
});
afterAll(async () => { await listener?.end(); await f?.close(); });
async function room(kind: 'table' | 'board') {
  const page = await fixture.createPage({ space: f.space, parentPath: '', title: `Principal ${kind}`, kind, ...(kind === 'table' ? { columns: COLUMNS } : {}) });
  if (kind === 'table') await fixture.writeTableDoc(page.id, fixtureDoc(page.id));
  if (kind === 'board') await storage.writeBoardSvg(page.id, renderSceneSvg(makeScene([makeElement('base-element')])), true);
  const doc = new Y.Doc(); await collab.bindState(page.id, doc); docs.set(page.id, doc); rooms.set(page.id, doc);
  expect(kind === 'board' ? collab.isLiveBoard(page.id) : collab.isLiveTable(page.id)).toBe(true);
  const textColumn = kind === 'table' ? collab.tableDocFromYDoc(doc).columns.find(column => column.type === 'text')?.id : undefined;
  if (kind === 'table' && !textColumn) throw new Error('table fixture has no text column');
  const values = (marker: string) => ({ [textColumn ?? 'unused']: marker });
  const scene = (marker: string) => makeScene([...collab.boardSceneFromYDoc(doc).elements, makeElement(marker, { x: 180 })]);
  const edit = async (marker: string): Promise<unknown> => kind === 'board' ? collab.editBoardScene(page.id, scene(marker)) : tables.insertRows(page.id, [values(marker)]);
  const writeIn = async (client: Db, marker: string): Promise<void> => {
    const proposed = new Y.Doc(); Y.applyUpdate(proposed, Y.encodeStateAsUpdate(doc));
    try {
      if (kind === 'board') collab.applyAgentBoardScene(collab.boardRoots(proposed), scene(marker));
      else collab.applyEitherPatch(Y, proposed, { type: 'insertRows', rows: [{ id: `r-${marker}`, values: values(marker) }] });
      const entry = await storage.getEntry(page.id); if (!entry) throw new Error('Missing staged-write fixture page');
      const result = await writePageContent(client, page.id, row => {
        let body: string;
        if (entry.kind === 'board') {
          const header = storage.splitBoardHeader(row.body);
          body = storage.withBoardHeader(renderSceneSvg(collab.boardSceneFromYDoc(proposed)), page.id, header.order, header.title, header.icon);
        } else if (entry.kind === 'table') body = storage.composeTableFile(collab.tableDocFromYDoc(proposed), entry, row.body);
        else throw new Error('Staged-write fixture must be a board or table');
        return { body, ydoc: Y.encodeStateAsUpdate(proposed), version: true };
      }, { collabFlush: true, index: 'wait' });
      expect(result.status).toBe('committed');
    } finally { proposed.destroy(); }
  };
  const live = () => JSON.stringify(kind === 'board' ? collab.boardSceneFromYDoc(doc) : collab.tableDocFromYDoc(doc));
  const committed = async () => JSON.stringify(kind === 'board' ? await readFileScene(page.id) : await storage.readFreshTableDoc(page.id));
  const row = async () => (await external('SELECT body,rev,ydoc FROM page_content WHERE page_id=$1', [page.id])).rows;
  return { page, doc, values, scene, edit, writeIn, live, committed, row };
}

test.each(['board', 'table'] as const)('EP-80 %s explicit-client rollback preserves pending room generation; outer commit controls snapshot and notices', async kind => {
  const r = await bounded('EP80 room fixture', room(kind), 30_000); vi.useFakeTimers();
  const accepted = 'accepted-pending', rejected = 'rejected-proposal', committed = 'committed-proposal';
  r.doc.transact(() => {
    if (kind === 'board') collab.applyAgentBoardScene(collab.boardRoots(r.doc), r.scene(accepted));
    else collab.applyEitherPatch(Y, r.doc, { type: 'insertRows', rows: [{ id: 'rPending', values: r.values(accepted) }] });
  }, 'accepted-socket-fixture');
  const bytes = Y.encodeStateAsUpdate(r.doc), beforeRow = await bounded('EP80 initial row', r.row()); await drainNotices(); notices.length = 0;
  let updates = 0; r.doc.on('update', () => { updates++; }); const rollback = new Error('outer rollback fixture');
  try {
    await expect(transaction(async () => {
      const client = transactionDb(); await bounded('EP80 staged room edit', r.writeIn(client, rejected));
      await client.query('UPDATE pages_index SET title=$1 WHERE id=$2', ['Rolled back title', r.page.id]);
      expect(Y.encodeStateAsUpdate(r.doc)).toEqual(bytes); expect(await r.row()).toEqual(beforeRow); await drainNotices(); expect(notices).toEqual([]); throw rollback;
    })).rejects.toBe(rollback);
    expect(Y.encodeStateAsUpdate(r.doc)).toEqual(bytes); expect(await r.row()).toEqual(beforeRow); expect(updates).toBe(0); await drainNotices(); expect(notices).toEqual([]);
    await bounded('EP80 retained-generation flush', collab.flushDoc(r.page.id)); expect(await r.committed()).toContain(accepted); expect(await r.committed()).not.toContain(rejected);
    const beforeCommit = Y.encodeStateAsUpdate(r.doc); await drainNotices(); notices.length = 0;
    await transaction(async () => {
      const client = transactionDb(); await bounded('EP80 committed room edit', r.writeIn(client, committed)); await client.query('UPDATE pages_index SET title=$1 WHERE id=$2', ['Committed title', r.page.id]);
      expect(Y.encodeStateAsUpdate(r.doc)).toEqual(beforeCommit); await drainNotices(); expect(notices).toEqual([]);
    });
    expect(r.live()).toContain(committed); expect(await r.committed()).toContain(committed); expect(updates).toBeGreaterThan(0); await drainNotices(); expect(notices.length).toBeGreaterThan(0);
  } finally { vi.useRealTimers(); }
}, 60_000);

test.each([['rest', 'board'], ['rest', 'table'], ['mcp', 'board'], ['mcp', 'table']] as const)('EP-81 %s %s refusal changes neither live room nor committed body', async (surface, kind) => {
  const r = await room(kind), gate = pause(), marker = 'refused-room-edit';
  const session = await sessionCredential(f.a), token = surface === 'mcp' ? await personalCredential(f.a, f.sb.cookie) : undefined;
  const headers = token?.headers ?? session.headers, revoke = token ? token.changes.revoke : session.revoke;
  const bytes = Y.encodeStateAsUpdate(r.doc), beforeRow = await r.row();
  const send = (credential: Record<string, string>, held: boolean) => surface === 'rest'
    ? f.app.inject({ method: kind === 'board' ? 'PUT' : 'POST', url: kind === 'board' ? `/api/pages/${r.page.id}` : `/api/tables/${r.page.id}/rows`, headers: { ...credential, ...(held ? { 'x-ep-pause': gate.key } : {}) }, payload: kind === 'board' ? { svg: renderSceneSvg(r.scene(marker)) } : { rows: [r.values(marker)] } }).then(response => response)
    : f.app.inject({ method: 'POST', url: '/mcp', headers: { ...credential, accept: 'application/json, text/event-stream' }, payload: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: kind === 'board' ? 'sotai_update_board' : 'sotai_table_insert', arguments: kind === 'board' ? { id: r.page.id, scene: r.scene(marker) } : { id: r.page.id, rows: [r.values(marker)] } } } }).then(response => response);
  if (surface === 'mcp') hooks.resolved = () => wait(gate.key);
  const pending = send(headers, true); await bounded('EP81 resolved request fixture', gate.arrived.promise); await revoke(); gate.release.release(); const response = await pending;
  if (surface === 'rest') expect(response.statusCode).toBe(401); else expect(response.statusCode >= 400 || response.body.includes('"isError":true')).toBe(true);
  expect(Y.encodeStateAsUpdate(r.doc)).toEqual(bytes); expect(await r.row()).toEqual(beforeRow); expect(r.live()).not.toContain(marker);
  const control = surface === 'rest' ? (await sessionCredential(f.a)).headers : (await personalCredential(f.a, f.sb.cookie)).headers;
  const accepted = await send(control, false); expect(accepted.statusCode).toBe(surface === 'rest' && kind === 'table' ? 201 : 200); expect(accepted.body).not.toContain('"isError":true');
  expect(r.live()).toContain(marker); expect(await r.committed()).toContain(marker);
});


test.each(['board', 'table'] as const)('EP-84 %s rejected COMMIT cannot publish a staged room snapshot', async kind => {
  const r = await room(kind), before = Y.encodeStateAsUpdate(r.doc), beforeRow = await r.row();
  let staged = false;
  await expect(transaction(async () => {
    const client = transactionDb();
    await bounded('EP84 staged room edit', r.writeIn(client, 'failed-commit-proposal')); staged = true;
    try { await client.query('SELECT 1/0'); } catch { /* The COMMIT response must confirm success. */ }
  })).rejects.toThrow('authorization transaction did not commit');
  expect(staged).toBe(true); expect(Y.encodeStateAsUpdate(r.doc)).toEqual(before); expect(await r.row()).toEqual(beforeRow);
}, 60_000);
