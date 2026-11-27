import { elementOverlapsWithFrame, newElementWith, syncMovedIndices } from '@excalidraw/element';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import { cloneBoardElements } from './boardClone';
import { insertBoardElement } from './boardInsert';

export type BoardDuplicateResult =
  | { type: 'created'; elements: readonly ExcalidrawElement[]; changedIds: readonly string[]; selected: string }
  | { type: 'invalid' };

export function duplicateBoardElement(source: readonly ExcalidrawElement[], id: string): BoardDuplicateResult {
  const original = source.find(element => element.id === id && !element.isDeleted);

  if (!original) return { type: 'invalid' };

  const owner = original.type === 'text' && original.containerId
    ? source.find(element => element.id === original.containerId && !element.isDeleted) : original;

  if (!owner || owner.locked) return { type: 'invalid' };
  const group = owner.groupIds.at(-1);

  const selected = new Set(source.filter(element => !element.isDeleted &&
    (element.id === owner.id || (group && element.groupIds.includes(group)))).map(element => element.id));

  let changed = true;

  while (changed) {
    changed = false;

    for (const element of source) {
      if (element.isDeleted || selected.has(element.id)) continue;

      const member = element.frameId && selected.has(element.frameId) &&
        source.some(frame => frame.id === element.frameId && (frame.type === 'frame' || frame.type === 'magicframe'));

      const label = element.type === 'text' && element.containerId && selected.has(element.containerId);

      if (member || label) { selected.add(element.id); changed = true; }
    }
  }

  const subset = source.filter(element => selected.has(element.id));

  if (subset.some(element => element.locked)) return { type: 'invalid' };
  const cloned = cloneBoardElements(subset, 30, 30);

  if (cloned.type !== 'cloned') return { type: 'invalid' };

  try {
    const originals = new Map(subset.map(element => [cloned.ids.get(element.id), element]));
    const all = new Map([...source, ...cloned.elements].map(element => [element.id, element]));
    const copyById = new Map(cloned.elements.map(element => [element.id, element]));

    for (const copy of cloned.elements) {
      const before = originals.get(copy.id);

      if (!before?.frameId || cloned.ids.has(before.frameId) || (copy.type === 'text' && copy.containerId)) continue;
      const frame = all.get(before.frameId);

      if (!frame || frame.isDeleted || (frame.type !== 'frame' && frame.type !== 'magicframe')) continue;

      const members = group ? cloned.elements.filter(element => {
        const prior = originals.get(element.id);

        return prior?.frameId === before.frameId && !(element.type === 'text' && element.containerId);
      }) : [copy];

      if (members.some(element => elementOverlapsWithFrame(element, frame, all))) {
        copyById.set(copy.id, newElementWith(copy, { frameId: frame.id }));
      }
    }

    for (const copy of cloned.elements) {
      if (copy.type !== 'text' || !copy.containerId) continue;
      const container = copyById.get(copy.containerId);

      if (container && copy.frameId !== container.frameId) copyById.set(copy.id, newElementWith(copy, { frameId: container.frameId }));
    }

    const appended = [...source];
    const copies: ExcalidrawElement[] = [];

    for (const copy of cloned.elements) {
      const inserted = insertBoardElement(appended, copyById.get(copy.id) ?? copy);

      if (inserted.type !== 'created') return { type: 'invalid' };
      appended.push(inserted.element);
      copies.push(inserted.element);
    }

    const frames = new Set(appended.filter(element => element.type === 'frame' || element.type === 'magicframe')
      .map(element => element.id));

    const children = new Map<string, ExcalidrawElement[]>();
    const roots: ExcalidrawElement[] = [];

    for (const copy of copies) {
      if (copy.frameId && frames.has(copy.frameId)) {
        const siblings = children.get(copy.frameId) ?? [];
        siblings.push(copy);
        children.set(copy.frameId, siblings);
      } else roots.push(copy);
    }

    const ordered: ExcalidrawElement[] = [];
    const visited = new Set<string>();

    const emit = (element: ExcalidrawElement): void => {
      if (visited.has(element.id)) throw new Error('Cyclic frame membership');
      visited.add(element.id);

      for (const child of children.get(element.id) ?? []) emit(child);
      ordered.push(element);
    };

    for (const original of source) {
      for (const copy of children.get(original.id) ?? []) emit(copy);
      ordered.push(original);
    }

    for (const copy of roots) emit(copy);

    if (visited.size !== copies.length) return { type: 'invalid' };
    let next = ordered;

    if (ordered.some((element, index) => element.id !== appended[index].id)) {
      const normalized = structuredClone(ordered);
      const moved = new Map(normalized.filter(element => visited.has(element.id)).map(element => [element.id, element]));
      syncMovedIndices(normalized, moved);
      const originals = new Map(source.map(element => [element.id, element]));

      if (normalized.some(element => originals.has(element.id) &&
          JSON.stringify(element) !== JSON.stringify(originals.get(element.id)))) return { type: 'invalid' };
      next = normalized.map(element => moved.get(element.id) ?? originals.get(element.id) ?? element);
    }

    const selectedId = cloned.ids.get(owner.id);

    return selectedId ? { type: 'created', elements: next, changedIds: copies.map(element => element.id), selected: selectedId }
      : { type: 'invalid' };
  } catch { return { type: 'invalid' }; }
}
