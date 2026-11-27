/**
 * S03 of docs/workbook/failure-list.md: `formula` and `sheets` survive the Yjs
 * document, in the client binding (web/src/tables/collab/ydoc.ts) and in the
 * server binding (server/collab.ts), and one binding reads what the other wrote.
 * No database: both bindings are pure over a Y.Doc. Run:
 *
 *   npx vitest run server/tables/formulaYjs.test.ts
 */
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import type { TableColumn, TableDoc } from '../../shared/contracts.js';
import * as server from '../collab.js';
import * as client from '../../web/src/tables/collab/ydoc.js';

const SHEETS = { prices: '01J0PRICESPAGEID0000000001', rates: '01J0RATESPAGEID00000000002' };

const FORMULA = 'sheets.prices.filter(value.sku == sku).map(value.price).sum() * qty';

const base = (): TableDoc => ({
  meta: { id: '01J0ORDERSPAGEID00000000001', version: 1, rowIds: 'column' },
  head: '# Orders\n',
  tail: '',
  columns: [
    { id: 'sku', name: 'SKU', type: 'text' },
    { id: 'qty', name: 'Qty', type: 'number' },
    { id: 'line', name: 'Line', type: 'formula', formula: FORMULA, sheets: SHEETS },
  ],
  views: [{ id: 'all', name: 'All', columns: { hidden: [], order: [], width: {} }, sort: [], filter: { op: 'and', rules: [] }, frozen: 0, rowHeight: 'short' }],
  rows: [{ id: 'r0000001', values: { sku: 'A-17', qty: 2, line: null } }],
});

const lineOf = (doc: TableDoc): TableColumn => doc.columns.find((c) => c.id === 'line')!;

describe('S03: formula and sheets live in the Yjs document', () => {
  it('S03_the_client_binding_keeps_formula_and_sheets_when_seeded_created_and_updated', () => {
    const ydoc = new Y.Doc();
    client.seedTableYDoc(ydoc, base());
    expect(lineOf(client.tableDocFromYDoc(ydoc))).toMatchObject({ type: 'formula', formula: FORMULA, sheets: SHEETS });

    client.applyTablePatches(ydoc, [{ kind: 'columns:create', at: 3, column: { id: 'tax', name: 'Tax', type: 'formula', formula: 'line * 0.2', sheets: { rates: SHEETS.rates } } }]);
    expect(client.tableDocFromYDoc(ydoc).columns.find((c) => c.id === 'tax')).toMatchObject({ formula: 'line * 0.2', sheets: { rates: SHEETS.rates } });

    client.applyTablePatches(ydoc, [{ kind: 'columns:update', id: 'line', patch: { formula: 'qty * 10', sheets: { prices: SHEETS.prices } } }]);
    expect(lineOf(client.tableDocFromYDoc(ydoc))).toMatchObject({ formula: 'qty * 10', sheets: { prices: SHEETS.prices } });
    ydoc.destroy();
  });

  it('S03_the_server_binding_keeps_formula_and_sheets_when_seeded_created_and_updated', () => {
    const ydoc = new Y.Doc();
    server.seedTableYDoc(ydoc, base());
    expect(lineOf(server.tableDocFromYDoc(ydoc))).toMatchObject({ type: 'formula', formula: FORMULA, sheets: SHEETS });

    server.applyEitherPatch(Y, ydoc, { type: 'addColumn', column: { id: 'tax', name: 'Tax', type: 'formula', formula: 'line * 0.2', sheets: { rates: SHEETS.rates } } });
    expect(server.tableDocFromYDoc(ydoc).columns.find((c) => c.id === 'tax')).toMatchObject({ formula: 'line * 0.2', sheets: { rates: SHEETS.rates } });

    server.applyEitherPatch(Y, ydoc, { type: 'updateColumn', columnId: 'line', column: { formula: 'qty * 10', sheets: { prices: SHEETS.prices } } });
    expect(lineOf(server.tableDocFromYDoc(ydoc))).toMatchObject({ formula: 'qty * 10', sheets: { prices: SHEETS.prices } });
    ydoc.destroy();
  });

  it('S03_a_column_written_by_one_binding_reads_the_same_in_the_other_after_a_sync', () => {
    const fromClient = new Y.Doc();
    client.seedTableYDoc(fromClient, base());
    client.applyTablePatches(fromClient, [{ kind: 'columns:update', id: 'line', patch: { formula: 'qty * 10', sheets: { prices: SHEETS.prices } } }]);
    const onServer = new Y.Doc();
    Y.applyUpdate(onServer, Y.encodeStateAsUpdate(fromClient));
    expect(lineOf(server.tableDocFromYDoc(onServer))).toEqual(lineOf(client.tableDocFromYDoc(fromClient)));
    expect(lineOf(server.tableDocFromYDoc(onServer))).toMatchObject({ formula: 'qty * 10', sheets: { prices: SHEETS.prices } });

    // And the other way: the server writes, the client reads.
    server.applyEitherPatch(Y, onServer, { type: 'updateColumn', columnId: 'line', column: { formula: 'qty * 3', sheets: { rates: SHEETS.rates } } });
    Y.applyUpdate(fromClient, Y.encodeStateAsUpdate(onServer));
    expect(lineOf(client.tableDocFromYDoc(fromClient))).toMatchObject({ formula: 'qty * 3', sheets: { rates: SHEETS.rates } });
    fromClient.destroy();
    onServer.destroy();
  });

  it('S03_removing_the_formula_from_a_column_in_either_binding_removes_it_from_the_document', () => {
    const ydoc = new Y.Doc();
    client.seedTableYDoc(ydoc, base());
    client.applyTablePatches(ydoc, [{ kind: 'columns:update', id: 'line', patch: { type: 'text', formula: undefined, sheets: undefined } }]);
    const column = lineOf(server.tableDocFromYDoc(ydoc));
    expect(column.type).toBe('text');
    expect(column.formula).toBeUndefined();
    expect(column.sheets).toBeUndefined();
    ydoc.destroy();
  });
});
