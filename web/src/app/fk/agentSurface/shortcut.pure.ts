// Spike (malleable UI): keyboard shortcuts as data, after ui-sdk's `matchesShortcut`. Pure: no DOM.

/** The fields of a KeyboardEvent the match reads. */
export type KeyLike = Readonly<{ key: string; code: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean }>;

export type Platform = 'mac' | 'other';

/**
 * Whether `event` is `shortcut`: modifiers joined by `+` and one key last, e.g. `mod+z`, `mod+shift+z`,
 * `mod+alt+z`. `mod` is Command on a Mac and Control elsewhere; `ctrl`, `meta`, `alt`, `shift` name one key each.
 * Every modifier not named must be up. A letter matches by `code` (`KeyZ`), so Option and Shift, which change
 * `key`, do not break it; another key matches `key` case-insensitively. A shortcut that does not parse
 * (empty, unknown modifier, no key, a modifier twice) matches nothing.
 */
export const matchesShortcut = (event: KeyLike, shortcut: string, platform: Platform): boolean => {
  const parts = shortcut.toLowerCase().split('+').map(part => part.trim());
  const key = parts.pop();
  const modifiers = { meta: false, ctrl: false, alt: false, shift: false };

  if (!key || ['mod', 'meta', 'ctrl', 'alt', 'shift'].includes(key)) return false;

  for (const part of parts) {
    const modifier = part === 'mod' ? platform === 'mac' ? 'meta' : 'ctrl' : part;

    if (modifier !== 'meta' && modifier !== 'ctrl' && modifier !== 'alt' && modifier !== 'shift') return false;

    if (modifiers[modifier]) return false;
    modifiers[modifier] = true;
  }

  return event.metaKey === modifiers.meta && event.ctrlKey === modifiers.ctrl
    && event.altKey === modifiers.alt && event.shiftKey === modifiers.shift
    && (/^[a-z]$/.test(key) ? event.code === `Key${key.toUpperCase()}` : event.key.toLowerCase() === key);
};
