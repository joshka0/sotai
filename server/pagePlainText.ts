/**
 * FTS content of a table page (spec §11): the denormalized "column name: value" text of every row plus the
 * free prose above and below the table (`head` includes the H1); and of a form: its title, description and
 * field labels. server/tables/service.ts's direct write path recomputes the same text after a mutation.
 */
import type { FormDoc, TableDoc } from '../shared/contracts.js';
import { encodeCell } from '../shared/tables/index.js';

export function tableDocToPlainText(doc: TableDoc): string {
  const rowLines = doc.rows
    .map((row) => doc.columns.map((col) => `${col.name}: ${encodeCell(col, row.values[col.id] ?? null)}`).join(', '))
    .filter((line) => line.replace(/[,:\s]/g, '').length > 0);

  return [doc.head, rowLines.join('\n'), doc.tail].filter((s) => s && s.trim().length > 0).join('\n\n');
}


export function formDocToPlainText(doc: FormDoc): string {
  const fieldLines = doc.fields.map((f) => [f.label, f.help].filter(Boolean).join(': ')).filter((s) => s.trim().length > 0);

  return [doc.title, doc.description ?? '', fieldLines.join('\n')].filter((s) => s.trim().length > 0).join('\n\n');
}
