import { newFreeDrawElement } from '@excalidraw/element';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import { pointFrom, type LocalPoint } from '@excalidraw/math';
import { insertBoardElement, type BoardInsertResult } from './boardInsert';
import type { BoardPoint } from './boardShapes';

export interface BoardStrokeSample extends BoardPoint { pressure: number }

export function insertBoardFreeDraw(
  source: readonly ExcalidrawElement[], samples: readonly BoardStrokeSample[], simulatePressure: boolean,
): BoardInsertResult {
  const start = samples[0];

  if (!start || samples.some(sample => !Number.isFinite(sample.x) || !Number.isFinite(sample.y) ||
      !Number.isFinite(sample.pressure) || sample.pressure < 0 || sample.pressure > 1)) return { type: 'invalid' };

  const points: LocalPoint[] = [];
  const pressures: number[] = [];
  let minX = 0, minY = 0, maxX = 0, maxY = 0;

  for (const sample of samples) {
    const x = sample.x - start.x, y = sample.y - start.y;

    if (!Number.isFinite(x) || !Number.isFinite(y)) return { type: 'invalid' };
    const last = points[points.length - 1];

    if (last && last[0] === x && last[1] === y && (simulatePressure || pressures.at(-1) === sample.pressure)) continue;
    points.push(pointFrom<LocalPoint>(x, y));

    if (!simulatePressure) pressures.push(sample.pressure);
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }

  if (minX === maxX && minY === maxY) {
    points.push(pointFrom<LocalPoint>(0.0001, 0.0001));

    if (!simulatePressure) pressures.push(samples[samples.length - 1].pressure);
    maxX = 0.0001; maxY = 0.0001;
  }

  const width = maxX - minX, height = maxY - minY;

  if (!Number.isFinite(width) || !Number.isFinite(height)) return { type: 'invalid' };

  const element = newFreeDrawElement({ type: 'freedraw', x: start.x, y: start.y, width, height,
    points, pressures, simulatePressure });

  return insertBoardElement(source, { ...element, lastCommittedPoint: points[points.length - 1] });
}
