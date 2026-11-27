export const THEME_MODES = ['light', 'dark', 'system'] as const;

export const CONTENT_WIDTHS = ['narrow', 'wide'] as const;

export type ThemeMode = typeof THEME_MODES[number];

export type ContentWidth = typeof CONTENT_WIDTHS[number];

export type Settings = Readonly<{ theme: ThemeMode; width: ContentWidth }>;

const THEME_KEY = 'sotai:theme';

const WIDTH_KEY = 'sotai:width';

/** A stored value that is not one of the choices is the default: storage is outside input. */
const read = <T extends string>(key: string, choices: readonly T[], initial: T): T => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');

    return choices.find(choice => choice === value) ?? initial;
  } catch {
    return initial;
  }
};

const write = (key: string, value: string): void => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or unavailable: the choice holds for this visit */ }
};

let current: Settings | null = null;

const listeners = new Set<() => void>();

/** The theme and the content width. One object per change, so a subscriber can compare by identity. */
export const getSettings = (): Settings => {
  current ??= { theme: read(THEME_KEY, THEME_MODES, 'system'), width: read(WIDTH_KEY, CONTENT_WIDTHS, 'wide') };

  return current;
};

export const subscribeSettings = (listener: () => void): (() => void) => {
  listeners.add(listener);

  return () => { listeners.delete(listener); };
};

/**
 * Puts the settings on `<html>`, outside any view: 'system' removes `data-theme` so `prefers-color-scheme` rules decide,
 * 'light' and 'dark' set it, and `data-width` is read by `.sotai-markdown`.
 */
export const applySettings = (): void => {
  const { theme, width } = getSettings();
  const root = document.documentElement;

  if (theme === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);
  root.setAttribute('data-width', width);
};

const change = (next: Settings): void => {
  const before = getSettings();

  if (next.theme === before.theme && next.width === before.width) return;
  current = next;

  if (next.theme !== before.theme) write(THEME_KEY, next.theme);

  if (next.width !== before.width) write(WIDTH_KEY, next.width);
  applySettings();

  for (const listener of [...listeners]) listener();
};

export const setTheme = (theme: ThemeMode): void => change({ ...getSettings(), theme });

export const setWidth = (width: ContentWidth): void => change({ ...getSettings(), width });

const NEXT_THEME: Readonly<Record<ThemeMode, ThemeMode>> = { light: 'dark', dark: 'system', system: 'light' };

/** The quick switcher's theme action. It reads the store when it runs, so the Model holds no copy of the theme. */
export const cycleTheme = (): void => setTheme(NEXT_THEME[getSettings().theme]);
