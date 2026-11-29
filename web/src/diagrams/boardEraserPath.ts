import type { SceneBounds } from './boardFit';
import type { BoardPoint } from './boardShapes';

export function sampleBoardEraserSegment(start: BoardPoint, end: BoardPoint, bounds: SceneBounds,
  spacing: number): readonly BoardPoint[] | null {
  const { minX, minY, maxX, maxY } = bounds;
  const dx = end.x - start.x, dy = end.y - start.y;

  if (![start.x, start.y, end.x, end.y, minX, minY, maxX, maxY, dx, dy, spacing].every(Number.isFinite) ||
      spacing <= 0 || minX > maxX || minY > maxY) return null;
  let first = 0, last = 1;

  for (const [p, q] of [[-dx, start.x - minX], [dx, maxX - start.x], [-dy, start.y - minY], [dy, maxY - start.y]]) {
    if (p === 0) { if (q < 0) return []; continue; }

    const ratio = q / p;

    if (p < 0) first = Math.max(first, ratio); else last = Math.min(last, ratio);

    if (first > last) return [];
  }

  const from = { x: start.x + dx * first, y: start.y + dy * first };
  const to = { x: start.x + dx * last, y: start.y + dy * last };
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / spacing);

  if (!Number.isSafeInteger(steps) || steps > 100_000) return null;

  if (!steps) return [from];

  return Array.from({ length: steps + 1 }, (_, index) => ({
    x: from.x + (to.x - from.x) * index / steps,
    y: from.y + (to.y - from.y) * index / steps,
  }));
}
