import { getNonDeletedElements } from '@excalidraw/element';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import { restoreElements } from './boardRestore/restoreElements';

export function restoreBoardElements(source: readonly ExcalidrawElement[]) {
  const ids = new Set<string>();

  for (const element of source) {
    if (!element || typeof element.id !== 'string' || !element.id || ids.has(element.id)) {
      throw new Error('Board scene has invalid element IDs');
    }

    ids.add(element.id);
  }

  return restoreElements(structuredClone(source), null, { repairBindings: true });
}

export function prepareScene(source: readonly ExcalidrawElement[]) {
  const elements = getNonDeletedElements(restoreBoardElements(source));

  return { elements, map: new Map(elements.map(element => [element.id, element])) };
}
