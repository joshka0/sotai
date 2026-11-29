import { getElementsInNewFrame, newElementWith, newFrameElement, syncMovedIndices, type TextMetricsProvider } from '@excalidraw/element';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import { insertBoardElement } from './boardInsert';
import type { BoardPoint } from './boardShapes';
import { withBoardTextMetrics } from './boardTextMetrics';

export type BoardFrameCreation =
  | { type: 'created'; elements: readonly ExcalidrawElement[]; changedIds: readonly string[] }
  | { type: 'unchanged' }
  | { type: 'invalid' };

export function createBoardFrame(source: readonly ExcalidrawElement[], start: BoardPoint, end: BoardPoint,
  metrics: TextMetricsProvider, idleMetrics: TextMetricsProvider): BoardFrameCreation {
  if (![start.x, start.y, end.x, end.y].every(Number.isFinite)) return { type: 'invalid' };
  const x = Math.min(start.x, end.x), y = Math.min(start.y, end.y);
  const width = Math.abs(end.x - start.x), height = Math.abs(end.y - start.y);

  if (!Number.isFinite(width) || !Number.isFinite(height)) return { type: 'invalid' };

  if (!width || !height) return { type: 'unchanged' };

  try {
    const inserted = insertBoardElement(source, newFrameElement({ x, y, width, height }));

    if (inserted.type !== 'created') return { type: 'invalid' };
    const frame = inserted.element;

    if (frame.type !== 'frame') return { type: 'invalid' };
    const existing = structuredClone(source);
    const active = existing.filter(element => !element.isDeleted);
    const map = new Map(active.map(element => [element.id, element]));
    map.set(frame.id, frame);

    const selected = new Set(withBoardTextMetrics(metrics, idleMetrics, active,
      () => getElementsInNewFrame(active, frame, map).map(element => element.id)));

    for (const element of active) {
      if (element.type === 'text' && element.containerId && selected.has(element.id) && !selected.has(element.containerId)) {
        selected.delete(element.id);
      }
    }

    for (const element of active) {
      if (element.type === 'text' && element.containerId && selected.has(element.containerId)) selected.add(element.id);
    }

    const members = existing.filter(element => selected.has(element.id)).map(element => newElementWith(element, { frameId: frame.id }));
    const others = existing.filter(element => !selected.has(element.id));
    const result = [...others, ...members, frame];
    syncMovedIndices(result, new Map(members.map(element => [element.id, element])));
    const original = new Map(source.map(element => [element.id, element]));
    const changedIds: string[] = [];

    for (const element of result) {
      const before = original.get(element.id);

      if (!before) { changedIds.push(element.id); continue; }

      if (element.version === before.version) continue;

      if (!Number.isSafeInteger(element.version) || element.version <= before.version) return { type: 'invalid' };
      changedIds.push(element.id);
    }

    return { type: 'created', elements: result, changedIds };
  } catch { return { type: 'invalid' }; }
}
