import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import type { TableCellValue, TableColumn, TableDoc, TableRow } from '@shared/contracts';
import { parseCellText } from '../../../tables/core';
import { makeRowId } from '../../../tables/patch';
import type { TablePatch } from '../../../tables/types';
import { Message } from './message';
import { sessionFor } from './session';

const Opaque = <T>() => Schema.declare((_: unknown): _ is T => true);

/**
 * Writes a confirmed paste as one batch: the new schema when the table had none, the deletion of the old rows on Replace,
 * then the new rows. Row ids are random, so this runs here and `update` stays pure.
 */
export const ApplyPaste = Command.define('ApplyNativeTablePaste', {
  args: {
    key: Schema.String, doc: Opaque<TableDoc>(), columns: Schema.NullOr(Opaque<ReadonlyArray<TableColumn>>()),
    rows: Opaque<ReadonlyArray<ReadonlyArray<string>>>(), mode: Schema.Literals(['append', 'replace']),
  },
  messages: [Message.Completed],
  execute: ({ key, doc, columns: created, rows, mode }) => Effect.sync(() => {
    const patches: Array<TablePatch> = [];
    const columns = created ?? doc.columns;

    if (created) {
      for (const column of doc.columns) patches.push({ kind: 'columns:delete', id: column.id });
      created.forEach((column, index) => patches.push({ kind: 'columns:create', at: index, column: { ...column } }));
    }

    if (mode === 'replace') patches.push({ kind: 'rows:delete', ids: doc.rows.map((row: TableRow) => row.id) });

    const newRows: Array<TableRow> = rows.map(line => {
      const values: Record<string, TableCellValue> = {};
      columns.forEach((column, index) => { values[column.id] = parseCellText(column, line[index] ?? ''); });

      return { id: makeRowId(), values };
    });

    patches.push({ kind: 'rows:create', at: mode === 'replace' ? 0 : doc.rows.length, rows: newRows });
    sessionFor(key)?.apply(patches);

    return Message.Completed();
  }),
});
