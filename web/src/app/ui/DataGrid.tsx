import type { CSSProperties, Key, ReactNode } from 'react';
import { Cell, Column, Row, Table, TableBody, TableHeader } from 'react-aria-components';

export interface DataGridColumn<T> {
  /** Unique among the grid's columns. */
  id: string;
  /** The column header's content; it names the column, so give an icon-only or empty column an `sr-only` text. */
  header: ReactNode;
  /** The cell of this column for one row. */
  cell: (row: T) => ReactNode;
  /** The cells of this column name their row (`rowheader`); give exactly one column this. */
  isRowHeader?: boolean;
  /** `start` keeps the column in view while the grid scrolls sideways. */
  pinned?: 'start';
  /** In pixels. */
  width?: number;
  /** In pixels. */
  minWidth?: number;
  /** Horizontal alignment of the header and the cells. */
  align?: 'start' | 'center' | 'end';
  /** Classes for the header cell, e.g. `sticky top-0` for a header row that stays in view. */
  headerClassName?: string;
  /** Classes for every body cell of the column. */
  className?: string;
}

export interface DataGridProps<T> {
  /** The grid's accessible name. */
  'aria-label': string;
  data: readonly T[];
  columns: readonly DataGridColumn<T>[];
  getRowId: (row: T) => string;
  /** Makes each row act as one control: a click or Enter on the row calls this with its id. */
  onRowAction?: (id: Key) => void;
  /** Vertical alignment of the body cells. */
  verticalAlign?: 'top' | 'middle';
  /** Classes for the table itself, e.g. `min-w-[960px]`. */
  contentClassName?: string;
  /** Classes for the element that scrolls, e.g. `max-h-[70vh] overflow-auto`. */
  scrollContainerClassName?: string;
}

const ALIGN = { start: 'text-start', center: 'text-center', end: 'text-end' } as const;

function sizeOf<T>(column: DataGridColumn<T>): CSSProperties {
  return { width: column.width, minWidth: column.minWidth };
}

function classes(...names: (string | false | undefined)[]) {
  return names.filter(Boolean).join(' ');
}

/**
 * A read-only data grid: React Aria's Table (`grid` with `columnheader`, `rowheader` and `gridcell`), so the arrow
 * keys move between cells and rows. Columns can be sized, aligned and pinned to the start; the header row sticks
 * when a column's `headerClassName` says so. Controls inside cells (links, selects) keep working.
 */
export function DataGrid<T>({ 'aria-label': ariaLabel, data, columns, getRowId, onRowAction, verticalAlign = 'middle', contentClassName, scrollContainerClassName }: DataGridProps<T>) {
  return (
    <div className={classes('kit-data-grid', scrollContainerClassName)}>
      <Table aria-label={ariaLabel} onRowAction={onRowAction} className={classes('kit-data-grid__table', contentClassName)}>
        <TableHeader className="kit-data-grid__head">
          {columns.map((column) => (
            <Column
              key={column.id}
              id={column.id}
              isRowHeader={column.isRowHeader}
              style={sizeOf(column)}
              className={classes('kit-data-grid__column', ALIGN[column.align ?? 'start'], column.pinned === 'start' && 'kit-data-grid__pinned', column.headerClassName)}
            >
              {column.header}
            </Column>
          ))}
        </TableHeader>
        <TableBody>
          {data.map((row) => {
            const id = getRowId(row);

            return (
              <Row key={id} id={id} className={classes('kit-data-grid__row', onRowAction && 'kit-data-grid__row--action')}>
                {columns.map((column) => (
                  <Cell
                    key={column.id}
                    style={sizeOf(column)}
                    className={classes(
                      'kit-data-grid__cell',
                      ALIGN[column.align ?? 'start'],
                      verticalAlign === 'top' ? 'align-top' : 'align-middle',
                      column.pinned === 'start' && 'kit-data-grid__pinned',
                      column.className,
                    )}
                  >
                    {column.cell(row)}
                  </Cell>
                ))}
              </Row>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
