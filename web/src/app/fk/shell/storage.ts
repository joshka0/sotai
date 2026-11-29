import { SIDEBAR_DEFAULT_WIDTH, SIDEBAR_WIDTH_KEY, clampSidebarWidth } from '../../sidebar/sidebarWidth';

const COLLAPSED_KEY = 'sotai:sidebar-collapsed';

export function readCollapsed(): boolean {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? 'false');

    return typeof value === 'boolean' ? value : false;
  } catch {
    return false;
  }
}

export function saveCollapsed(collapsed: boolean): void {
  try { localStorage.setItem(COLLAPSED_KEY, JSON.stringify(collapsed)); } catch { /* storage unavailable */ }
}

export function readWidth(): number {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(SIDEBAR_WIDTH_KEY) ?? 'null');

    return typeof value === 'number' ? clampSidebarWidth(value) : SIDEBAR_DEFAULT_WIDTH;
  } catch {
    return SIDEBAR_DEFAULT_WIDTH;
  }
}

export function saveWidth(width: number): void {
  try { localStorage.setItem(SIDEBAR_WIDTH_KEY, JSON.stringify(width)); } catch { /* storage unavailable */ }
}
