/**
 * Formula columns (ADR 0032). Pure, no IO: the caller passes the clock and the
 * sheets this reader may read. A value is computed on read and never stored,
 * so it cannot outlive a change to the reader's access.
 *
 * The language is the Bases expression language (shared/bases/expr.ts). A bare
 * name is a column id of the same row, and `note.<id>` reaches a column whose id
 * is a reserved word. `sheets.<alias>` is the row list of a referenced table,
 * so `sheets.prices.filter(value.sku == sku).map(value.price).sum()` works with
 * the list methods Bases already has.
 *
 * A cell that cannot be computed holds one of FORMULA_ERRORS as text, the way a
 * spreadsheet shows `#REF!`: every reader, agent and export then sees it too.
 */
import type { TableCellValue, TableColumn, TableRow } from '../contracts.js';
import { BaseBudgetError, BaseUnsupportedError, makeBudget, rowEvaluator, type EvalEnv } from '../bases/evaluate.js';
import { ExprSyntaxError, parseExpr, type Expr } from '../bases/expr.js';
import { fromJson, toText, type BaseRowData, type Value } from '../bases/values.js';
import { cellOutcomes, planColumns, type FormulaError, type PlanColumn } from './formulaOrder.js';

export { FORMULA_ERRORS, isFormulaError, type FormulaError } from './formulaOrder.js';

/** Errors about the read itself, not one row: a table that reads a sheet holding one shows it too. */
const READ_ERRORS: ReadonlySet<unknown> = new Set<FormulaError>(['#CYCLE', '#NO_ACCESS', '#TOO_DEEP', '#BUDGET']);

/** What the caller could get for one referenced table page. */
export type SheetSource =
  | { status: 'ok'; columns: TableColumn[]; rows: TableRow[] }
  | { status: 'loading' }
  | { status: 'no_access' }
  | { status: 'cycle' }
  | { status: 'too_deep' };

export interface FormulaEnv {
  nowMs: number;
  /** Referenced tables by page id. A page id that is absent reads as no access. */
  sheets?: Readonly<Record<string, SheetSource>>;
  /** Evaluation nodes for the whole read, shared with recursive reads of other sheets. */
  budget?: { left: number };
}

const ALLOWED_GLOBALS = new Set(['if', 'now', 'today', 'date', 'duration', 'number', 'list', 'max', 'min']);

const PAGE_METHODS = new Set(['asFile', 'asLink', 'linksTo', 'hasLink', 'hasProperty', 'hasTag', 'inFolder']);

const PAGE_ROOTS = new Set(['file', 'this', 'formula']);

const LOCALS = new Set(['value', 'index', 'acc', 'values']);

interface Analysis {
  columns: Set<string>;
  aliases: Set<string>;
  unsupported: boolean;
}

function analyze(root: Expr): Analysis {
  const found: Analysis = { columns: new Set(), aliases: new Set(), unsupported: false };

  const rootName = (e: Expr, name: string) => {
    if (e.type !== 'ident') return false;

    if (e.name === 'note') found.columns.add(name);
    else if (e.name === 'sheets') found.aliases.add(name);
    else return false;

    return true;
  };

  const walk = (e: Expr): void => {
    switch (e.type) {
      case 'lit':
      case 'regex':
        return;
      case 'ident':
        if (e.name === 'note' || e.name === 'sheets' || PAGE_ROOTS.has(e.name)) found.unsupported = true;
        else if (!LOCALS.has(e.name)) found.columns.add(e.name);

        return;
      case 'member':
        if (!rootName(e.object, e.name)) walk(e.object);

        return;
      case 'index':
        if (e.index.type === 'lit' && typeof e.index.value === 'string' && rootName(e.object, e.index.value)) return;
        walk(e.object);
        walk(e.index);

        return;
      case 'call':
        if (e.callee.type === 'ident') {
          if (!ALLOWED_GLOBALS.has(e.callee.name)) found.unsupported = true;
        } else if (e.callee.type === 'member') {
          if (PAGE_METHODS.has(e.callee.name)) found.unsupported = true;
          walk(e.callee.object);
        } else {
          walk(e.callee);
        }

        e.args.forEach(walk);

        return;
      case 'unary':
        walk(e.arg);

        return;
      case 'binary':
        walk(e.left);
        walk(e.right);

        return;
      case 'list':
        e.items.forEach(walk);

        return;
      case 'object':
        e.entries.forEach((entry) => walk(entry.value));

        return;
    }
  };

  walk(root);

  return found;
}

/** The table pages these expressions name, sorted so a recursive read is repeatable. A declared alias that no expression names is not read. */
export function referencedSheetIds(columns: readonly TableColumn[]): string[] {
  const ids = new Set<string>();

  for (const column of columns) {
    if (column.type !== 'formula' || !column.formula?.trim()) continue;
    let aliases: Set<string>;

    try {
      aliases = analyze(parseExpr(column.formula)).aliases;
    } catch (err) {
      if (err instanceof ExprSyntaxError) continue;
      throw err;
    }

    for (const alias of aliases) {
      const id = column.sheets?.[alias];

      if (id !== undefined) ids.add(id);
    }
  }

  return [...ids].sort();
}

interface CompiledColumn {
  column: TableColumn;
  expr: Expr | null;
  /** Set when every cell of the column holds this error. */
  fixedError: FormulaError | null;
  /** Formula columns of this table that this one reads. */
  formulaDeps: string[];
  /** `sheets`, reached through the evaluator's locals, so it is one object for all rows. */
  locals: Record<string, Value> | undefined;
}

function sheetRows(source: Extract<SheetSource, { status: 'ok' }>): Value {
  const dates = new Set(source.columns.filter((c) => c.type === 'date').map((c) => c.id));

  return source.rows.map((row) => {
    const out: Record<string, Value> = {};

    for (const column of source.columns) out[column.id] = fromJson(row.values[column.id] ?? null, dates.has(column.id));

    return out;
  });
}

function inheritedReadError(source: Extract<SheetSource, { status: 'ok' }>): FormulaError | null {
  const formulaIds = source.columns.filter((c) => c.type === 'formula').map((c) => c.id);

  for (const row of source.rows) {
    for (const id of formulaIds) {
      if (READ_ERRORS.has(row.values[id])) return row.values[id] as FormulaError;
    }
  }

  return null;
}

function compile(columns: readonly TableColumn[], env: FormulaEnv): CompiledColumn[] {
  const known = new Set(columns.map((c) => c.id));
  const formulaIds = new Set(columns.filter((c) => c.type === 'formula').map((c) => c.id));
  const converted = new Map<string, Value>();

  return columns
    .filter((column) => column.type === 'formula')
    .map((column): CompiledColumn => {
      const empty: CompiledColumn = { column, expr: null, fixedError: null, formulaDeps: [], locals: undefined };
      const source = column.formula?.trim();

      if (!source) return empty;
      let expr: Expr;

      try {
        expr = parseExpr(source);
      } catch (err) {
        if (err instanceof ExprSyntaxError) return { ...empty, fixedError: '#ERROR' };
        throw err;
      }

      const found = analyze(expr);
      const formulaDeps = [...found.columns].filter((id) => formulaIds.has(id));
      const base = { ...empty, expr, formulaDeps };

      if (found.unsupported) return { ...base, fixedError: '#UNSUPPORTED' };

      if ([...found.columns].some((id) => !known.has(id))) return { ...base, fixedError: '#REF' };

      const sheets: Record<string, Value> = {};

      for (const alias of found.aliases) {
        const pageId = column.sheets?.[alias];

        if (pageId === undefined) return { ...base, fixedError: '#REF' };
        const sheet = env.sheets?.[pageId];

        if (!sheet || sheet.status === 'no_access') return { ...base, fixedError: '#NO_ACCESS' };

        if (sheet.status === 'cycle') return { ...base, fixedError: '#CYCLE' };

        if (sheet.status === 'too_deep') return { ...base, fixedError: '#TOO_DEEP' };

        if (sheet.status === 'loading') return empty;
        const inherited = inheritedReadError(sheet);

        if (inherited) return { ...base, fixedError: inherited };

        if (!converted.has(pageId)) converted.set(pageId, sheetRows(sheet));
        sheets[alias] = converted.get(pageId)!;
      }

      return { ...base, locals: found.aliases.size > 0 ? { sheets } : undefined };
    });
}

function toCellValue(value: Value): TableCellValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;

  if (typeof value === 'number') return Number.isFinite(value) ? value : '#ERROR';

  if (Array.isArray(value)) return value.map((item) => toText(item));

  return toText(value);
}

function evaluationError(err: unknown): FormulaError {
  if (err instanceof BaseBudgetError) return '#BUDGET';

  if (err instanceof BaseUnsupportedError) return '#UNSUPPORTED';

  return '#ERROR';
}

/** The rows with every formula cell filled in. Without a formula column this returns `rows` itself. */
export function computeFormulaRows(columns: readonly TableColumn[], rows: TableRow[], env: FormulaEnv): TableRow[] {
  if (!columns.some((c) => c.type === 'formula')) return rows;
  const compiled = compile(columns, env);
  const byId = new Map(compiled.map((c) => [c.column.id, c]));
  const plan: PlanColumn[] = planColumns(compiled.map((c) => ({ id: c.column.id, deps: c.formulaDeps, ownError: c.fixedError })));
  const dateKeys = new Set(columns.filter((c) => c.type === 'date').map((c) => c.id));
  const budget = env.budget ?? makeBudget();
  const evalEnv: EvalEnv = { formulas: {}, dateKeys, thisRow: null, lookupFile: () => null, nowMs: env.nowMs, budget };

  return rows.map((row) => {
    const values: Record<string, TableCellValue> = { ...row.values };

    for (const { column } of compiled) values[column.id] = null;

    const outcomes = cellOutcomes<TableCellValue>(plan, (id, computed) => {
      const { expr, formulaDeps, locals } = byId.get(id)!;

      if (!expr) return null;

      for (const dep of formulaDeps) values[dep] = computed.get(dep) ?? null;
      const data: BaseRowData = { id: row.id, path: '', title: '', kind: 'table', size: null, mtime: null, ctime: null, properties: values, tags: [], links: [] };

      try {
        return toCellValue(rowEvaluator(data, evalEnv, locals).evalExpr(expr));
      } catch (err) {
        return evaluationError(err);
      }
    });

    return { id: row.id, values: { ...values, ...Object.fromEntries(outcomes) } };
  });
}
