import { makeEmptyRow } from '../../../tables/patch';
import { type CellRect, clearRange, rangeText } from '../grid/cells';
import { CreateRows, FocusGrid, WriteClipboard } from './command';
import { openEditor } from './columnEditor';
import { updateView } from './draft';
import { ReadClipboard } from './fileCommand';
import { gridId } from './ids';
import { type Model, type TableMenu, columnIndex, rowIndex, selectionRect, sortActive } from './model';
import { type Result, applied, chain } from './result';

export type MenuItemId = 'copy' | 'cut' | 'paste' | 'insertBelow' | 'duplicate' | 'delete' | 'configure' | 'hide';

export type MenuEntry = MenuItemId | 'separator';

const CLIPBOARD: ReadonlyArray<MenuEntry> = ['copy', 'cut', 'paste'];

const ROWS: ReadonlyArray<MenuEntry> = ['insertBelow', 'duplicate', 'delete'];

/** What the menu offers. A table with a sort gets no row insert, duplicate or delete. A header offers column entries, a gutter or the add cell none. */
export const menuEntries = (model: Model, menu: TableMenu): ReadonlyArray<MenuEntry> => {
  const rows = sortActive(model) ? [] : ROWS;

  if (menu.target === 'head') return [...CLIPBOARD, 'separator', 'configure', 'hide'];

  if (menu.target === 'cell') return [...CLIPBOARD, ...rows, 'separator', 'hide'];

  return [...CLIPBOARD, ...rows];
};

export const actionable = (entries: ReadonlyArray<MenuEntry>): ReadonlyArray<MenuItemId> =>
  entries.filter((entry): entry is MenuItemId => entry !== 'separator');

/** The rows an action acts on: the selected block when the click is inside it, otherwise the clicked row. */
export const menuRows = (model: Model, menu: TableMenu): Readonly<{ from: number; to: number }> | null => {
  const clicked = menu.rowId === null ? -1 : rowIndex(model.rows, menu.rowId);
  const rect = selectionRect(model);

  if (rect && (clicked < 0 || (clicked >= rect.top && clicked <= rect.bottom))) return { from: rect.top, to: rect.bottom };

  return clicked >= 0 ? { from: clicked, to: clicked } : null;
};

export const openedTableMenu = (model: Model, menu: Omit<TableMenu, 'active'>): Result => {
  if (!model.canEdit || !model.doc) return { model };
  const rect = selectionRect(model);
  const clicked = menu.rowId === null ? -1 : rowIndex(model.rows, menu.rowId);

  const inside =
    rect !== null &&
    clicked >= rect.top &&
    clicked <= rect.bottom &&
    (menu.target === 'gutter' || (menu.colId !== null && columnIndex(model, menu.colId) >= rect.left && columnIndex(model, menu.colId) <= rect.right));

  const focusCell =
    menu.target === 'cell' && menu.rowId !== null && menu.colId !== null
      ? { rowId: menu.rowId, colId: menu.colId }
      : menu.target === 'gutter' && menu.rowId !== null && model.columns[0]
        ? { rowId: menu.rowId, colId: model.columns[0].id }
        : null;

  const placed: Model = focusCell && !inside ? { ...model, active: focusCell, range: null, edit: null } : model;

  return { model: { ...placed, panel: null, menu: { ...menu, active: -1 } } };
};

export const closedTableMenu = (model: Model, restoreFocus: boolean): Result =>
  model.menu === null ? { model } : { model: { ...model, menu: null }, commands: restoreFocus ? [FocusGrid({ id: gridId(model) })] : [] };

const rectOf = (model: Model): CellRect | null => selectionRect(model);

const run = (model: Model, menu: TableMenu, item: MenuItemId): Result => {
  const doc = model.doc;
  const rows = menuRows(model, menu);
  const column = model.doc?.columns.find((candidate) => candidate.id === menu.colId);
  const rect = rectOf(model);

  if (item === 'copy') return rect ? { model, commands: [WriteClipboard({ text: rangeText(model.rows, model.columns, rect) })] } : { model };

  if (item === 'cut') {
    if (!rect) return { model };
    const cleared = applied(model, [...clearRange(model.rows, model.columns, rect)]);

    return { model: cleared.model, commands: [WriteClipboard({ text: rangeText(model.rows, model.columns, rect) }), ...(cleared.commands ?? [])] };
  }

  if (item === 'paste') return { model, commands: [ReadClipboard()] };

  if (item === 'hide')
    return column && model.view ? updateView(model, { columns: { ...model.view.columns, hidden: [...model.view.columns.hidden, column.id] } }) : { model };

  if (item === 'configure') return column ? openEditor(model, column) : { model };

  if (!doc || !rows) return { model };
  const chosen = model.rows.slice(rows.from, rows.to + 1);
  const last = chosen[chosen.length - 1];
  const after = last ? doc.rows.findIndex((row) => row.id === last.id) + 1 : doc.rows.length;

  if (item === 'insertBelow') return { model, commands: [CreateRows({ key: model.key, at: after, rows: [makeEmptyRow(doc, '').values] })] };

  if (item === 'duplicate') return { model, commands: [CreateRows({ key: model.key, at: after, rows: chosen.map((row) => ({ ...row.values })) })] };

  return applied(model, [{ kind: 'rows:delete', ids: chosen.map((row) => row.id) }]);
};

/** Runs the item once and closes the menu. */
export const pickedMenuItem = (model: Model, item: string): Result => {
  const menu = model.menu;

  if (!menu || !model.canEdit || !actionable(menuEntries(model, menu)).some((entry) => entry === item)) return { model };

  return chain(closedTableMenu(model, true), (next) => run(next, menu, item as MenuItemId));
};

/** Down goes to the first item, Up to the last, Home and End to the ends, a letter to an item by its first letter. Enter and Space pick. */
export const pressedMenuKey = (model: Model, key: string): Result => {
  const menu = model.menu;

  if (!menu) return { model };
  const items = actionable(menuEntries(model, menu));
  const move = (active: number): Result => ({ model: { ...model, menu: { ...menu, active } } });

  if (key === 'Escape') return closedTableMenu(model, true);

  if (key === 'ArrowDown') return move(menu.active < 0 ? 0 : (menu.active + 1) % items.length);

  if (key === 'ArrowUp') return move(menu.active < 0 ? items.length - 1 : (menu.active - 1 + items.length) % items.length);

  if (key === 'Home') return move(0);

  if (key === 'End') return move(items.length - 1);

  if (key.startsWith('jump:')) {
    const index = Number(key.slice(5));

    return index >= 0 && index < items.length ? move(index) : { model };
  }

  const chosen = items[menu.active];

  return (key === 'Enter' || key === ' ') && chosen ? pickedMenuItem(model, chosen) : { model };
};
