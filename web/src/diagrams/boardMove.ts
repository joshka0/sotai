import { getBoundTextElement, isArrowElement, isBindableElement, Scene, updateBoundElements, type TextMetricsProvider } from '@excalidraw/element';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import { withBoardTextMetrics } from './boardTextMetrics';
import { updateMovedBoardFrameMembership } from './boardFrameMembership';

export type BoardMoveResult =
  | { type: 'changed'; elements: readonly ExcalidrawElement[]; changedIds: readonly string[] }
  | { type: 'unchanged'; elements: readonly ExcalidrawElement[] }
  | { type: 'invalid'; reason: 'invalid-scene' | 'invalid-selection' | 'unsupported' };

export function moveBoardShape(
  source: readonly ExcalidrawElement[],
  id: string,
  dx: number,
  dy: number,
  metrics: TextMetricsProvider,
  idleMetrics: TextMetricsProvider,
  pointer?: { x: number; y: number },
): BoardMoveResult {
  if (
    !Number.isFinite(dx) ||
    !Number.isFinite(dy) ||
    (pointer && (!Number.isFinite(pointer.x) || !Number.isFinite(pointer.y))) ||
    new Set(source.map((element) => element.id)).size !== source.length ||
    source.some((element) => !Number.isSafeInteger(element.version) || element.version < 0)
  ) {
    return { type: 'invalid', reason: 'invalid-scene' };
  }

  let scene: Scene | null = null;

  try {
    scene = new Scene(structuredClone(source), { skipValidation: true });
    const before = new Map(scene.getElementsIncludingDeleted().map((element) => [element.id, element.version]));
    const shape = scene.getNonDeletedElement(id);

    if (!shape || shape.locked) return { type: 'invalid', reason: 'invalid-selection' };

    if (dx === 0 && dy === 0) return { type: 'unchanged', elements: source };
    const bindable = isBindableElement(shape, false);
    const frame = shape.type === 'frame' || shape.type === 'magicframe';

    if (!bindable && !frame && shape.type !== 'line' && shape.type !== 'arrow' && shape.type !== 'freedraw') {
      return { type: 'invalid', reason: 'invalid-selection' };
    }

    const group = shape.groupIds.at(-1);

    if (isArrowElement(shape) && (shape.startBinding || shape.endBinding) && !group) return { type: 'invalid', reason: 'unsupported' };
    const active = scene.getNonDeletedElements();
    const moving = new Set(group ? active.filter((element) => element.groupIds.includes(group)).map((element) => element.id) : [shape.id]);

    const frames = new Set(
      active.filter((element) => moving.has(element.id) && (element.type === 'frame' || element.type === 'magicframe')).map((element) => element.id),
    );

    for (const element of active) if (element.frameId && frames.has(element.frameId)) moving.add(element.id);

    for (const element of active) {
      if (!moving.has(element.id)) continue;
      const label = getBoundTextElement(element, scene.getNonDeletedElementsMap());

      if (label) moving.add(label.id);
    }

    const moved = active.filter((element) => moving.has(element.id));
    const arrowsByTarget = new Map<string, Set<string>>();

    for (const element of active) {
      if (!isArrowElement(element)) continue;

      for (const target of [element.startBinding?.elementId, element.endBinding?.elementId]) {
        if (!target || !moving.has(target)) continue;
        const arrows = arrowsByTarget.get(target) ?? new Set<string>();
        arrows.add(element.id);
        arrowsByTarget.set(target, arrows);
      }
    }

    for (const element of moved) {
      if (!Number.isFinite(element.x + dx) || !Number.isFinite(element.y + dy)) return { type: 'invalid', reason: 'invalid-scene' };

      if (!isBindableElement(element, false)) continue;
      const arrows = arrowsByTarget.get(element.id) ?? new Set<string>();
      const seen = new Set<string>();
      let repaired = false;

      const references = (element.boundElements ?? []).filter((reference) => {
        if (reference.type !== 'arrow') return true;

        if (arrows.has(reference.id) && !seen.has(reference.id)) {
          seen.add(reference.id);

          return true;
        }

        repaired = true;

        return false;
      });

      for (const arrowId of arrows) {
        if (!seen.has(arrowId)) {
          references.push({ type: 'arrow', id: arrowId });
          repaired = true;
        }
      }

      if (repaired) scene.mutateElement(element, { boundElements: references.length ? references : null });
    }

    for (const element of moved) scene.mutateElement(element, { x: element.x + dx, y: element.y + dy });
    const activeScene = scene;
    withBoardTextMetrics(metrics, idleMetrics, source, () => {
      for (const element of moved)
        if (isBindableElement(element, false)) {
          updateBoundElements(element, activeScene, { simultaneouslyUpdated: moved });
        }

      updateMovedBoardFrameMembership(activeScene, moving, frames, shape, pointer);
    });
    const after = scene.getElementsMapIncludingDeleted();
    const changedIds: string[] = [];

    const elements = source.map((original) => {
      const next = after.get(original.id);
      const baseline = before.get(original.id);

      if (!next || baseline === undefined || next.version === baseline) return original;
      const version = original.version + (next.version - baseline);

      if (!Number.isSafeInteger(version) || version <= original.version) throw new Error('Invalid element version');
      changedIds.push(original.id);

      return { ...next, index: original.index, version };
    });

    return changedIds.length ? { type: 'changed', elements, changedIds } : { type: 'unchanged', elements: source };
  } catch {
    return { type: 'invalid', reason: 'invalid-scene' };
  } finally {
    scene?.destroy();
  }
}
