/** The schema of one data table column (docs/spec-tables.md). */
import { z } from 'zod';

export const tableColumnTypeSchema = z.enum([
  'text', 'longtext', 'number', 'date', 'checkbox',
  'select', 'status', 'user', 'link', 'formula',
]);

/*
 * The palette of options (spec §2.3). It is extended ONLY by adding: every
 * member already sits in the `.table.md` of live tables, so removing or
 * renaming one breaks saved files. The first ten are the original R26 set.
 *
 * The enum is closed on purpose, no arbitrary hex comes in here:
 * web/src/tables/colors.ts has to spell Tailwind classes out LITERALLY (the
 * scanner does not see `bg-${color}-100` and cuts them out of the production
 * build — "chips are colored in dev, grey in production"), and
 * `Record<TableColor, string>` there turns extending the enum without
 * extending the map into a type error.
 */
export const tableColorSchema = z.enum([
  'gray', 'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'none',
  // R26 follow-up: the owner extended the palette — choosing a color became a
  // grid of swatches instead of a list of names, and ten colors are few on it.
  'slate', 'stone', 'rose', 'fuchsia', 'violet', 'indigo', 'sky', 'cyan', 'emerald', 'lime', 'amber',
]);

export const tableOptionSchema = z.object({
  value: z.string().min(1),          // the label; it is also what sits in the cell of the file
  color: tableColorSchema.default('gray'),
  description: z.string().optional(),// shown in the dropdown and in the header tooltip
});

export const tableColumnSchema = z.object({
  id: z.string().regex(/^[a-z0-9_]{1,32}$/),
  name: z.string().min(1),
  type: tableColumnTypeSchema,
  description: z.string().optional(),  // ← the hint in the header (hover)
  width: z.number().int().min(60).max(1200).optional(),
  align: z.enum(['left', 'center', 'right']).optional(),
  multiple: z.boolean().optional(),    // select | user
  allowCreate: z.boolean().optional(), // select: "create from the value"
  precision: z.number().int().min(0).max(6).optional(), // number
  time: z.boolean().optional(),        // date: store the time
  default: z.unknown().optional(),
  options: z.array(tableOptionSchema).optional(), // select | status
  formula: z.string().max(2000).optional(), // formula: the expression; values are computed on read and never stored
  sheets: z.record(z.string().regex(/^[a-z][a-z0-9_]{0,31}$/), z.string().min(1)).optional(), // formula: alias -> table page id
});

/** Column fields that a Yjs column map holds as plain values, in both bindings. */
export const COLUMN_SCALAR_FIELDS = ['name', 'type', 'description', 'width', 'align', 'multiple', 'allowCreate', 'precision', 'time', 'default', 'formula', 'sheets'] as const;
