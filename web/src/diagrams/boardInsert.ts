import { syncMovedIndices } from '@excalidraw/element';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import { createBoardShape, type BoardPoint, type BoardShape, type BoardShapeStyle } from './boardShapes';
import { createStickyNoteElements } from './boardStickyNotes';
import { STICKY_NOTE_COLORS, type StickyNoteColorId } from './boardStickyPalette';

export type BoardInsertResult =
  | { type: 'created'; element: ExcalidrawElement }
  | { type: 'unchanged' }
  | { type: 'invalid' };

function validScene(source: readonly ExcalidrawElement[]): boolean {
  return new Set(source.map(value => value.id)).size === source.length &&
    !source.some(value => !Number.isSafeInteger(value.version) || value.version < 0);
}

function insertValidated(source: readonly ExcalidrawElement[], element: ExcalidrawElement): BoardInsertResult {
  if (source.some(value => value.id === element.id)) return { type: 'invalid' };

  try {
    const inserted = structuredClone(element);
    let last: ExcalidrawElement | undefined;

    for (const value of source) {
      if (!last || (value.index ?? '') > (last.index ?? '')) last = value;
    }

    const elements = last?.index ? [structuredClone(last), inserted] : [inserted];
    syncMovedIndices(elements, new Map([[inserted.id, inserted]]));

    if (!inserted.index || inserted.index <= (last?.index ?? '')) return { type: 'invalid' };

    return { type: 'created', element: inserted };
  } catch {
    return { type: 'invalid' };
  }
}

export function insertBoardElement(source: readonly ExcalidrawElement[], element: ExcalidrawElement): BoardInsertResult {
  return validScene(source) ? insertValidated(source, element) : { type: 'invalid' };
}

export function insertBoardShape(
  source: readonly ExcalidrawElement[], type: BoardShape, start: BoardPoint, end: BoardPoint, style: BoardShapeStyle,
): BoardInsertResult {
  if (!validScene(source)) return { type: 'invalid' };
  const shape = createBoardShape(type, start, end, style);

  if (!shape) return { type: 'invalid' };

  if (shape.width === 0 || shape.height === 0) return { type: 'unchanged' };

  return insertValidated(source, shape);
}

export function insertBoardStickyNote(source: readonly ExcalidrawElement[], color: StickyNoteColorId, center: BoardPoint): BoardInsertResult {
  if (![center.x, center.y].every(Number.isFinite) || !STICKY_NOTE_COLORS.some(value => value.id === color)) return { type: 'invalid' };
  const [note] = createStickyNoteElements(color, center);

  return insertBoardElement(source, note);
}
