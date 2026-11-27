import { useSyncExternalStore } from 'react';
import { DEFAULT_FONT, themeSchema, type InstanceTheme } from '@shared/theme';
import neutral from '../../../themes/sotai/theme.json';

const bundled: InstanceTheme = themeSchema.parse({
  ...neutral,
  logo: new URL('../../../themes/sotai/logo.svg', import.meta.url).href,
  darkLogo: new URL('../../../themes/sotai/logo-dark.svg', import.meta.url).href,
  favicon: new URL('../../../themes/sotai/favicon.svg', import.meta.url).href,
});

let theme = bundled;

const listeners = new Set<() => void>();

const CACHE_KEY = 'sotai:instance-theme';

export function instanceTheme(): InstanceTheme { return theme; }

export function productName(): string { return theme.name; }

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);

  return () => { listeners.delete(listener); };
}

export function useInstanceTheme(): InstanceTheme {
  return useSyncExternalStore(subscribeTheme, instanceTheme, instanceTheme);
}

function applyTheme(next: InstanceTheme): void {
  theme = next;

  for (const mode of ['light', 'dark'] as const) {
    for (const [key, value] of Object.entries(theme[mode])) {
      document.documentElement.style.setProperty(`--theme-${mode}-${key}`, value);
    }
  }

  document.documentElement.style.setProperty('--theme-font', theme.font ? `${JSON.stringify(theme.font.family)},${DEFAULT_FONT}` : DEFAULT_FONT);
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');

  if (icon) { icon.href = theme.favicon; icon.removeAttribute('type'); }

  for (const listener of listeners) listener();
}

export async function initTheme(): Promise<void> {
  let initial = bundled;

  try {
    const cached = localStorage.getItem(CACHE_KEY);

    if (cached) {
      const parsed = themeSchema.safeParse(JSON.parse(cached));

      if (parsed.success) initial = parsed.data;
    }
  } catch { /* A missing or corrupt browser cache must not prevent startup. */ }

  applyTheme(initial);

  try {
    const response = await fetch('/api/theme');

    if (!response.ok) return;
    const data: unknown = await response.json();
    const parsed = themeSchema.safeParse(data);

    if (!parsed.success) return;
    applyTheme(parsed.data);

    try { localStorage.setItem(CACHE_KEY, JSON.stringify(theme)); } catch { /* Storage can be unavailable. */ }
  } catch { /* The app renders its own connection state with the bundled or cached theme. */ }
}
