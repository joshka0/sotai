// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { readCollapsed, readWidth, saveCollapsed, saveWidth } from './storage';

afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

test.each([[null, 280], ['null', 280], ['"320"', 280], ['true', 280], ['{}', 280], ['bad JSON', 280], ['1e400', 280], ['-999', 220], ['999', 520], ['220', 220], ['520', 520], ['316', 316]] as const)(
  'S3B-33/34 stored width %s restores %s px', (stored, expected) => {
    if (stored !== null) localStorage.setItem('sotai:sidebar-width', stored);
    expect(readWidth()).toBe(expected);
  });

test.each([[null, false], ['true', true], ['false', false], ['"true"', false], ['123', false], ['{}', false], ['broken', false]] as const)(
  'S3B-23/24/32 stored collapse %s restores %s without a persisted drawer', (stored, expected) => {
    if (stored !== null) localStorage.setItem('sotai:sidebar-collapsed', stored);
    expect(readCollapsed()).toBe(expected);
  });

test('S3B-23/33 saved collapse and width restore exact values across a fresh read', () => {
  saveCollapsed(true); saveWidth(412);
  expect(localStorage.getItem('sotai:sidebar-collapsed')).toBe('true'); expect(localStorage.getItem('sotai:sidebar-width')).toBe('412');
  expect(readCollapsed()).toBe(true); expect(readWidth()).toBe(412);
  saveCollapsed(false); expect(readCollapsed()).toBe(false);
});

test('S3B-32/43 blocked reads use safe defaults and blocked writes do not throw', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('Storage denied', 'SecurityError'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Storage denied', 'SecurityError'); });
  expect(readCollapsed()).toBe(false); expect(readWidth()).toBe(280);
  expect(() => saveCollapsed(true)).not.toThrow(); expect(() => saveWidth(380)).not.toThrow();
});
