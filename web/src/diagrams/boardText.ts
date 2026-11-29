import { newElementWith, newTextElement, normalizeText, refreshTextDimensions, type TextMetricsProvider } from '@excalidraw/element';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import { insertBoardElement, type BoardInsertResult } from './boardInsert';
import type { BoardPoint } from './boardShapes';
import { withBoardTextMetrics } from './boardTextMetrics';

export type BoardTextEditResult =
  | { type: 'changed'; element: ExcalidrawElement }
  | { type: 'unchanged' }
  | { type: 'invalid'; reason: 'invalid-scene' | 'invalid-selection' | 'unsupported' | 'conflict' };

function validGeometry(element: Pick<ExcalidrawElement, 'x' | 'y' | 'width' | 'height'>): boolean {
  return [element.x, element.y, element.width, element.height, element.x + element.width,
    element.y + element.height].every(Number.isFinite) && element.width >= 0 && element.height > 0;
}

export function insertBoardText(
  source: readonly ExcalidrawElement[], point: BoardPoint, text: string,
  metrics: TextMetricsProvider, idleMetrics: TextMetricsProvider,
): BoardInsertResult {
  if (![point.x, point.y].every(Number.isFinite)) return { type: 'invalid' };

  if (!text) return { type: 'unchanged' };

  try {
    return withBoardTextMetrics(metrics, idleMetrics, source, () => {
      const element = newTextElement({ x: point.x, y: point.y, text });

      if (!validGeometry(element)) return { type: 'invalid' };

      return insertBoardElement(source, element);
    });
  } catch {
    return { type: 'invalid' };
  }
}

export function editBoardText(
  source: readonly ExcalidrawElement[], expected: { id: string; version: number; versionNonce: number }, text: string,
  metrics: TextMetricsProvider, idleMetrics: TextMetricsProvider,
): BoardTextEditResult {
  if (new Set(source.map(element => element.id)).size !== source.length ||
      source.some(element => !Number.isSafeInteger(element.version) || element.version < 0)) {
    return { type: 'invalid', reason: 'invalid-scene' };
  }

  const current = source.find(element => element.id === expected.id);

  if (!current || current.isDeleted || current.locked || current.type !== 'text') return { type: 'invalid', reason: 'invalid-selection' };

  if (current.containerId) return { type: 'invalid', reason: 'unsupported' };

  if (current.version !== expected.version || current.versionNonce !== expected.versionNonce) return { type: 'invalid', reason: 'conflict' };
  const originalText = normalizeText(text);

  if (originalText === current.originalText) return { type: 'unchanged' };

  try {
    const elements = new Map(source.map(element => [element.id, element]));

    return withBoardTextMetrics(metrics, idleMetrics, source, () => {
      const dimensions = refreshTextDimensions(current, null, elements, originalText);

      if (!dimensions || !validGeometry(dimensions)) return { type: 'invalid', reason: 'invalid-scene' };
      const element = newElementWith(current, { ...dimensions, originalText });

      if (!Number.isSafeInteger(element.version) || element.version <= current.version) return { type: 'invalid', reason: 'invalid-scene' };

      return { type: 'changed', element };
    });
  } catch {
    return { type: 'invalid', reason: 'invalid-scene' };
  }
}
