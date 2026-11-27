// @vitest-environment jsdom
/**
 * The saved table grid height: what a stored value turns into, what is written, and what a key press asks for.
 * Failure list: docs/tables/grid-height-failure-list.md (H01 to H05, H18 to H20).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clampGridHeight,
  GRID_HEIGHT_STEP,
  gridHeightAfterKey,
  MAX_GRID_HEIGHT,
  MIN_GRID_HEIGHT,
  readGridHeight,
  writeGridHeight,
} from './gridHeight';

const TABLE_A = 'a3f1c2d4-0b7e-4c1a-9a55-6d2f8e0b1c11';

const TABLE_B = 'b9e07a12-5c3d-4f88-8d10-2a4c7f6e3b22';

const storageKey = (pageId: string) => `sotai.tableGridHeight.${pageId}`;

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('saved grid height', () => {
  it('H01: a height saved for one table does not change another table', () => {
    writeGridHeight(TABLE_A, 480);
    expect(readGridHeight(TABLE_B)).toBeNull();

    writeGridHeight(TABLE_B, 900);
    expect(readGridHeight(TABLE_A)).toBe(480);
    expect(readGridHeight(TABLE_B)).toBe(900);

    writeGridHeight(TABLE_B, null);
    expect(readGridHeight(TABLE_A)).toBe(480);
  });

  it.each(['abc', '', '   ', 'NaN', 'Infinity', '-Infinity', '12px'])(
    'H02: the stored value %j gives no height, so the grid fills the page',
    (stored) => {
      window.localStorage.setItem(storageKey(TABLE_A), stored);
      expect(readGridHeight(TABLE_A)).toBeNull();
    },
  );

  it('H02: a table with nothing stored gives no height', () => {
    expect(readGridHeight(TABLE_A)).toBeNull();
  });

  it.each([
    ['0', MIN_GRID_HEIGHT],
    ['-300', MIN_GRID_HEIGHT],
    [String(MIN_GRID_HEIGHT - 1), MIN_GRID_HEIGHT],
    [String(MIN_GRID_HEIGHT), MIN_GRID_HEIGHT],
    ['4000', 4000],
    ['4001', MAX_GRID_HEIGHT],
    ['99999', MAX_GRID_HEIGHT],
    ['480.4', 480],
  ])('H03: the stored value %s is read as %i', (stored, expected) => {
    window.localStorage.setItem(storageKey(TABLE_A), stored);
    expect(readGridHeight(TABLE_A)).toBe(expected);
  });

  it('H03: a height outside the range is stored clamped', () => {
    writeGridHeight(TABLE_A, 10);
    expect(window.localStorage.getItem(storageKey(TABLE_A))).toBe(String(MIN_GRID_HEIGHT));

    writeGridHeight(TABLE_B, 123456);
    expect(window.localStorage.getItem(storageKey(TABLE_B))).toBe(String(MAX_GRID_HEIGHT));
  });

  it('H04: a browser that blocks storage does not make read or write throw', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Access is denied', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('Access is denied', 'SecurityError');
    });

    expect(readGridHeight(TABLE_A)).toBeNull();
    expect(() => writeGridHeight(TABLE_A, 500)).not.toThrow();
    expect(() => writeGridHeight(TABLE_A, null)).not.toThrow();
  });

  it('H05: a reset leaves no stored value behind', () => {
    writeGridHeight(TABLE_A, 640);
    expect(window.localStorage.getItem(storageKey(TABLE_A))).toBe('640');

    writeGridHeight(TABLE_A, null);

    expect(window.localStorage.getItem(storageKey(TABLE_A))).toBeNull();
    expect(readGridHeight(TABLE_A)).toBeNull();
  });
});

describe('clampGridHeight', () => {
  it('H03: holds a height inside the range and rounds it to whole pixels', () => {
    expect(clampGridHeight(MIN_GRID_HEIGHT - 1)).toBe(MIN_GRID_HEIGHT);
    expect(clampGridHeight(MAX_GRID_HEIGHT + 1)).toBe(MAX_GRID_HEIGHT);
    expect(clampGridHeight(333.6)).toBe(334);
  });
});

describe('gridHeightAfterKey', () => {
  it('H18: arrow keys move the height by one step', () => {
    expect(gridHeightAfterKey('ArrowDown', 300)).toBe(300 + GRID_HEIGHT_STEP);
    expect(gridHeightAfterKey('ArrowUp', 300)).toBe(300 - GRID_HEIGHT_STEP);
  });

  it('H18: arrow keys never pass the limits', () => {
    expect(gridHeightAfterKey('ArrowUp', MIN_GRID_HEIGHT)).toBe(MIN_GRID_HEIGHT);
    expect(gridHeightAfterKey('ArrowUp', MIN_GRID_HEIGHT + 5)).toBe(MIN_GRID_HEIGHT);
    expect(gridHeightAfterKey('ArrowDown', MAX_GRID_HEIGHT)).toBe(MAX_GRID_HEIGHT);
    expect(gridHeightAfterKey('ArrowDown', MAX_GRID_HEIGHT - 5)).toBe(MAX_GRID_HEIGHT);
  });

  it.each(['Enter', 'Escape'])('H19: %s returns to fill the page', (key) => {
    expect(gridHeightAfterKey(key, 640)).toBeNull();
  });

  it.each(['Tab', 'a', ' ', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageDown', 'Shift'])(
    'H20: the key %j is not used, so the page can handle it',
    (key) => {
      expect(gridHeightAfterKey(key, 300)).toBeUndefined();
    },
  );
});
