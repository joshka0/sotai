import type { Key, ReactNode } from 'react';
import { Cell, Column, Row, Table, TableBody, TableHeader } from 'react-aria-components';

export interface DataTableColumn<T> {
  id: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** The column that names each row (a `rowheader`, not a `gridcell`). One per table. */
  isRowHeader?: boolean;
  /** `start` keeps the column in view while the table scrolls sideways. */
  pinned?: 'start';
  /** How the header and the cells line up; `end` suits numbers. */
  align?: 'start' | 'center' | 'end';
  /** Widths in pixels. */
  width?: number;
  minWidth?: number;
  headerClassName?: string;
}

export interface DataTableProps<T> {
  'aria-label': string;
  data: readonly T[];
  columns: readonly DataTableColumn<T>[];
  getRowId: (row: T) => string;
  /** A click on a row, or Enter on a focused row. A cell control that handles its own press should stop the pointer events. */
  onRowAction?: (id: Key) => void;
  verticalAlign?: 'top' | 'middle';
  /** Classes of the table itself, e.g. a minimum width. */
  contentClassName?: string;
  /** Classes of the box that scrolls the table, e.g. a maximum height. */
  scrollContainerClassName?: string;
}

/**
 * A table of records: React Aria's Table, so it is a `grid` whose rows the arrow keys move through, and Enter or a click
 * on a row runs `onRowAction`. The columns describe the headers and how each row's cells render.
 */
export function DataTable<T>({
  'aria-label': ariaLabel,
  data,
  columns,
  getRowId,
  onRowAction,
  verticalAlign = 'middle',
  contentClassName,
  scrollContainerClassName,
}: DataTableProps<T>) {
  const items = data.map((row) => ({ id: getRowId(row), row }));
  const pinned = (column: DataTableColumn<T>) => (column.pinned === 'start' ? 'kit-table__pinned' : '');
  const align = (column: DataTableColumn<T>) => (column.align && column.align !== 'start' ? `kit-table--align-${column.align}` : '');

  return (
    <div className={`kit-table__scroll ${scrollContainerClassName ?? ''}`}>
      <Table
        aria-label={ariaLabel}
        onRowAction={onRowAction}
        className={`kit-table ${verticalAlign === 'top' ? 'kit-table--top' : ''} ${onRowAction ? 'kit-table--actionable' : ''} ${contentClassName ?? ''}`}
      >
        <TableHeader columns={columns}>
          {(column) => (
            <Column
              id={column.id}
              isRowHeader={column.isRowHeader}
              className={`kit-table__header ${pinned(column)} ${align(column)} ${column.headerClassName ?? ''}`}
              style={{ width: column.width, minWidth: column.minWidth ?? column.width }}
            >
              {column.header}
            </Column>
          )}
        </TableHeader>
        <TableBody items={items}>
          {(item) => (
            <Row id={item.id} columns={columns} className="kit-table__row">
              {(column) => <Cell className={`kit-table__cell ${pinned(column)} ${align(column)}`}>{column.cell(item.row)}</Cell>}
            </Row>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
