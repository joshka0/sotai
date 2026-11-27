// @vitest-environment node
import { expect, test } from 'vitest';
import { createBoardShape, type BoardShapeStyle } from './boardShapes';

const style = Object.freeze({ strokeColor: '#113355', backgroundColor: '#abcdef', fillStyle: 'solid', strokeWidth: 3,
  strokeStyle: 'dashed', roundness: Object.freeze({ type: 3, value: 7 }), roughness: 0, opacity: 45 } satisfies BoardShapeStyle);

for (const type of ['rectangle', 'diamond', 'ellipse'] as const) {
  test.each([
    [{ x: 10.5, y: -20.5 }, { x: 110.5, y: 29.5 }],
    [{ x: 110.5, y: -20.5 }, { x: 10.5, y: 29.5 }],
    [{ x: 10.5, y: 29.5 }, { x: 110.5, y: -20.5 }],
    [{ x: 110.5, y: 29.5 }, { x: 10.5, y: -20.5 }],
  ])(`BRD-020/023/081/088 ${type} drag normalizes either direction and retains the selected style`, (start, end) => {
    const points = structuredClone({ start, end }); const value = createBoardShape(type, Object.freeze(start), Object.freeze(end), style);
    expect(value).toMatchObject({ type, x: 10.5, y: -20.5, width: 100, height: 50, isDeleted: false, ...style });
    expect({ start, end }).toEqual(points); expect(value?.version).toBeGreaterThan(0);
    expect(JSON.parse(JSON.stringify(value))).toEqual(value);
  });
}

test.each([
  [{ x: NaN, y: 0 }, { x: 1, y: 1 }], [{ x: 0, y: NaN }, { x: 1, y: 1 }],
  [{ x: 0, y: 0 }, { x: Infinity, y: 1 }], [{ x: 0, y: 0 }, { x: 1, y: -Infinity }],
  [{ x: -Number.MAX_VALUE, y: 0 }, { x: Number.MAX_VALUE, y: 1 }],
  [{ x: 0, y: -Number.MAX_VALUE }, { x: 1, y: Number.MAX_VALUE }],
])('BRD-081/153 non-finite or overflowed geometry cannot become a stored shape: %j to %j', (start, end) => {
  expect(createBoardShape('rectangle', start, end, style)).toBeNull();
});

test('BRD-020/081 repeated shape creation has independent IDs and preserves a finite zero-sized start', () => {
  const first = createBoardShape('ellipse', { x: 4, y: 8 }, { x: 4, y: 8 }, style);
  const second = createBoardShape('ellipse', { x: 4, y: 8 }, { x: 4, y: 8 }, style);
  expect(first).toMatchObject({ x: 4, y: 8, width: 0, height: 0, type: 'ellipse' });
  expect(first?.id).toMatch(/\S+/); expect(second?.id).toMatch(/\S+/); expect(first?.id).not.toBe(second?.id);
});
