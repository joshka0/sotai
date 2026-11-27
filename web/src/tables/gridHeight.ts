/**
 * The height a person dragged a table's grid to, per table, in this browser only.
 * The React and Foldkit grids both use this. No saved height means the grid fills the page.
 */
/** The grid and its add-row line together: the grid itself keeps at least 120 px. */
export const MIN_GRID_HEIGHT = 156;

export const MAX_GRID_HEIGHT = 4000;

/** One press of an arrow key on the handle. */
export const GRID_HEIGHT_STEP = 24;

const keyOf = (pageId: string) => `sotai.tableGridHeight.${pageId}`;

export const clampGridHeight = (height: number): number =>
  Math.round(Math.min(MAX_GRID_HEIGHT, Math.max(MIN_GRID_HEIGHT, height)));

export function readGridHeight(pageId: string): number | null {
  try {
    const stored = window.localStorage.getItem(keyOf(pageId));

    if (stored === null || stored.trim() === '') return null;
    const height = Number(stored);

    return Number.isFinite(height) ? clampGridHeight(height) : null;
  } catch {
    return null;
  }
}

export function writeGridHeight(pageId: string, height: number | null): void {
  try {
    if (height === null) window.localStorage.removeItem(keyOf(pageId));
    else window.localStorage.setItem(keyOf(pageId), String(clampGridHeight(height)));
  } catch {
    // Without storage the height lasts until the page closes.
  }
}

/** The keys the handle uses. */
export const GRID_HEIGHT_KEYS: ReadonlyArray<string> = ['ArrowDown', 'ArrowUp', 'Enter', 'Escape'];

/** The height after a key press on the handle, or undefined for a key the handle does not use. `null` means fill the page. */
export function gridHeightAfterKey(key: string, current: number): number | null | undefined {
  if (key === 'ArrowDown') return clampGridHeight(current + GRID_HEIGHT_STEP);

  if (key === 'ArrowUp') return clampGridHeight(current - GRID_HEIGHT_STEP);

  if (key === 'Enter' || key === 'Escape') return null;

  return undefined;
}

export const GRID_HANDLE_CLASS = 'group flex h-3 shrink-0 cursor-row-resize touch-none items-center justify-center outline-none focus-visible:bg-surface-muted';

export const GRID_HANDLE_BAR_CLASS = 'h-1 w-10 rounded-full bg-border group-hover:bg-muted group-focus-visible:bg-focus';

/** The line under the last row that adds a row. Both grids leave this much room for it. */
export const ADD_ROW_LINE_PX = 36;

export const ADD_ROW_LINE_CLASS = 'flex shrink-0 items-center gap-2 border-x border-b border-border bg-surface pr-2';

export const ADD_ROW_BUTTON_CLASS = 'flex h-full min-w-0 flex-1 items-center gap-1.5 px-2 text-left text-sm text-muted transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-muted';
