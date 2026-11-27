import { getElementBounds } from '@excalidraw/element';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import { computeFitViewport, isCanvasMeasured, type CanvasSize, type FitViewport } from './boardFit';

export type BoardElementFocus =
  | { type: 'focused'; viewport: FitViewport }
  | { type: 'missing' | 'unmeasured' | 'invalid' };

export function focusBoardElement(source: readonly ExcalidrawElement[], id: string, size: CanvasSize): BoardElementFocus {
  if (!id || new Set(source.map(element => element.id)).size !== source.length) return { type: 'invalid' };
  const live = source.filter(element => !element.isDeleted);
  const element = live.find(value => value.id === id);
  const selected = element ? [element] : live.filter(value => Array.isArray(value.groupIds) && value.groupIds.includes(id));

  if (!selected.length) return { type: 'missing' };

  if (!isCanvasMeasured(size)) return { type: 'unmeasured' };

  try {
    const byId = new Map(live.map(value => [value.id, value]));
    const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };

    for (const value of selected) {
      const [minX, minY, maxX, maxY] = getElementBounds(value, byId);

      if (![minX, minY, maxX, maxY].every(Number.isFinite)) return { type: 'invalid' };
      bounds.minX = Math.min(bounds.minX, minX); bounds.minY = Math.min(bounds.minY, minY);
      bounds.maxX = Math.max(bounds.maxX, maxX); bounds.maxY = Math.max(bounds.maxY, maxY);
    }

    const viewport = computeFitViewport(bounds, size);

    return viewport ? { type: 'focused', viewport } : { type: 'invalid' };
  } catch {
    return { type: 'invalid' };
  }
}
