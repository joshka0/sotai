import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { applySettings, getSettings, setTheme, setWidth, subscribeSettings, type ContentWidth, type ThemeMode } from './settingsStore';

export type { ContentWidth, ThemeMode };

interface SettingsContextValue {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  width: ContentWidth;
  setWidth: (width: ContentWidth) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

/**
 * Shares the settings with every React consumer (user menu, quick switcher's theme action, the markdown/editor
 * content root). The settings live in `settingsStore`, so the native Settings dialog changes them without React and
 * every consumer re-renders in lockstep. The store puts them on <html> (see `applySettings`) when they change; this
 * provider puts them there once, when the app starts.
 *
 * Known gap (see report): web/src/editor/editor.css and web/src/diagrams/colorScheme.ts each own their *own*
 * dark-mode detection (prefers-color-scheme media queries and window.matchMedia respectively) and don't read this
 * attribute — an explicit light/dark choice re-themes the shell and the markdown reading content, but not the
 * editor's own chrome or mermaid/excalidraw, which keep following the OS setting. Width does not reach the editor's
 * source/live CodeMirror surface, which hardcodes its own measure (--sotai-ed-measure: 72ch in editor.css).
 */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const settings = useSyncExternalStore(subscribeSettings, getSettings);
  useEffect(applySettings, []);
  const value = useMemo(() => ({ ...settings, setTheme, setWidth }), [settings]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);

  if (!ctx) throw new Error('useSettings must be used within <SettingsProvider>');

  return ctx;
}
