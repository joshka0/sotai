import { getElementBounds, isBindableElement, newArrowElement } from '@excalidraw/element';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import { pointFrom, type LocalPoint } from '@excalidraw/math';
import { bindArrowEndpoint } from './boardBinding';
import { insertBoardElement } from './boardInsert';
import type { BoardLinearInsert } from './boardLinear';

export function connectBoardElements(source: readonly ExcalidrawElement[], fromId: string, toId: string): BoardLinearInsert {
  if (!fromId || !toId || fromId === toId) return { type: 'invalid' };

  try {
    const elements = new Map(source.map(element => [element.id, element]));
    const from = elements.get(fromId);
    const to = elements.get(toId);

    if (!from || !to || from.isDeleted || to.isDeleted || !isBindableElement(from, false) || !isBindableElement(to, false)) {
      return { type: 'invalid' };
    }

    const first = getElementBounds(from, elements);
    const second = getElementBounds(to, elements);

    if (![...first, ...second].every(Number.isFinite)) return { type: 'invalid' };
    const a = { x: (first[0] + first[2]) / 2, y: (first[1] + first[3]) / 2 };
    const b = { x: (second[0] + second[2]) / 2, y: (second[1] + second[3]) / 2 };
    const dx = b.x - a.x || (b.y === a.y ? 1 : 0);
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    const direction = { x: dx / length, y: dy / length };

    const edge = (center: { x: number; y: number }, bounds: readonly [number, number, number, number], sign: number) => {
      const horizontal = direction.x ? (bounds[2] - bounds[0]) / 2 / Math.abs(direction.x) : Infinity;
      const vertical = direction.y ? (bounds[3] - bounds[1]) / 2 / Math.abs(direction.y) : Infinity;
      const distance = Math.min(horizontal, vertical) + 6;

      return { x: center.x + sign * direction.x * distance, y: center.y + sign * direction.y * distance };
    };

    const start = edge(a, first, 1);
    const end = edge(b, second, -1);
    const delta = { x: end.x - start.x, y: end.y - start.y };

    if (![start.x, start.y, delta.x, delta.y].every(Number.isFinite)) return { type: 'invalid' };

    const arrow = newArrowElement({ type: 'arrow', x: start.x, y: start.y, width: Math.abs(delta.x), height: Math.abs(delta.y),
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(delta.x, delta.y)],
      elbowed: false, startArrowhead: null, endArrowhead: 'arrow' });

    const inserted = insertBoardElement(source, arrow);

    if (inserted.type !== 'created') return { type: 'invalid' };
    let next: readonly ExcalidrawElement[] = [...source, inserted.element];
    const changed = new Set([inserted.element.id]);

    for (const [endpoint, target] of [['start', fromId], ['end', toId]] as const) {
      const bound = bindArrowEndpoint(next, inserted.element.id, endpoint, target);

      if (bound.type === 'invalid') return { type: 'invalid' };
      next = bound.elements;

      if (bound.type === 'changed') for (const id of bound.changedIds) changed.add(id);
    }

    return { type: 'created', elements: next, changedIds: [...changed] };
  } catch { return { type: 'invalid' }; }
}
