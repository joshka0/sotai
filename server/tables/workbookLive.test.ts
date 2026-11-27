import { browserSocketPolyfill } from '../auth/testSocket.js';
/**
 * Formula columns in a live room, over real websockets (y-websocket providers
 * against the repository's collab server) and real PostgreSQL. Items S04, U08
 * and the live side of S01 and A04 of docs/workbook/failure-list.md.
 *
 * U08 is covered at the data layer: two real clients share one room, one adds a
 * formula column, and the other reads the column and computes the same values.
 * It does not drive a browser. Run:
 *
 *   DATABASE_URL=<test database url> SOTAI_SECRET=<test secret> \
 *     npx vitest run server/tables/workbookLive.test.ts --no-file-parallelism
 */
import * as http from 'node:http';
import WS from 'ws';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TableColumn, TableDoc, TableRow, User } from '../../shared/contracts.js';
import { computeFormulaRows, isTableParseError, parseTableFile } from '../../shared/tables/index.js';
import { applyTablePatches, tableDocFromYDoc as clientDoc } from '../../web/src/tables/collab/ydoc.js';
import { createTestSession } from '../auth/testSessions.js';
import * as collab from '../collab.js';
import { query } from '../db/pool.js';
import { deleteTestSpace, setUpTestSchema } from '../db/testSchema.js';
import * as storage from '../fixture.js';
import { createShareLink } from '../shares.js';
import { pollUntil, waitSynced } from '../testWait.js';
import * as service from './service.js';

const stamp = Date.now();

let teardown: () => Promise<void>;

let server: http.Server;

let port = 0;

let owner: User;

let editor: User;

let space: string;

const providers: WebsocketProvider[] = [];

const touched: string[] = [];

const col = (id: string, type: TableColumn['type'], extra: Partial<TableColumn> = {}): TableColumn => ({ id, name: id, type, ...extra });

const row = (id: string, values: TableRow['values']): TableRow => ({ id, values });



async function makeTable(title: string, columns: TableColumn[], rows: TableRow[]): Promise<string> {
  const meta = await storage.createPage({ space, parentPath: '', title: `${title} ${stamp}`, kind: 'table', columns });
  const current = await storage.readFreshTableDoc(meta.id);
  await storage.writeTableDoc(meta.id, { ...current, columns, rows });
  touched.push(meta.id);

  return meta.id;
}

async function connect(pageId: string, who: User | null, shareToken?: string): Promise<{ doc: Y.Doc; provider: WebsocketProvider }> {
  const doc = new Y.Doc();

  const provider = new WebsocketProvider(`ws://127.0.0.1:${port}/collab`, pageId, doc, {
    WebSocketPolyfill: who ? browserSocketPolyfill((await createTestSession(who.id)).headers) : (browserSocketPolyfill()),
    params: shareToken ? { share: shareToken } : {},
    connect: true,
    disableBc: true,
  });

  providers.push(provider);
  await waitSynced(provider);
  await pollUntil(() => collab.tableRoots(doc).columns.length > 0);

  return { doc, provider };
}

beforeAll(async () => {
  teardown = await setUpTestSchema();
  collab.initCollab();
  server = http.createServer();
  collab.attachToServer(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  port = typeof addr === 'object' && addr ? addr.port : 0;
  owner = await storage.createUser({ email: `wbl-owner-${stamp}@example.com`, name: 'Owner', isAdmin: false });
  editor = await storage.createUser({ email: `wbl-editor-${stamp}@example.com`, name: 'Editor', isAdmin: false });
  space = (await storage.createSpace(`Workbook live ${stamp}`, owner.id)).slug;
  await storage.setMembership(space, owner.id, 'admin');
  await storage.setMembership(space, editor.id, 'editor');
}, 120_000);

afterAll(async () => {
  for (const p of providers) p.destroy();

  for (const id of touched) await query('DELETE FROM ydoc_state WHERE page_id = $1', [id]).catch(() => undefined);
  server?.closeAllConnections?.();
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));

  if (space) await deleteTestSpace(space).catch(() => undefined);
  await teardown?.();
});

describe('S04: a column edit gives the same stored column in a closed room and in a live room', () => {
  it('S04_adding_updating_and_converting_formula_columns_stores_the_same_columns_with_and_without_a_live_room', async () => {
    const prices = await makeTable('Live prices', [col('sku', 'text'), col('price', 'number')], [row('p0000001', { sku: 'A-17', price: 10 })]);
    const rowsOf = () => [row('r0000001', { sku: 'A-17', qty: 2 }), row('r0000002', { sku: 'B-22', qty: 5 })];
    const columns = [col('sku', 'text'), col('qty', 'number')];
    const closed = await makeTable('Closed room', columns, rowsOf());
    const live = await makeTable('Live room', columns, rowsOf());

    const { doc } = await connect(live, owner);
    await pollUntil(() => collab.isLiveTable(live));
    expect(collab.isLiveTable(closed), 'the control table has no room').toBe(false);

    const reports: Record<string, unknown[]> = { closed: [], live: [] };

    for (const [name, id] of [['closed', closed], ['live', live]] as const) {
      await service.addColumn(id, { name: 'Line', type: 'formula', formula: 'qty * 2' });
      await service.addColumn(id, { name: 'Cost', type: 'formula', formula: 'sheets.p.map(value.price).sum()', sheets: { p: prices } });
      reports[name]!.push(await service.updateColumn(id, 'line', { formula: 'qty * 3' }));
      reports[name]!.push(await service.updateColumn(id, 'cost', { sheets: { p: prices, q: prices } }));
      reports[name]!.push(await service.updateColumn(id, 'sku', { type: 'formula', formula: '"item"' }));
    }

    const normalized = (columnsOf: TableColumn[]) => JSON.parse(JSON.stringify(columnsOf)) as TableColumn[];
    expect(collab.isLiveTable(live)).toBe(true);
    const liveNow = normalized(collab.getLiveTable(live)!.columns);
    const closedNow = normalized((await storage.readFreshTableDoc(closed)).columns);
    expect(liveNow).toEqual(closedNow);
    expect(closedNow.find((c) => c.id === 'line')).toMatchObject({ type: 'formula', formula: 'qty * 3' });
    expect(closedNow.find((c) => c.id === 'cost')).toMatchObject({ sheets: { p: prices, q: prices } });
    expect(closedNow.find((c) => c.id === 'sku')).toMatchObject({ type: 'formula', formula: '"item"' });
    expect(JSON.parse(JSON.stringify(reports.live))).toEqual(JSON.parse(JSON.stringify(reports.closed)));

    // What the live room writes to the file equals what the closed path wrote.
    await pollUntil(async () => JSON.stringify(normalized((await storage.readFreshTableDoc(live)).columns)) === JSON.stringify(closedNow));
    const liveFile = await storage.readFreshTableDoc(live);
    expect(normalized(liveFile.columns)).toEqual(closedNow);
    expect(liveFile.rows.map((r) => r.values.sku ?? null)).toEqual([null, null]);
    expect((await storage.readFreshTableDoc(closed)).rows.map((r) => r.values.sku ?? null)).toEqual([null, null]);
    doc.destroy();
  }, 60_000);
});

describe('U08: two people in one sheet both see a new formula column and its values', () => {
  it('U08_a_formula_column_added_by_one_client_reaches_the_other_with_the_same_computed_values_and_is_never_stored_as_values', async () => {
    const id = await makeTable('Shared sheet', [col('item', 'text'), col('price', 'number'), col('qty', 'number')], [row('u0000001', { item: 'Pens', price: 3, qty: 3 }), row('u0000002', { item: 'Ink', price: 5, qty: 2 })]);
    const a = await connect(id, owner);
    const b = await connect(id, editor);
    await pollUntil(() => collab.tableRoots(b.doc).rows.length === 2);

    applyTablePatches(a.doc, [{ kind: 'columns:create', at: 3, column: { id: 'total', name: 'Total', type: 'formula', formula: 'price * qty' } }]);

    await pollUntil(() => clientDoc(b.doc).columns.some((c) => c.id === 'total' && c.formula === 'price * qty'));
    const compute = (doc: TableDoc) => computeFormulaRows(doc.columns, doc.rows, { nowMs: Date.UTC(2026, 5, 1) }).map((r) => r.values.total);
    expect(compute(clientDoc(a.doc))).toEqual([9, 10]);
    expect(compute(clientDoc(b.doc))).toEqual([9, 10]);

    // One edits a cell; the other computes the new value.
    applyTablePatches(b.doc, [{ kind: 'rows:update', rows: [{ id: 'u0000001', values: { qty: 10 } }] }]);
    await pollUntil(() => clientDoc(a.doc).rows[0]?.values.qty === 10);
    expect(compute(clientDoc(a.doc))).toEqual([30, 10]);

    // The server's own read, for a reader of the room, agrees with what both clients computed.
    const queried = await service.queryRows(id, { reader: { canReadSheet: async () => true } });
    expect(queried.rows.map((r) => r.values.total)).toEqual([30, 10]);

    // The committed file holds the expression and no computed value.
    const entry = await storage.requireEntry(id);
    await pollUntil(async () => (await storage.readCommittedBody(entry.id)).includes('price * qty'));
    const file = await storage.readCommittedBody(entry.id);
    const parsed = parseTableFile(file);
    expect(isTableParseError(parsed)).toBe(false);

    if (!isTableParseError(parsed)) {
      expect(parsed.columns.find((c) => c.id === 'total')).toMatchObject({ type: 'formula', formula: 'price * qty' });
      expect(parsed.rows.map((r) => r.values.total ?? null)).toEqual([null, null]);
    }
  }, 60_000);
});

describe('A04: a share-link guest in a live room gets no data from another sheet', () => {
  it('A04_the_room_a_guest_joins_holds_no_value_from_the_referenced_table', async () => {
    const secret = await makeTable('Live secret', [col('sku', 'text'), col('cost', 'number')], [row('s0000001', { sku: 'A-17', cost: 4217 })]);
    await storage.setAccess(owner, await storage.requireEntry(secret), 'restricted', []);
    const orders = await makeTable('Live orders', [col('sku', 'text'), col('cost', 'formula', { formula: 'sheets.s.map(value.cost).sum()', sheets: { s: secret } })], [row('o0000001', { sku: 'A-17' })]);
    const token = (await createShareLink(orders, owner.id, 'view', 'http://sotai.test')).url.split('/share/')[1]!;

    // The owner reads the formula (and so the live room is open) before the guest joins.
    const member = await connect(orders, owner);
    expect((await service.queryRows(orders, { reader: { canReadSheet: async () => true } })).rows[0]!.values.cost).toBe(4217);

    const guest = await connect(orders, null, token);
    await pollUntil(() => collab.tableRoots(guest.doc).rows.length === 1);
    const seen: TableDoc = clientDoc(guest.doc);
    expect(JSON.stringify(seen)).not.toContain('4217');
    expect(seen.rows[0]!.values.cost ?? null).toBeNull();
    // The guest has no session, so the page computes with no readable sheet.
    const computed = computeFormulaRows(seen.columns, seen.rows, { nowMs: Date.now(), sheets: { [secret]: { status: 'no_access' } } });
    expect(computed[0]!.values.cost).toBe('#NO_ACCESS');
    member.doc.destroy();
  }, 60_000);
});
