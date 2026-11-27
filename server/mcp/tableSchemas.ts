import { z } from "zod";
import type { TableColumn, TableRow } from "../../shared/contracts.js";
import { tableColumnSchema, tableColumnTypeSchema, tableFilterRuleSchema, tableOptionSchema } from "../../shared/contracts.js";
import { encodeCell } from "../../shared/tables/index.js";
import { type FormFieldInput } from "../forms/service.js";


/** Compact markdown rendering for sotai_table_query's `format: 'markdown'` — a plain GFM table, easiest for an LLM caller to skim without parsing JSON. */
export function rowsToMarkdown(columns: TableColumn[], rows: TableRow[]): string {
  if (columns.length === 0) return '(no columns)';
  const header = `| ${columns.map((c) => c.name).join(' | ')} |`;
  const sep = `| ${columns.map(() => '---').join(' | ')} |`;
  const body = rows.map((r) => `| ${columns.map((c) => encodeCell(c, r.values[c.id] ?? null).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')).join(' | ')} |`);

  return [header, sep, ...body].join('\n');
}


/**
 * A column definition as the MCP tools take it. The shared `tableColumnSchema` carries no per-field
 * descriptions (the web app never needed them); an agent reading tools/list does, so each field is described
 * here once and reused by sotai_create_page, sotai_table_create and sotai_table_add_column. `id` is separate: optional here.
 */
export const mcpColumnShape = {
  ...tableColumnSchema.omit({ id: true }).shape,
  name: tableColumnSchema.shape.name.describe('Column title'),
  type: tableColumnSchema.shape.type.describe('Column type'),
  description: tableColumnSchema.shape.description.describe('Hint shown in the column header'),
  width: tableColumnSchema.shape.width.describe('Column width in pixels (60-1200)'),
  align: tableColumnSchema.shape.align.describe('Cell text alignment'),
  multiple: tableColumnSchema.shape.multiple.describe('select or user columns: allow several values per cell'),
  allowCreate: tableColumnSchema.shape.allowCreate.describe('select columns: allow a value that is not among the options'),
  precision: tableColumnSchema.shape.precision.describe('number columns: digits after the decimal point (0-6)'),
  time: tableColumnSchema.shape.time.describe('date columns: also store the time of day'),
  default: tableColumnSchema.shape.default.describe('Value a new row gets when it omits this column'),
  options: tableColumnSchema.shape.options.describe('select and status columns: the allowed values, each { value, color?, description? }'),
  formula: tableColumnSchema.shape.formula.describe('formula columns: the expression, using column ids as names, for example `price * qty`. Values are computed on read and cannot be written'),
  sheets: tableColumnSchema.shape.sheets.describe('formula columns: other tables the formula reads, as { alias: tablePageId }. `sheets.<alias>` is then that table\'s row list, for example `sheets.prices.filter(value.sku == sku).map(value.price).sum()`'),
};

export const mcpNewColumnSchema = z.object({ ...mcpColumnShape, id: tableColumnSchema.shape.id.optional().describe('Column id ([a-z0-9_]{1,32}); derived from `name` when omitted') });


export const cellValueSchema = z.union([z.string(), z.number(), z.boolean(), z.array(z.string()), z.null()]);


/**
 * DELIBERATELY NOT `tableViewSchema.shape.filter`/`.shape.sort` (contracts.ts):
 * those carry an embedded `.default(...)` (a view's filter/sort must always
 * have SOME value when parsed as part of a TableView). Wrapping a
 * ZodDefault-bearing schema in `.optional()` for an MCP tool's inputSchema is
 * a trap: an omitted argument still resolves to that default in practice
 * (observed directly — an update WITHOUT `filter` in the request came back
 * validated as filter: {op:'and',rules:[]}, which then incorrectly demanded
 * `limit` even for a plain rowId update). Fresh, default-free schemas here
 * avoid the ambiguity entirely — optional truly means "absent -> undefined".
 */
export const mcpFilterSchema = z.object({ op: z.enum(['and', 'or']).describe('Match all rules (and) or any rule (or)'), rules: z.array(tableFilterRuleSchema).describe('Conditions: { column, operator, value? }') });

export const mcpSortSchema = z.array(z.object({ column: z.string().describe('Column id'), dir: z.enum(['asc', 'desc']).describe('Sort direction') }));


/** A select/status option as a tool takes it: the plain label, or { value, color?, description? }. */
export const mcpOptionSchema = z.union([z.string().min(1), tableOptionSchema]);

export const mcpOptionsSchema = z.array(mcpOptionSchema);

export function toTableOptions(options: z.infer<typeof mcpOptionsSchema> | undefined): TableColumn['options'] {
  return options?.map((o) => (typeof o === 'string' ? { value: o, color: 'gray' as const } : o));
}


/** One field of sotai_create_form / sotai_update_form: an existing column of the paired table (columnId) or a new column. */
export const mcpFormFieldSchema = z.object({
  columnId: z.string().optional().describe('Column of the paired table this field fills (from sotai_read_page form.fields or sotai_table_schema). Omit to add a new column for the field'),
  label: z.string().min(1).optional().describe('The question shown on the form; also the name of a new column. Required for a new field; for an existing column left out = keep the current label'),
  type: tableColumnTypeSchema.optional().describe('New field: text (default), longtext, number, date, checkbox, select, status, user or link. Leave out for an existing column'),
  required: z.boolean().optional().describe('The form cannot be sent without it (default false; for an existing column left out = keep)'),
  help: z.string().optional().describe('Hint under the question (for an existing column left out = keep, "" removes it)'),
  options: mcpOptionsSchema.optional().describe('New select/status field: the choices, as labels or { value, color?, description? }. A status field without them gets the status preset'),
  multiple: z.boolean().optional().describe('New select/user field: allow several values in one answer'),
});

export function toFieldInputs(fields: z.infer<typeof mcpFormFieldSchema>[] | undefined): FormFieldInput[] | undefined {
  return fields?.map((f) => ({ ...f, options: toTableOptions(f.options) }));
}


/** Column ids named in a view that the table does not have — a view tool refuses them rather than saving a view that silently shows nothing. */
export function unknownViewColumns(columns: TableColumn[], ids: string[]): string[] {
  const known = new Set(columns.map((c) => c.id));

  return [...new Set(ids.filter((id) => !known.has(id)))];
}

