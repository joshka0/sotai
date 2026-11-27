import { type Html } from 'foldkit/html';
import type { TableColumn } from '@shared/contracts';
import { chipClass, colorForValue, isOutOfList } from '../../../tables/colors';
import { type H } from './viewTypes';

/** One value as a chip. A value the column's list does not hold is marked, in a warning style. */
export const chip = (h: H, column: TableColumn, value: string, outOfListLabel: string, content: ReadonlyArray<Html | string> = [value]): Html => {
  const out = isOutOfList(column, value);

  return h.span([
    h.Key(value), h.Class(`inline-flex max-w-full items-center truncate rounded px-1.5 py-0.5 text-xs leading-4 ${out ? 'border border-dashed border-warning bg-warning-muted text-warning' : chipClass(colorForValue(column, value))}`),
    ...(out ? [h.DataAttribute('out-of-list', 'true'), h.Title(outOfListLabel)] : []),
  ], content);
};
