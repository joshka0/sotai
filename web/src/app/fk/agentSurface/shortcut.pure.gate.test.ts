// Gate tests for `matchesShortcut`, written from the failure list (K1–K4), not from the implementation.
import { describe, expect, it } from 'vitest';
import { type KeyLike, matchesShortcut } from './shortcut.pure';

const key = (over: Partial<KeyLike> = {}): KeyLike =>
  ({ key: 'z', code: 'KeyZ', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...over });

describe('shortcut gate', () => {
  it('K1: mod+z is Command on a Mac and Control elsewhere, never the other way round', () => {
    expect(matchesShortcut(key({ metaKey: true }), 'mod+z', 'mac')).toBe(true);
    expect(matchesShortcut(key({ ctrlKey: true }), 'mod+z', 'other')).toBe(true);
    expect(matchesShortcut(key({ ctrlKey: true }), 'mod+z', 'mac')).toBe(false);
    expect(matchesShortcut(key({ metaKey: true }), 'mod+z', 'other')).toBe(false);
  });

  it('K2: mod+z does not match with Shift or Alt down, and mod+shift+z needs Shift', () => {
    expect(matchesShortcut(key({ metaKey: true, shiftKey: true, key: 'Z' }), 'mod+z', 'mac')).toBe(false);
    expect(matchesShortcut(key({ metaKey: true, altKey: true, key: 'Ω' }), 'mod+z', 'mac')).toBe(false);
    expect(matchesShortcut(key({ ctrlKey: true, metaKey: true }), 'mod+z', 'mac')).toBe(false);
    expect(matchesShortcut(key({ metaKey: true, shiftKey: true, key: 'Z' }), 'mod+shift+z', 'mac')).toBe(true);
    expect(matchesShortcut(key({ metaKey: true }), 'mod+shift+z', 'mac')).toBe(false);
    expect(matchesShortcut(key({ ctrlKey: true, shiftKey: true, key: 'Z' }), 'mod+shift+z', 'other')).toBe(true);
  });

  it('K3: mod+alt+z matches on a Mac although Option changes key (letters match by code)', () => {
    expect(matchesShortcut(key({ metaKey: true, altKey: true, key: 'Ω' }), 'mod+alt+z', 'mac')).toBe(true);
    // The code decides: a layout that puts another letter on KeyZ does not match by `key` alone.
    expect(matchesShortcut(key({ metaKey: true, key: 'z', code: 'KeyY' }), 'mod+z', 'mac')).toBe(false);
  });

  it('K4: a malformed shortcut matches nothing', () => {
    const events = [key(), key({ metaKey: true }), key({ ctrlKey: true }), key({ metaKey: true, ctrlKey: true, altKey: true, shiftKey: true }),
      key({ key: '+', code: 'Equal', shiftKey: true }), key({ key: '', code: '' })];

    for (const shortcut of ['', 'mod+', 'hyper+z', 'mod+mod+z', '+', 'mod', 'shift+shift+z'])
      for (const platform of ['mac', 'other'] as const)
        for (const event of events) expect(matchesShortcut(event, shortcut, platform), `${shortcut} on ${platform}`).toBe(false);
  });
});
