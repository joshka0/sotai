import { fixBindingsAfterDeletion, newElementWith } from '@excalidraw/element';
import type { ExcalidrawElement } from '@excalidraw/element/types';

export type BoardDeleteResult =
  | { type: 'changed'; elements: readonly ExcalidrawElement[]; changedIds: readonly string[] }
  | { type: 'unchanged'; elements: readonly ExcalidrawElement[] }
  | { type: 'invalid'; reason: 'invalid-scene' | 'invalid-selection' };

export function deleteBoardElement(source: readonly ExcalidrawElement[], id: string): BoardDeleteResult {
  return deleteBoardElements(source, [id]);
}

export function deleteBoardElements(source: readonly ExcalidrawElement[], ids: readonly string[]): BoardDeleteResult {
  if (new Set(source.map(element => element.id)).size !== source.length ||
      source.some(element => !Number.isSafeInteger(element.version) || element.version < 0)) {
    return { type: 'invalid', reason: 'invalid-scene' };
  }

  const requested = new Set(ids);
  const selected = source.filter(element => requested.has(element.id) && !element.isDeleted);

  if (!selected.length) return { type: 'unchanged', elements: source };

  if (selected.some(element => element.locked)) return { type: 'invalid', reason: 'invalid-selection' };

  try {
    const deleting = new Set(selected.map(element => element.id));

    for (const element of source) {
      if (!element.isDeleted && element.type === 'text' && element.containerId && deleting.has(element.containerId)) deleting.add(element.id);
    }

    const elements = structuredClone(source).map(element => {
      if (deleting.has(element.id)) return newElementWith(element, { isDeleted: true });

      if (!element.isDeleted && element.frameId && deleting.has(element.frameId)) return newElementWith(element, { frameId: null });

      return element;
    });

    fixBindingsAfterDeletion(elements, elements.filter(element => deleting.has(element.id)));

    const repaired = elements.map(element => {
      if (element.isDeleted) return element;
      const references = element.boundElements?.filter(bound => !deleting.has(bound.id));

      const boundElements = references && references.length !== element.boundElements?.length
        ? references.length ? references : null : element.boundElements;

      if (element.type === 'arrow') {
        const startBinding = element.startBinding && deleting.has(element.startBinding.elementId) ? null : element.startBinding;
        const endBinding = element.endBinding && deleting.has(element.endBinding.elementId) ? null : element.endBinding;

        if (startBinding !== element.startBinding || endBinding !== element.endBinding || boundElements !== element.boundElements) {
          return newElementWith(element, { startBinding, endBinding, boundElements });
        }
      } else if (boundElements !== element.boundElements) return newElementWith(element, { boundElements });

      return element;
    });

    const changedIds: string[] = [];

    const result = source.map((original, index) => {
      const element = repaired[index];

      if (element.version === original.version) return original;

      if (!Number.isSafeInteger(element.version) || element.version <= original.version) throw new Error('Invalid element version');
      changedIds.push(element.id);

      return element;
    });

    return { type: 'changed', elements: result, changedIds };
  } catch {
    return { type: 'invalid', reason: 'invalid-scene' };
  }
}
