import { elementOverlapsWithFrame, getBoundTextElement, isCursorInFrame, isFrameLikeElement, syncMovedIndices, type Scene } from '@excalidraw/element';
import type { ExcalidrawElement, ExcalidrawFrameLikeElement, NonDeleted } from '@excalidraw/element/types';

export function updateMovedBoardFrameMembership(scene: Scene, moving: ReadonlySet<string>, movedFrames: ReadonlySet<string>,
  selected: ExcalidrawElement, pointer: { x: number; y: number } | undefined): void {
  const active = scene.getNonDeletedElements();
  const map = scene.getNonDeletedElementsMap();
  const location = pointer ?? { x: selected.x + selected.width / 2, y: selected.y + selected.height / 2 };
  let target: NonDeleted<ExcalidrawFrameLikeElement> | undefined;

  if (!movedFrames.size) for (const frame of active) {
    if ((frame.type === 'frame' || frame.type === 'magicframe') && isCursorInFrame(location, frame, map)) target = frame;
  }

  const movedToTarget = new Set<string>();

  const owners = active.filter(element => moving.has(element.id) && !isFrameLikeElement(element) &&
    !(element.type === 'text' && element.containerId && moving.has(element.containerId)));

  const group = selected.groupIds.at(-1);
  const groupOverlaps = (frame: ExcalidrawFrameLikeElement) => owners.some(element => elementOverlapsWithFrame(element, frame, map));

  for (const element of owners) {
    if (element.frameId && movedFrames.has(element.frameId)) continue;
    const current = element.frameId ? map.get(element.frameId) : undefined;

    const keep = current && (current.type === 'frame' || current.type === 'magicframe') &&
      (group ? groupOverlaps(current) : elementOverlapsWithFrame(element, current, map));

    const enter = target && (group ? groupOverlaps(target) : elementOverlapsWithFrame(element, target, map));
    const targetId = enter && target ? target.id : null;
    const frameId = targetId ?? (keep ? current.id : null);

    if (frameId !== element.frameId) {
      scene.mutateElement(element, { frameId });

      if (targetId && frameId === targetId) movedToTarget.add(element.id);
    }

    const label = getBoundTextElement(element, map);

    if (label && label.frameId !== frameId) {
      scene.mutateElement(label, { frameId });

      if (targetId && frameId === targetId) movedToTarget.add(label.id);
    }
  }

  if (!target || !movedToTarget.size) return;
  const all = [...scene.getElementsIncludingDeleted()];
  const selectedElements = all.filter(element => movedToTarget.has(element.id));
  const rest = all.filter(element => !movedToTarget.has(element.id));
  const index = rest.findIndex(element => element.id === target.id);

  if (index < 0) throw new Error('Missing frame');
  rest.splice(index, 0, ...selectedElements);
  syncMovedIndices(rest, new Map(selectedElements.map(element => [element.id, element])));
}
