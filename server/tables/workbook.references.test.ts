/**
 * Formula columns and workbook sheets (ADR 0032), read through the real system:
 * real PostgreSQL, the real Fastify routes with real sessions and a personal
 * token, and real MCP tool calls. Items S, Q, A, R of docs/workbook/failure-list.md.
 * Each test name starts with its failure id. Run:
 *
 *   DATABASE_URL=<test database url> SOTAI_SECRET=<test secret> \
 *     npx vitest run server/tables/workbook.test.ts --no-file-parallelism
 *
 * Marker numbers: 4217 and 9186 live only in the table the reader may not read.
 * If either shows up in a response for that reader, the item failed.
 */
import { describe, expect, it } from 'vitest';
import type { TableRow } from '../../shared/contracts.js';
import * as storage from '../fixture.js';
import { as, call, ok } from '../mcpBuilders/fixture.js';
import * as service from './service.js';
import { useWorkbookWorld, col, http, ids, makeTable, owner, readRows, reader, restrictToOwner, row, setTable, space, stamp, valuesOf } from './workbook.fixture.js';

useWorkbookWorld();

describe('R: references between tables', () => {
  it('R01_a_sheet_reference_still_works_after_the_referenced_page_is_renamed_and_moved', async () => {
    const prices = await makeTable('Rate card', [col('sku', 'text'), col('price', 'number')], [row('p0000001', { sku: 'A-17', price: 10 })]);
    const orders = await makeTable('Rate orders', [col('sku', 'text'), col('rate', 'formula', { formula: 'sheets.p.filter(value.sku == sku).map(value.price).sum()', sheets: { p: prices } })], [row('o0000001', { sku: 'A-17' })]);
    expect(valuesOf(await readRows('owner', orders), 'rate')).toEqual([10]);
    await storage.renamePageSlug(prices, `rate-card-renamed-${stamp}`);
    expect(valuesOf(await readRows('owner', orders), 'rate'), 'after rename').toEqual([10]);
    await storage.movePage(prices, `archive-${stamp}`);
    expect(valuesOf(await readRows('owner', orders), 'rate'), 'after move').toEqual([10]);
    expect(valuesOf(await readRows('reader', orders), 'rate'), 'a reader, after move').toEqual([10]);
  });

  it('R02_a_lookup_and_a_sum_across_sheets_give_the_right_values', async () => {
    const rows = await readRows('owner', ids.orders);
    // A-17 has two price rows (12.5 and 2.5), qty 2; B-22 has one (8), qty 3.
    expect(valuesOf(rows, 'line')).toEqual([30, 24]);

    const stats = await makeTable(
      'Price stats',
      [
        col('sku', 'text'),
        col('how_many', 'formula', { formula: 'sheets.p.filter(value.sku == sku).length', sheets: { p: ids.prices } }),
        col('top', 'formula', { formula: 'sheets.p.filter(value.sku == sku).map(value.price).max()', sheets: { p: ids.prices } }),
        col('first_price', 'formula', { formula: 'sheets.p.filter(value.sku == sku)[0].price', sheets: { p: ids.prices } }),
        col('nothing', 'formula', { formula: 'sheets.p.filter(value.sku == sku).map(value.price).sum()', sheets: { p: ids.prices } }),
      ],
      [row('t0000001', { sku: 'A-17' }), row('t0000002', { sku: 'B-22' }), row('t0000003', { sku: 'Z-99' })],
    );

    const out = await readRows('owner', stats);
    expect(valuesOf(out, 'how_many')).toEqual([2, 1, 0]);
    expect(valuesOf(out, 'top')).toEqual([12.5, 8, null]);
    expect(valuesOf(out, 'first_price').slice(0, 2)).toEqual([12.5, 8]);
    expect(valuesOf(out, 'nothing')).toEqual([15, 8, null]); // the sum of no rows is empty in the Bases language
  });

  it('R03_tables_that_reference_each_other_end_with_a_cycle_error_and_no_number_built_from_it', async () => {
    const t1 = await makeTable('Loop one', [col('n', 'number')], [row('l0000001', { n: 1 })]);
    const t2 = await makeTable('Loop two', [col('n', 'number')], [row('l0000002', { n: 2 })]);
    const t3 = await makeTable('Loop three', [col('n', 'number')], [row('l0000003', { n: 3 })]);
    await setTable(t1, [col('n', 'number'), col('x', 'formula', { formula: 'sheets.o.map(value.y).sum() + 1', sheets: { o: t2 } })], [row('l0000001', { n: 1 })]);
    await setTable(t2, [col('n', 'number'), col('y', 'formula', { formula: 'sheets.o.map(value.x).sum() + 1', sheets: { o: t1 } })], [row('l0000002', { n: 2 })]);
    await setTable(t3, [col('n', 'number'), col('me', 'formula', { formula: 'sheets.self.map(value.n).sum() + 100', sheets: { self: t3 } })], [row('l0000003', { n: 3 })]);
    const started = Date.now();
    expect(valuesOf(await readRows('owner', t1), 'x')).toEqual(['#CYCLE']);
    expect(valuesOf(await readRows('owner', t2), 'y')).toEqual(['#CYCLE']);
    expect(valuesOf(await readRows('owner', t3), 'me')).toEqual(['#CYCLE']);
    expect(Date.now() - started).toBeLessThan(10_000);
    const exported = await http('owner', 'GET', `/api/tables/${t1}/export?format=csv`);
    expect(exported.text).toContain('#CYCLE');
    const mcp = ok<{ rows: TableRow[] }>(await call(as(owner), 'sotai_table_query', { id: t2 }));
    expect(valuesOf(mcp.rows, 'y')).toEqual(['#CYCLE']);
  });

  it('R04_a_wide_reference_graph_loads_at_most_16_tables_in_one_read', async () => {
    const targets: string[] = [];

    for (let i = 1; i <= 17; i += 1) targets.push(await makeTable(`Leaf ${i}`, [col('v', 'number')], [row(`f${String(i).padStart(7, '0')}`, { v: i })]));
    const wideColumns = targets.map((t, i) => col(`c${String(i + 1).padStart(2, '0')}`, 'formula', { formula: 'sheets.t.map(value.v).sum()', sheets: { t } }));
    const hub = await makeTable('Hub', [col('label', 'text'), ...wideColumns], [row('h0000001', { label: 'hub' })]);
    const everyone = { canReadSheet: async () => true };
    const wide = await service.queryRows(hub, { reader: everyone });
    expect(wide.sheetsRead.length).toBeLessThanOrEqual(16);
    const cells = wideColumns.map((c) => wide.rows[0]!.values[c.id]);
    expect(cells.filter((v) => v === '#TOO_DEEP')).toHaveLength(1);
    expect(cells.filter((v) => typeof v === 'number')).toHaveLength(16);

  });

  it('R04b_a_chain_of_tables_that_each_read_the_next_loads_at_most_16_tables_in_one_read', async () => {
    const everyone = { canReadSheet: async () => true };
    // A chain of 20 tables, each reading the next.
    const chain: string[] = [];

    for (let i = 0; i < 20; i += 1) chain.push(await makeTable(`Chain ${i}`, [col('v', 'number')], [row(`k${String(i).padStart(7, '0')}`, { v: 1 })]));

    for (let i = 0; i < 20; i += 1) {
      const next = chain[i + 1];
      await setTable(chain[i]!, next ? [col('v', 'number'), col('down', 'formula', { formula: 'sheets.n.map(value.down).sum() + 1', sheets: { n: next } })] : [col('v', 'number')], [row(`k${String(i).padStart(7, '0')}`, { v: 1 })]);
    }

    const deep = await service.queryRows(chain[0]!, { reader: everyone });
    expect(deep.sheetsRead.length).toBeLessThanOrEqual(16);
    expect(String(deep.rows[0]!.values.down)).toMatch(/^#/);
  });

  it('R05_a_formula_that_reads_another_sheet_uses_that_sheets_own_formula_values', async () => {
    const lines = await makeTable('Lines', [col('item', 'text'), col('price', 'number'), col('qty', 'number'), col('line', 'formula', { formula: 'price * qty' })], [row('m0000001', { item: 'Pens', price: 3, qty: 3 }), row('m0000002', { item: 'Ink', price: 5, qty: 2 })]);
    const summary = await makeTable('Summary', [col('label', 'text'), col('grand', 'formula', { formula: 'sheets.lines.map(value.line).sum()', sheets: { lines: lines } })], [row('m1000001', { label: 'all' })]);
    expect(valuesOf(await readRows('owner', summary), 'grand')).toEqual([19]);
    expect(valuesOf(await readRows('reader', summary), 'grand')).toEqual([19]);
  });
});

// ---------------------------------------------------------------------------
// U06: the tree behind the sheet tabs holds only pages the user can read
// ---------------------------------------------------------------------------

describe('U06: a tab links to a page the user can read', () => {
  it('U06_the_tree_that_feeds_the_sheet_tabs_leaves_out_a_sibling_table_the_user_cannot_read', async () => {
    const folder = `workbook-${stamp}`;
    const open = await makeTable('Tab open', [col('a', 'text')], [], folder);
    const open2 = await makeTable('Tab open two', [col('a', 'text')], [], folder);
    const hidden = await makeTable('Tab hidden', [col('a', 'text')], [row('h0000001', { a: 'hidden-row' })], folder);
    await restrictToOwner(hidden);

    const idsIn = (nodes: Array<{ id: string; children: unknown[] }>): string[] => nodes.flatMap((n) => [n.id, ...idsIn(n.children as typeof nodes)]);
    const asReader = await http('reader', 'GET', `/api/spaces/${space}/tree`);
    expect(asReader.status).toBe(200);
    const readerIds = idsIn(asReader.json().tree);
    expect(readerIds).toContain(open);
    expect(readerIds).toContain(open2);
    expect(readerIds, 'the restricted sibling is not offered as a tab').not.toContain(hidden);

    const asOwner = idsIn((await http('owner', 'GET', `/api/spaces/${space}/tree`)).json().tree);
    expect(asOwner, 'the control: the owner sees all three').toEqual(expect.arrayContaining([open, open2, hidden]));
    // And the page itself refuses the reader, so a typed address does not open it either.
    expect((await http('reader', 'GET', `/api/tables/${hidden}`)).status).toBeGreaterThanOrEqual(400);
  });
});
