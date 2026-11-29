import { bindOrUnbindLinearElement, isArrowElement, isBindableElement, newElementWith, Scene } from '@excalidraw/element';
import type { ExcalidrawBindableElement, ExcalidrawElement } from '@excalidraw/element/types';

export type BoardBindingResult =
  | { type: 'changed'; elements: readonly ExcalidrawElement[]; changedIds: readonly string[] }
  | { type: 'unchanged'; elements: readonly ExcalidrawElement[] }
  | { type: 'invalid'; reason: 'invalid-scene' | 'invalid-arrow' | 'invalid-target' };

function reconcileArrowReference(element: ExcalidrawElement, arrowId: string, wanted: boolean): ExcalidrawElement {
  if (element.isDeleted) return element;
  const references = element.boundElements ?? [];
  let found = false;
  let changed = false;

  const next = references.filter((reference) => {
    if (reference.type !== 'arrow' || reference.id !== arrowId) return true;

    if (wanted && !found) {
      found = true;

      return true;
    }

    changed = true;

    return false;
  });

  if (wanted && !found) {
    next.push({ type: 'arrow', id: arrowId });
    changed = true;
  }

  return changed ? newElementWith(element, { boundElements: next.length ? next : null }) : element;
}

/** Bind or unbind one arrow end without mutating the caller's scene. */
export function bindArrowEndpoint(
  source: readonly ExcalidrawElement[],
  arrowId: string,
  endpoint: 'start' | 'end',
  targetId: string | null,
): BoardBindingResult {
  if (
    new Set(source.map((element) => element.id)).size !== source.length ||
    source.some((element) => !Number.isSafeInteger(element.version) || element.version < 0)
  ) {
    return { type: 'invalid', reason: 'invalid-scene' };
  }

  let scene: Scene | null = null;

  try {
    scene = new Scene(structuredClone(source), { skipValidation: true });
    const before = new Map(scene.getElementsIncludingDeleted().map((element) => [element.id, element.version]));
    const arrow = scene.getNonDeletedElement(arrowId);

    if (!arrow || !isArrowElement(arrow) || arrow.locked) return { type: 'invalid', reason: 'invalid-arrow' };
    let target: ExcalidrawBindableElement | null = null;

    if (targetId !== null) {
      const found = scene.getNonDeletedElement(targetId);

      if (!found || !isBindableElement(found, false)) return { type: 'invalid', reason: 'invalid-target' };
      target = found;
    }

    bindOrUnbindLinearElement(arrow, endpoint === 'start' ? target : 'keep', endpoint === 'end' ? target : 'keep', scene);
    const targets = new Set([arrow.startBinding?.elementId, arrow.endBinding?.elementId]);
    const baseline = before.get(arrow.id);

    if (baseline === undefined) throw new Error('Missing arrow version');
    const version = source.find((element) => element.id === arrow.id)?.version;

    if (version === undefined) throw new Error('Missing arrow');
    const arrowVersion = version + (arrow.version - baseline);

    if (!Number.isSafeInteger(arrowVersion) || arrowVersion < version) throw new Error('Invalid arrow version');
    const changedIds: string[] = [];

    const elements = source.map((original) => {
      const value = original.id === arrow.id && arrow.version !== baseline ? { ...arrow, index: original.index, version: arrowVersion } : original;
      const reconciled = reconcileArrowReference(value, arrowId, targets.has(original.id));

      if (reconciled !== original && (!Number.isSafeInteger(reconciled.version) || reconciled.version <= original.version)) {
        throw new Error('Invalid element version');
      }

      if (reconciled !== original) changedIds.push(original.id);

      return reconciled;
    });

    return changedIds.length ? { type: 'changed', elements, changedIds } : { type: 'unchanged', elements: source };
  } catch {
    return { type: 'invalid', reason: 'invalid-scene' };
  } finally {
    scene?.destroy();
  }
}
