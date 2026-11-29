import type { TableColumn, TableView } from '@shared/contracts';

/** Default width per type when neither the column nor the view pins one. */
export function columnBasis(column: TableColumn, view: TableView): number {
  const fromView = view.columns.width[column.id];

  if (typeof fromView === 'number') return fromView;

  if (typeof column.width === 'number') return column.width;

  if (column.type === 'checkbox') return 80;

  if (column.type === 'number') return 110;

  if (column.type === 'date') return 130;

  if (column.type === 'longtext') return 240;

  return 160;
}

/**
 * The columns actually shown, in the view's order, minus the hidden ones.
 * Order comes from the view; anything the view's `order` doesn't mention
 * keeps its schema position at the end — so adding a column to the schema
 * makes it appear rather than vanish (spec §5: order is optional).
 */
export function visibleColumns(columns: TableColumn[], view: TableView): TableColumn[] {
  const hidden = new Set(view.columns.hidden);
  const shown = columns.filter((column) => !hidden.has(column.id));
  const order = view.columns.order;

  if (order.length === 0) return shown;
  const byId = new Map(shown.map((column) => [column.id, column]));
  const ordered = order.map((id) => byId.get(id)).filter((column): column is TableColumn => Boolean(column));
  const rest = shown.filter((column) => !order.includes(column.id));

  return [...ordered, ...rest];
}
