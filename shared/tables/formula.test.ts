/**
 * Formula columns (ADR 0032), F items and the file items S01 and S02 of
 * docs/workbook/failure-list.md. Each test name starts with its failure id.
 * Pure: the evaluator takes the clock and the sheets as arguments, so no
 * database is needed. Reads through real routes are in server/tables/workbook*.test.ts.
 */
import { describe, expect, it } from 'vitest';
import type { TableColumn, TableDoc, TableRow } from '../contracts.js';
import { isTableParseError, parseTableFile, serializeTableFile } from './codec.js';
import { computeFormulaRows, isFormulaError } from './formula.js';

const NOW = Date.UTC(2026, 5, 1);

const number = (id: string): TableColumn => ({ id, name: id, type: 'number' });

const formula = (id: string, expression: string | undefined, sheets?: Record<string, string>): TableColumn => ({
  id,
  name: id,
  type: 'formula',
  ...(expression !== undefined ? { formula: expression } : {}),
  ...(sheets ? { sheets } : {}),
});

const row = (id: string, values: TableRow['values']): TableRow => ({ id, values });

/** The computed values of column `id`, one per row. */
function column(columns: TableColumn[], rows: TableRow[], id: string, sheets?: Parameters<typeof computeFormulaRows>[2]['sheets']) {
  return computeFormulaRows(columns, rows, { nowMs: NOW, sheets }).map((r) => r.values[id]);
}

describe('F: formula computation', () => {
  const orders = [number('price'), number('qty')];
  const lines = [row('r1', { price: 12.5, qty: 4 }), row('r2', { price: null, qty: 3 }), row('r3', { price: 9, qty: null })];

  it('F01_price_times_qty_gives_the_product_and_a_null_operand_gives_a_defined_empty_cell', () => {
    const values = column([...orders, formula('total', 'price * qty')], lines, 'total');
    expect(values).toEqual([50, null, null]);
  });

  it('F02_a_formula_that_reads_another_formula_column_sees_its_value_even_when_it_sits_first', () => {
    const columns = [...orders, formula('doubled', 'subtotal * 2'), formula('subtotal', 'price * qty')];
    expect(column(columns, lines, 'subtotal')).toEqual([50, null, null]);
    expect(column(columns, lines, 'doubled')).toEqual([100, null, null]);
  });

  it('F03_two_formula_columns_that_read_each_other_end_with_a_cycle_error_and_a_self_read_does_too', () => {
    const columns = [...orders, formula('ping', 'pong + 1'), formula('pong', 'ping + 1'), formula('selfish', 'selfish + 1')];
    const computed = computeFormulaRows(columns, lines, { nowMs: NOW });

    for (const r of computed) {
      expect(r.values.ping).toBe('#CYCLE');
      expect(r.values.pong).toBe('#CYCLE');
      expect(r.values.selfish).toBe('#CYCLE');
    }
  });

  it('F04_a_column_that_reads_a_cycle_column_shows_the_error_and_not_a_value_built_from_its_text', () => {
    const columns = [
      ...orders,
      formula('ping', 'pong + 1'),
      formula('pong', 'ping + 1'),
      formula('reader', 'ping + 1'),
      formula('text_reader', '"total: " + ping'),
      formula('chain', 'reader * 2'),
    ];

    const computed = computeFormulaRows(columns, lines, { nowMs: NOW });

    for (const r of computed) {
      expect(r.values.reader).toBe('#CYCLE');
      expect(r.values.text_reader).toBe('#CYCLE');
      expect(r.values.chain).toBe('#CYCLE');
    }
  });

  it('F04b_every_column_of_a_loop_shows_the_cycle_error_even_when_one_of_them_also_reads_an_unknown_column', () => {
    const columns = [...orders, formula('a', 'b + c'), formula('b', 'a + 1'), formula('c', 'b + ghost')];
    const computed = computeFormulaRows(columns, lines, { nowMs: NOW });

    for (const r of computed) {
      expect(r.values.a).toBe('#CYCLE');
      expect(r.values.b).toBe('#CYCLE');
      expect(r.values.c).toBe('#CYCLE');
    }
  });

  it('F05_a_name_that_is_not_a_column_shows_ref_and_so_does_a_formula_after_its_column_is_deleted', () => {
    expect(column([...orders, formula('total', 'price * quantity')], lines, 'total')).toEqual(['#REF', '#REF', '#REF']);
    const before = [...orders, formula('total', 'price * qty')];
    expect(column(before, lines, 'total')[0]).toBe(50);
    const afterDelete = before.filter((c) => c.id !== 'qty');
    expect(column(afterDelete, lines, 'total')).toEqual(['#REF', '#REF', '#REF']);
  });

  it('F06_a_syntax_error_shows_error_and_does_not_throw_out_of_the_read', () => {
    for (const broken of ['price *', '(price', 'price qty', '"open string', 'price +* qty']) {
      let values: unknown;
      expect(() => (values = column([...orders, formula('total', broken)], lines, 'total')), broken).not.toThrow();
      expect(values, broken).toEqual(['#ERROR', '#ERROR', '#ERROR']);
    }
  });

  it('F07_page_data_functions_give_unsupported_and_never_a_value', () => {
    const columns: TableColumn[] = [{ id: 'name', name: 'Name', type: 'text' }, ...['file.name', 'file.folder', 'this', 'this.file', 'formula.total', 'file("Secret plan")', 'random()', 'name.asFile()', 'name.asLink()', 'file.hasTag("x")', 'sheets', 'note'].map((e, i) => formula(`f${i}`, e))];
    const computed = computeFormulaRows(columns, [row('r1', { name: 'Budget 2026' })], { nowMs: NOW })[0]!;
    columns.slice(1).forEach((c) => expect(computed.values[c.id], c.formula).toBe('#UNSUPPORTED'));
  });

  it('F08_a_result_of_infinity_or_nan_never_reaches_a_cell_as_a_number', () => {
    const columns = [number('big'), number('zero'), formula('huge', 'big * big'), formula('ratio', 'big / zero'), formula('nothing', 'zero / zero')];
    const [only] = computeFormulaRows(columns, [row('r1', { big: 1e308, zero: 0 })], { nowMs: NOW });

    for (const id of ['huge', 'ratio', 'nothing']) {
      const v = only!.values[id];
      expect(typeof v === 'number' ? Number.isFinite(v) : true, `${id} = ${String(v)}`).toBe(true);
    }

    expect(only!.values.huge).toBe('#ERROR');
  });

  it('F09_a_hostile_formula_stops_at_the_budget_and_shows_budget_instead_of_running_on', () => {
    const ten = '[1,2,3,4,5,6,7,8,9,10]';
    const hostile = `${ten}.map(${ten}.map(${ten}.map(${ten}.map(${ten}.map(${ten}.map(${ten}.map(value).sum()).sum()).sum()).sum()).sum()).sum()).sum()`;
    const started = Date.now();
    const values = column([...orders, formula('boom', hostile)], lines, 'boom');
    expect(values[0]).toBe('#BUDGET');
    expect(Date.now() - started).toBeLessThan(20_000);
    // The same formula must not poison a cheap one that follows it.
    const both = computeFormulaRows([...orders, formula('boom', hostile), formula('cheap', 'price * qty')], lines.slice(0, 1), { nowMs: NOW })[0]!;
    expect(both.values.boom).toBe('#BUDGET');
  });

  it('F10_a_date_column_compares_and_subtracts_as_a_date_in_a_formula', () => {
    const columns: TableColumn[] = [
      { id: 'due', name: 'Due', type: 'date' },
      formula('late', 'due > date("2026-03-01")'),
      formula('early', 'due < date("2026-03-01")'),
      formula('days_in', '(due - date("2026-01-01")) / 86400000'),
    ];

    const rows = [row('r1', { due: '2026-02-01' }), row('r2', { due: '2026-09-30' })];
    const computed = computeFormulaRows(columns, rows, { nowMs: NOW });
    expect(computed.map((r) => r.values.late)).toEqual([false, true]);
    expect(computed.map((r) => r.values.early)).toEqual([true, false]);
    expect(computed.map((r) => r.values.days_in)).toEqual([31, 272]);
  });

  it('F11_a_column_with_a_reserved_id_is_read_through_note_dot_id', () => {
    const columns: TableColumn[] = [
      { id: 'note', name: 'Note', type: 'text' },
      { id: 'file', name: 'File', type: 'text' },
      formula('from_note', 'note.note'),
      formula('from_file', 'note.file'),
      formula('indexed', 'note["file"]'),
      formula('bare', 'file'),
    ];

    const [only] = computeFormulaRows(columns, [row('r1', { note: 'call back', file: 'q3.pdf' })], { nowMs: NOW });
    expect(only!.values.from_note).toBe('call back');
    expect(only!.values.from_file).toBe('q3.pdf');
    expect(only!.values.indexed).toBe('q3.pdf');
    // The bare reserved word still names page data, which tables do not have.
    expect(only!.values.bare).toBe('#UNSUPPORTED');
  });

  it('F12_a_table_with_no_formula_column_returns_the_same_rows_without_a_copy', () => {
    const columns = [...orders, { id: 'name', name: 'Name', type: 'text' } as TableColumn];
    expect(computeFormulaRows(columns, lines, { nowMs: NOW })).toBe(lines);
  });

  it('F13_an_empty_blank_or_absent_expression_shows_an_empty_cell', () => {
    for (const expression of ['', '   ', '\n\t', undefined]) {
      const values = column([...orders, formula('total', expression)], lines, 'total');
      expect(values, JSON.stringify(expression)).toEqual([null, null, null]);
    }
  });
});

describe('R06: an alias missing from sheets', () => {
  it('R06_an_alias_that_the_column_does_not_declare_shows_ref_and_not_empty_or_no_access', () => {
    const columns = [number('qty'), formula('lookup', 'sheets.prices.map(value.price).sum()'), formula('declared_elsewhere', 'sheets.prices.map(value.price).sum()', { other: 'page_1' })];
    const values = computeFormulaRows(columns, [row('r1', { qty: 1 })], { nowMs: NOW, sheets: { page_1: { status: 'ok', columns: [number('price')], rows: [row('p1', { price: 3 })] } } })[0]!.values;
    expect(values.lookup).toBe('#REF');
    expect(values.declared_elsewhere).toBe('#REF');
  });
});

describe('S01 and S02: the file holds the expression and never a computed value', () => {
  const columns: TableColumn[] = [
    { id: 'sku', name: 'SKU', type: 'text' },
    number('qty'),
    formula('cost', 'sheets.prices.filter(value.sku == sku).map(value.price).sum() * qty', { prices: '01J0PRICESPAGEID0000000001' }),
  ];

  const doc = (rows: TableRow[]): TableDoc => ({
    meta: { id: '01J0ORDERSPAGEID00000000001', version: 1, rowIds: 'column' },
    head: '# Orders\n',
    tail: '',
    columns,
    views: [{ id: 'all', name: 'All', columns: { hidden: [], order: [], width: {} }, sort: [], filter: { op: 'and', rules: [] }, frozen: 0, rowHeight: 'short' }],
    rows,
  });

  it('S01_a_computed_value_held_by_a_row_is_not_written_to_the_file_and_the_file_parses', () => {
    const text = serializeTableFile(doc([row('r0000001', { sku: 'A-17', qty: 3, cost: 4217 }), row('r0000002', { sku: 'B-22', qty: 1, cost: '#NO_ACCESS' })]));
    expect(text).not.toContain('4217');
    expect(text).not.toContain('#NO_ACCESS');
    const parsed = parseTableFile(text);
    expect(isTableParseError(parsed)).toBe(false);

    if (isTableParseError(parsed)) return;
    expect(parsed.rows.map((r) => r.values.cost ?? null)).toEqual([null, null]);
    expect(parsed.rows.map((r) => r.values.qty)).toEqual([3, 1]);
  });

  it('S01_text_typed_into_a_formula_cell_of_a_file_is_not_read_back_as_its_value', () => {
    const clean = serializeTableFile(doc([row('r0000001', { sku: 'A-17', qty: 3, cost: null })]));
    const text = clean.replace(/\| 3 \| +\|/, '| 3 | 999 |');
    expect(text, 'the edit must have changed the file').not.toBe(clean);
    const parsed = parseTableFile(text);
    expect(isTableParseError(parsed)).toBe(false);

    if (isTableParseError(parsed)) return;
    expect(parsed.rows[0]!.values.cost ?? null).toBeNull();
  });

  it('S02_formula_and_sheets_survive_a_save_and_load_through_the_file', () => {
    const parsed = parseTableFile(serializeTableFile(doc([row('r0000001', { sku: 'A-17', qty: 3, cost: null })])));
    expect(isTableParseError(parsed)).toBe(false);

    if (isTableParseError(parsed)) return;
    const loaded = parsed.columns.find((c) => c.id === 'cost')!;
    expect(loaded.type).toBe('formula');
    expect(loaded.formula).toBe(columns[2]!.formula);
    expect(loaded.sheets).toEqual({ prices: '01J0PRICESPAGEID0000000001' });
  });
});
