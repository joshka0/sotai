import { useInstanceTheme } from '../theme';
import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import { useAppRoute } from './fk/root/RouteContext';
import { useRouteTitle } from './fk/root/metadata';

function readLocalStorage<T>(key: string, initial: T): T {
  try {
    const raw = localStorage.getItem(key);

    return raw === null ? initial : (JSON.parse(raw) as T);
  } catch {
    return initial;
  }
}

/**
 * localStorage-backed state, JSON-serialized. Falls back to `initial` if the
 * stored value is missing/corrupt.
 *
 * Re-reads whenever `key` itself changes, not just on mount: a lazy
 * useState initializer only runs once, but a component using this with a
 * computed key (e.g. `sotai:expanded:${space}` in PageTree) can stay
 * mounted across a change in that key — the Shell stays mounted across a
 * space switch — and without this the value would stay stuck on whichever key
 * was active when the component first mounted.
 */
export function useLocalStorage<T>(key: string, initial: T): [T, (value: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => readLocalStorage(key, initial));

  useEffect(() => {
    setValue(readLocalStorage(key, initial));
    // `initial` deliberately excluded: callers typically pass a fresh
    // literal (e.g. `[]`) each render, which would otherwise re-run this
    // (harmlessly, but pointlessly) on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const setAndStore = (next: T | ((prev: T) => T)) => {
    setValue((prev) => {
      const resolved = typeof next === 'function' ? (next as (prev: T) => T)(prev) : next;

      try {
        localStorage.setItem(key, JSON.stringify(resolved));
      } catch {
        // Storage full/unavailable (private mode, quota) — state still updates in-memory.
      }

      return resolved;
    });
  };

  return [value, setAndStore];
}

/** Debounces a fast-changing value; the returned value only updates `delayMs` after the last change. */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);

    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

/** Set the active application's title through the root. */
export function useDocumentTitle(title: string | undefined) {
  const { name } = useInstanceTheme();
  useRouteTitle(title ? `${title} · ${name}` : name);
}

/** The page selected by the root route, when a page route is active. */
export function useActivePageId(): string | undefined {
  const route = useAppRoute();

  return route?._tag === 'Page' ? route.id : undefined;
}

/** The selected synthetic folder path, when a folder route is active. */
export function useActiveFolderPath(): string | undefined {
  const route = useAppRoute();

  return route?._tag === 'Folder' ? route.path : undefined;
}

/**
 * Fires `onOutside` on any pointerdown outside every ref in `refs` (e.g.
 * closing a popover). `refs` only needs to be stable in *contents*, not
 * identity — `.current` is read live when the event fires, not captured up
 * front, so passing a fresh array literal each render is fine.
 */
export function useOutsideClick(refs: Array<RefObject<HTMLElement | null>>, onOutside: () => void) {
  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;

      if (refs.some((ref) => ref.current?.contains(target))) return;
      onOutside();
    }

    document.addEventListener('pointerdown', handlePointerDown, true);

    return () => document.removeEventListener('pointerdown', handlePointerDown, true);
    // Deliberately excludes `refs`: see docblock above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onOutside]);
}
