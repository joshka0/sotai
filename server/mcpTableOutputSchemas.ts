/**
 * `outputSchema` of the sotai_table_* tools that answer with columns, rows or views (see mcpOutputSchemas.ts for
 * the rules every output schema follows: loose objects, optional where a code path may leave a key out).
 * sotai_table_list and sotai_table_create answer with page metadata and stay in mcpOutputSchemas.ts.
 */
import { z } from 'zod';

const columnOutput = z.looseObject({
  id: z.string().describe('Column id — what the sotai_table_* tools take as a key'),
  name: z.string().describe('Column title'),
  type: z.string().describe('Column type (text, number, select, status, date, checkbox, ...)'),
  description: z.string().optional().describe('Hint shown in the column header'),
  options: z.array(z.looseObject({})).optional().describe('Allowed values of a select or status column'),
});

const cellValueOutput = z.union([z.string(), z.number(), z.boolean(), z.array(z.string()), z.null()]);

const rowOutput = z.looseObject({
  id: z.string().describe('Row id'),
  values: z.record(z.string(), cellValueOutput).describe('Cell values keyed by column id'),
});

export const tableOutputSchemas = {
  sotai_table_schema: {
    meta: z.looseObject({}).describe('Table metadata, including whether rows carry ids (rowIds mode)'),
    columns: z.array(columnOutput).describe('Columns in display order'),
    views: z.array(z.looseObject({})).describe('Saved views with their filter and sort'),
    rowCount: z.number().describe('Number of rows in the table'),
  },
  sotai_table_query: {
    rows: z.array(rowOutput).optional().describe('Matching rows (format "json")'),
    columns: z.array(columnOutput).optional().describe('Columns of the table (format "json")'),
    markdown: z.string().optional().describe('Matching rows as a GFM table (format "markdown")'),
    total: z.number().describe('Rows matching the query before limit/offset'),
  },
  sotai_table_insert: {
    rows: z.array(rowOutput).describe('The rows that were added, with their new ids'),
    rowCountWarning: z.string().optional().describe('Set when the table is getting large'),
  },
  sotai_table_update: {
    id: z.string().optional().describe('Id of the updated row (update by rowId)'),
    values: z.record(z.string(), cellValueOutput).optional().describe('The row after the update (update by rowId)'),
    affected: z.number().optional().describe('Rows changed (update by filter)'),
  },
  sotai_table_delete: { affected: z.number().describe('Rows deleted') },
  sotai_table_add_column: columnOutput.shape,
  sotai_table_update_column: {
    column: columnOutput.describe('The column after the change'),
    converted: z.number().describe('Values converted to the new type'),
    cleared: z.number().describe('Values that could not be converted and were cleared'),
  },
  sotai_table_delete_column: { deleted: z.string().describe('Id of the deleted column') },
  sotai_table_save_view: {
    created: z.boolean().describe('True when a new view was added'),
    view: z.looseObject({ id: z.string().describe('View id'), name: z.string() }).describe('The view after the call: filter, sort, columns (hidden, order), frozen, rowHeight'),
  },
  sotai_table_delete_view: { deleted: z.string().describe('Id of the deleted view') },
} as const;
