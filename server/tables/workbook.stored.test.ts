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
import { isTableParseError, parseTableFile } from '../../shared/tables/index.js';
import * as storage from '../fixture.js';
import { listPageVersions, readPageVersion } from '../content/history.js';
import { as, call, ok, text as resultText } from '../mcpBuilders/fixture.js';
import * as service from './service.js';
import { useWorkbookWorld, SECRET_COSTS, col, http, ids, makeTable, owner, readRows, row, space, stamp, valuesOf } from './workbook.fixture.js';

useWorkbookWorld();

describe('S: stored state', () => {
  it('S01_reading_a_formula_table_never_writes_a_computed_value_to_the_table_file', async () => {
    await readRows('owner', ids.orders);
    await call(as(owner), 'sotai_table_query', { id: ids.orders });
    const file = await service.readTableMarkdown(ids.orders);
    const parsed = parseTableFile(file);
    expect(isTableParseError(parsed)).toBe(false);

    if (isTableParseError(parsed)) return;

    for (const r of parsed.rows) {
      expect(r.values.line ?? null).toBeNull();
      expect(r.values.cost ?? null).toBeNull();
    }

    for (const marker of [...SECRET_COSTS, '30']) expect(file, marker).not.toMatch(new RegExp(`\\|\\s*${marker}\\s*\\|`));
    expect((await storage.readFreshTableDoc(ids.orders)).columns.find((c) => c.id === 'cost')?.sheets).toEqual({ secret: ids.secret });
  });

  it('S05_a_value_written_to_a_formula_column_through_rest_or_mcp_is_refused_and_nothing_is_stored', async () => {
    const id = await makeTable('Writes', [col('item', 'text'), col('qty', 'number'), col('total', 'formula', { formula: 'qty * 2' })], [row('w0000001', { item: 'Pens', qty: 3 })]);
    const before = JSON.stringify((await storage.readFreshTableDoc(id)).rows);

    const attempts = [
      await http('owner', 'POST', `/api/tables/${id}/rows`, { rows: [{ item: 'Ink', qty: 1, total: 777 }] }),
      await http('owner', 'PATCH', `/api/tables/${id}/rows/w0000001`, { values: { total: 777 } }),
      await http('owner', 'POST', `/api/tables/${id}/rows/bulk`, { rowIds: ['w0000001'], values: { total: 777 } }),
    ];

    for (const res of attempts) expect(res.status, res.text).toBe(400);
    const mcpInsert = await call(as(owner), 'sotai_table_insert', { id, rows: [{ item: 'Ink', qty: 1, total: 777 }] });
    const mcpUpdate = await call(as(owner), 'sotai_table_update', { id, rowId: 'w0000001', values: { total: 777 } });
    expect(mcpInsert.isError, resultText(mcpInsert)).toBe(true);
    expect(mcpUpdate.isError, resultText(mcpUpdate)).toBe(true);
    expect(JSON.stringify((await storage.readFreshTableDoc(id)).rows)).toBe(before);
    expect(await service.readTableMarkdown(id)).not.toContain('777');
    // The control: the same calls without the formula cell work, and the formula still computes.
    const inserted = await http('owner', 'POST', `/api/tables/${id}/rows`, { rows: [{ item: 'Ink', qty: 4 }] });
    expect(inserted.status).toBe(201);
    expect(valuesOf(await readRows('owner', id), 'total')).toEqual([6, 8]);
  });

  it('S06_changing_a_column_with_values_to_formula_empties_the_stored_cells_and_the_report_counts_them', async () => {
    const id = await makeTable('Convert', [col('item', 'text'), col('note', 'text')], [row('c0000001', { item: 'Pens', note: 'keep-me-4' }), row('c0000002', { item: 'Ink', note: 'keep-me-5' }), row('c0000003', { item: 'Gift', note: null })]);
    const res = await http('owner', 'PATCH', `/api/tables/${id}/columns/note`, { type: 'formula', formula: 'item' });
    expect(res.status, res.text).toBe(200);
    expect(res.json()).toMatchObject({ converted: 0, cleared: 2 });
    const stored = await storage.readFreshTableDoc(id);
    expect(stored.rows.map((r) => r.values.note ?? null)).toEqual([null, null, null]);
    expect(await service.readTableMarkdown(id)).not.toContain('keep-me');
    expect(valuesOf(await readRows('owner', id), 'note')).toEqual(['Pens', 'Ink', 'Gift']);

    const viaMcp = await makeTable('Convert MCP', [col('item', 'text'), col('note', 'text')], [row('c1000001', { item: 'Pens', note: 'keep-me-6' })]);
    const report = ok<{ converted: number; cleared: number }>(await call(as(owner), 'sotai_table_update_column', { id: viaMcp, columnId: 'note', type: 'formula', formula: 'item' }));
    expect(report).toMatchObject({ converted: 0, cleared: 1 });
    expect((await storage.readFreshTableDoc(viaMcp)).rows[0]!.values.note ?? null).toBeNull();
  });

  it('S07_restoring_an_old_version_brings_the_formula_column_back_with_its_expression_and_sheets', async () => {
    const id = await makeTable('Restore', [col('item', 'text'), col('qty', 'number'), col('double', 'formula', { formula: 'qty * 2' }), col('cost', 'formula', { formula: 'sheets.secret.map(value.cost).sum()', sheets: { secret: ids.secret } })], [row('v0000001', { item: 'Pens', qty: 3 })]);
    const v1 = (await listPageVersions(id))[0]!;
    const atV1 = (await readPageVersion(id, v1.rev))!;
    expect(atV1, 'the version to restore must hold the formula column').toContain('formula');
    // Later the formula columns are dropped.
    const current = await storage.readFreshTableDoc(id);
    await storage.writeTableDoc(id, { ...current, columns: current.columns.filter((c) => c.type !== 'formula'), rows: [row('v0000001', { item: 'Pens', qty: 3 })] });
    expect((await storage.readFreshTableDoc(id)).columns.map((c) => c.id)).toEqual(['item', 'qty']);
    await service.restoreTableFromMarkdown(id, atV1);
    const restored = await storage.readFreshTableDoc(id);
    const double = restored.columns.find((c) => c.id === 'double');
    const cost = restored.columns.find((c) => c.id === 'cost');
    expect(double).toMatchObject({ type: 'formula', formula: 'qty * 2' });
    expect(cost).toMatchObject({ type: 'formula', sheets: { secret: ids.secret } });
    expect(valuesOf(await readRows('owner', id), 'double')).toEqual([6]);
  });

  describe('S08: a form and a formula column', () => {
    const quoteTable = () => makeTable('Quote requests', [col('item', 'text'), col('qty', 'number'), col('total', 'formula', { formula: 'qty * 2' })]);

    it('S08_create_a_form_from_a_table_does_not_give_a_field_to_its_formula_column', async () => {
      const id = await quoteTable();
      const formMeta = await storage.createFormFromTable(id);
      const derived = await storage.readFreshFormDoc(formMeta.id);
      expect(derived.fields.map((f) => f.columnId), 'fields derived from the columns').toEqual(['item', 'qty']);
    });

    it('S08b_binding_a_form_field_to_a_formula_column_by_hand_is_refused', async () => {
      const { createFormFromDefinition } = await import('../forms/definition.js');
      const id = await quoteTable();
      await expect(
        createFormFromDefinition(storage.fixtureActor(), { space, parentPath: '', title: `Quote form ${stamp}`, tableId: id, fields: [{ columnId: 'total', required: true }] }),
      ).rejects.toThrow();
    });

    it('S08c_an_answer_to_a_formula_field_is_never_accepted_and_then_dropped', async () => {
      const { submitForm } = await import('../forms/submission.js');
      const id = await quoteTable();
      const formMeta = await storage.createFormFromTable(id);
      // Force the binding through the file, as an older form or a hand edit would hold it.
      const form = await storage.readFreshFormDoc(formMeta.id);
      await storage.writeFormDoc(formMeta.id, { ...form, fields: [...form.fields.filter((f) => f.columnId !== 'total'), { columnId: 'total', label: 'Total', required: false, kind: 'formula' as never }] });

      const outcome = await submitForm(await storage.requireEntry(formMeta.id), 'Reader', { item: 'Pens', qty: 2, total: 99 }).then(
        () => 'accepted' as const,
        () => 'rejected' as const,
      );

      const stored = (await storage.readFreshTableDoc(id)).rows;

      // Either the answer is refused and no row appears, or it is kept; accepting it and losing it is the failure.
      if (outcome === 'rejected') expect(stored).toHaveLength(0);
      else expect(JSON.stringify(stored)).toContain('99');
    });
  });
});

// ---------------------------------------------------------------------------
// A: access to other sheets
// ---------------------------------------------------------------------------
