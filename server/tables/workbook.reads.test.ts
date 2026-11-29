/**
 * Formula columns and workbook sheets (ADR 0032), read through the real system:
 * real PostgreSQL, the real Fastify routes with real sessions and a personal
 * token, and real MCP tool calls. Items S, Q, A, R of docs/workbook/failure-list.md.
 * Each test name starts with its failure id. Run:
 *
 *   DATABASE_URL=<test database url> FOLIO_SECRET=<test secret> \
 *     npx vitest run server/tables/workbook.test.ts --no-file-parallelism
 *
 * Marker numbers: 4217 and 9186 live only in the table the reader may not read.
 * If either shows up in a response for that reader, the item failed.
 */
import { describe, expect, it, beforeAll } from 'vitest';
import type { TableRow } from '../../shared/contracts.js';
import * as storage from '../fixture.js';
import { as, call, ok, text as resultText } from '../mcpBuilders/fixture.js';
import { useWorkbookWorld, col, http, ids, makeTable, owner, readRows, row, valuesOf, type Who } from './workbook.fixture.js';

useWorkbookWorld();

describe('Q: sort, filter, search and every read path use the computed value', () => {
  let sales: string;
  beforeAll(async () => {
    sales = await makeTable(
      'Sales',
      [col('item', 'text'), col('price', 'number'), col('qty', 'number'), col('total', 'formula', { formula: 'price * qty' })],
      [
        row('q0000001', { item: 'Pens', price: 3, qty: 3 }), // 9
        row('q0000002', { item: 'Ink', price: 5, qty: 2 }), // 10
        row('q0000003', { item: 'Paper', price: 20, qty: 5 }), // 100
        row('q0000004', { item: 'Stamps', price: 191, qty: 7 }), // 1337
        row('q0000005', { item: 'Gift', price: 4, qty: null }), // null
      ],
    );
    ids.sales = sales;
  });

  const rowsOf = async (who: Who, params: string) => {
    const res = await http(who, 'GET', `/api/tables/${sales}/rows?${params}`);
    expect(res.status, res.text.slice(0, 300)).toBe(200);

    return res.json<{ rows: TableRow[]; total: number }>();
  };

  const items = (rows: TableRow[]) => rows.map((r) => r.values.item);
  const enc = (v: unknown) => encodeURIComponent(JSON.stringify(v));

  it('Q01_a_sort_on_a_numeric_formula_column_orders_9_before_10_before_100_and_not_as_text', async () => {
    const asc = await rowsOf('owner', `sort=${enc([{ column: 'total', dir: 'asc' }])}`);
    expect(valuesOf(asc.rows, 'total')).toEqual([9, 10, 100, 1337, null]);
    const desc = await rowsOf('owner', `sort=${enc([{ column: 'total', dir: 'desc' }])}`);
    expect(valuesOf(desc.rows, 'total')).toEqual([1337, 100, 10, 9, null]);
    const viaMcp = ok<{ rows: TableRow[] }>(await call(as(owner), 'sotai_table_query', { id: sales, sort: [{ column: 'total', dir: 'asc' }] }));
    expect(valuesOf(viaMcp.rows, 'total')).toEqual([9, 10, 100, 1337, null]);
  });

  it('Q02_gt_lt_between_and_is_filters_on_a_numeric_formula_column_return_the_right_rows', async () => {
    const filter = (rule: Record<string, unknown>) => `filter=${enc({ op: 'and', rules: [{ column: 'total', ...rule }] })}`;
    expect(items((await rowsOf('owner', filter({ operator: 'gt', value: 9 }))).rows)).toEqual(['Ink', 'Paper', 'Stamps']);
    expect(items((await rowsOf('owner', filter({ operator: 'lt', value: 100 }))).rows)).toEqual(['Pens', 'Ink']);
    expect(items((await rowsOf('owner', filter({ operator: 'between', value: [10, 100] }))).rows)).toEqual(['Ink', 'Paper']);
    expect(items((await rowsOf('owner', filter({ operator: 'is', value: 10 }))).rows)).toEqual(['Ink']);
    expect(items((await rowsOf('owner', filter({ operator: 'gte', value: 100 }))).rows)).toEqual(['Paper', 'Stamps']);
    expect(items((await rowsOf('owner', filter({ operator: 'lte', value: 9 }))).rows)).toEqual(['Pens']);
    const mcp = ok<{ rows: TableRow[] }>(await call(as(owner), 'sotai_table_query', { id: sales, filter: { op: 'and', rules: [{ column: 'total', operator: 'gt', value: 9 }] } }));
    expect(items(mcp.rows)).toEqual(['Ink', 'Paper', 'Stamps']);
  });

  it('Q02b_a_row_whose_formula_shows_an_error_does_not_pass_a_numeric_gt_filter', async () => {
    const overflow = await makeTable(
      'Sales with overflow',
      [col('item', 'text'), col('price', 'number'), col('qty', 'number'), col('total', 'formula', { formula: 'price * qty' })],
      [row('q1000001', { item: 'Pens', price: 3, qty: 3 }), row('q1000002', { item: 'Overflow', price: 1e308, qty: 10 }), row('q1000003', { item: 'Paper', price: 20, qty: 5 })],
    );

    const filter = encodeURIComponent(JSON.stringify({ op: 'and', rules: [{ column: 'total', operator: 'gt', value: 9 }] }));
    const res = await http('owner', 'GET', `/api/tables/${overflow}/rows?filter=${filter}`);
    const body = res.json<{ rows: TableRow[] }>();
    expect(body.rows.map((r) => r.values.item)).toEqual(['Paper']);
  });

  it('Q03_search_finds_a_computed_value_that_no_stored_cell_holds', async () => {
    const found = await rowsOf('owner', 'q=1337');
    expect(items(found.rows)).toEqual(['Stamps']);
    const mcp = ok<{ rows: TableRow[] }>(await call(as(owner), 'sotai_table_query', { id: sales, q: '1337' }));
    expect(items(mcp.rows)).toEqual(['Stamps']);
  });

  it('Q04_every_read_path_shows_the_computed_value_and_not_an_empty_formula_cell', async () => {
    const expectedTotals = [9, 10, 100, 1337];
    // GET /api/tables/:id and GET /rows
    expect(valuesOf(await readRows('owner', sales), 'total')).toEqual([...expectedTotals, null]);
    expect(valuesOf((await rowsOf('owner', '')).rows, 'total')).toEqual([...expectedTotals, null]);

    // Exports
    const exportOf = async (format: string) => {
      const res = await http('owner', 'GET', `/api/tables/${sales}/export?format=${format}`);
      expect(res.status, `${format}: ${res.text.slice(0, 200)}`).toBe(200);

      return res.text;
    };

    expect(await exportOf('csv')).toMatch(/Stamps,191,7,1337/);
    expect(await exportOf('tsv')).toContain('Stamps\t191\t7\t1337');
    expect(await exportOf('md')).toContain('| Stamps | 191 | 7 | 1337 |');
    const json = JSON.parse(await exportOf('json')) as { rows: TableRow[] };
    expect(valuesOf(json.rows, 'total')).toEqual([...expectedTotals, null]);
    expect(await exportOf('yaml')).toContain('1337');
    // MCP: sotai_table_query (json and markdown) and fetch
    const queried = ok<{ rows: TableRow[] }>(await call(as(owner), 'sotai_table_query', { id: sales }));
    expect(valuesOf(queried.rows, 'total')).toEqual([...expectedTotals, null]);
    const markdown = ok<{ markdown: string }>(await call(as(owner), 'sotai_table_query', { id: sales, format: 'markdown' }));
    expect(markdown.markdown).toContain('| Stamps | 191 | 7 | 1337 |');
    const fetched = JSON.parse(resultText(await call(as(owner), 'sotai_fetch', { id: sales }))) as { text: string };
    expect(fetched.text).toContain('| Stamps | 191 | 7 | 1337 |');
  });
});

// ---------------------------------------------------------------------------
// S: storage and live state
// ---------------------------------------------------------------------------
