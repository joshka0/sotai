import type { TableColumn, TableView } from '@shared/contracts';
import { columnBasis } from '../../../tables/viewColumns';

export const GUTTER_PX = 34;

export const HEADER_PX = 36;

/** The room after the last header for the add-column button. */
export const ADD_COLUMN_PX = 120;

export const FROZEN_MIN_VIEWPORT_PX = 768;

const OVERSCAN_ROWS = 6;

const OVERSCAN_PX = 200;

export type ColumnBox = Readonly<{ column: TableColumn; left: number; width: number; frozen: boolean }>;

export type Layout = Readonly<{ boxes: ReadonlyArray<ColumnBox>; width: number; frozenWidth: number }>;

export const layoutColumns = (columns: ReadonlyArray<TableColumn>, view: TableView, viewportWidth: number): Layout => {
  const frozenCount = viewportWidth >= FROZEN_MIN_VIEWPORT_PX ? view.frozen ?? 0 : 0;
  let left = GUTTER_PX;
  let frozenWidth = GUTTER_PX;

  const boxes = columns.map((column, index): ColumnBox => {
    const width = columnBasis(column, view);
    const box = { column, left, width, frozen: index < frozenCount };
    left += width;

    if (box.frozen) frozenWidth += width;

    return box;
  });

  return { boxes, width: left, frozenWidth };
};

/** Half-open range of the rows to render. */
export const rowWindow = (scrollTop: number, viewportHeight: number, rowHeight: number, count: number): readonly [number, number] => {
  const first = Math.floor(Math.max(0, scrollTop) / rowHeight);
  const last = Math.ceil((Math.max(0, scrollTop) + Math.max(0, viewportHeight - HEADER_PX)) / rowHeight);

  return [Math.max(0, first - OVERSCAN_ROWS), Math.min(count, last + OVERSCAN_ROWS)];
};

export const columnInWindow = (box: ColumnBox, scrollLeft: number, viewportWidth: number): boolean =>
  box.frozen || (box.left + box.width >= scrollLeft - OVERSCAN_PX && box.left <= scrollLeft + viewportWidth + OVERSCAN_PX);

/** The scroll position that brings one cell fully into view, clear of the sticky header and frozen columns. */
export const scrollToCell = (
  position: Readonly<{ scrollTop: number; scrollLeft: number; viewportWidth: number; viewportHeight: number }>,
  rowIndex: number, rowHeight: number, box: ColumnBox | undefined, frozenWidth: number,
): Readonly<{ top: number; left: number }> => {
  const bodyHeight = position.viewportHeight - HEADER_PX;
  const rowTop = rowIndex * rowHeight;

  const top = rowTop < position.scrollTop ? rowTop
    : rowTop + rowHeight > position.scrollTop + bodyHeight ? rowTop + rowHeight - bodyHeight : position.scrollTop;

  if (!box || box.frozen) return { top: Math.max(0, top), left: position.scrollLeft };

  const left = box.left - frozenWidth < position.scrollLeft ? box.left - frozenWidth
    : box.left + box.width > position.scrollLeft + position.viewportWidth ? box.left + box.width - position.viewportWidth : position.scrollLeft;

  return { top: Math.max(0, top), left: Math.max(0, left) };
};
