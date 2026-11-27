import { duplicateElements, newElementWith } from '@excalidraw/element';
import type { ExcalidrawElement } from '@excalidraw/element/types';

export type BoardCloneResult =
  | { type: 'cloned'; elements: readonly ExcalidrawElement[]; ids: ReadonlyMap<string, string> }
  | { type: 'unchanged' }
  | { type: 'invalid' };

export function cloneBoardElements(source: readonly ExcalidrawElement[], dx: number, dy: number): BoardCloneResult {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || new Set(source.map(element => element.id)).size !== source.length ||
      source.some(element => !Number.isSafeInteger(element.version) || element.version < 0 ||
        !Number.isFinite(element.x + dx) || !Number.isFinite(element.y + dy))) return { type: 'invalid' };
  const live = source.filter(element => !element.isDeleted);

  if (!live.length) return { type: 'unchanged' };

  try {
    const { duplicatedElements, origIdToDuplicateId } = duplicateElements({
      type: 'everything', elements: structuredClone(live), randomizeSeed: true,
    });

    const oldIds = new Set(source.map(element => element.id));
    const newIds = new Set(duplicatedElements.map(element => element.id));

    if (duplicatedElements.length !== live.length || origIdToDuplicateId.size !== live.length ||
        newIds.size !== live.length || [...newIds].some(id => oldIds.has(id))) return { type: 'invalid' };

    const elements = duplicatedElements.map(element => newElementWith(element, {
      x: element.x + dx, y: element.y + dy, index: null,
    }));

    return { type: 'cloned', elements, ids: origIdToDuplicateId };
  } catch { return { type: 'invalid' }; }
}
