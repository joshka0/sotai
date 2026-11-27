// @vitest-environment node
import { expect, test } from 'vitest';
import { panBoardViewport, zoomBoardViewport } from './boardCamera';

test.each([0.1, 1, 3, 30])('BRD-050/093 pan at zoom %s moves scene coordinates by screen distance', (zoom) => {
  const current = { zoom, scrollX: 20, scrollY: -40 };
  expect(panBoardViewport(current, 50, -30)).toEqual({ zoom, scrollX: 20 - 50 / zoom, scrollY: -40 + 30 / zoom });
  expect(current).toEqual({ zoom, scrollX: 20, scrollY: -40 });
});

test.each([0.1, 0.5, 2, 30])('BRD-050/093 zoom %s keeps the scene point under the pointer fixed', (target) => {
  const current = { zoom: 1.5, scrollX: -30, scrollY: 40 };
  const anchor = { x: 450, y: 210 };
  const before = { x: anchor.x / current.zoom - current.scrollX, y: anchor.y / current.zoom - current.scrollY };
  const after = zoomBoardViewport(current, target, anchor);

  if (!after) throw new Error('valid zoom failed');
  expect(after.zoom).toBe(target);
  expect(anchor.x / after.zoom - after.scrollX).toBeCloseTo(before.x);
  expect(anchor.y / after.zoom - after.scrollY).toBeCloseTo(before.y);
});

test.each([
  [-3, 0.1],
  [0, 0.1],
  [100, 30],
])('BRD-093 requested zoom %s is clamped to %s', (target, expected) => {
  expect(zoomBoardViewport({ zoom: 1, scrollX: 0, scrollY: 0 }, target, { x: 0, y: 0 })).toEqual({ zoom: expected, scrollX: 0, scrollY: 0 });
});

test.each([NaN, Infinity, -Infinity])('BRD-050 invalid camera coordinate %s cannot damage the viewport', (value) => {
  const valid = { zoom: 1, scrollX: 0, scrollY: 0 };
  expect(panBoardViewport(valid, value, 10)).toBeNull();
  expect(zoomBoardViewport(valid, value, { x: 0, y: 0 })).toBeNull();
  expect(zoomBoardViewport(valid, 2, { x: value, y: 0 })).toBeNull();
  expect(panBoardViewport({ ...valid, scrollY: value }, 1, 1)).toBeNull();
});
