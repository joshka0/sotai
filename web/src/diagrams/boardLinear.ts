import { getHoveredElementForBinding, newArrowElement, newLinearElement, Scene } from '@excalidraw/element';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import { pointFrom, type LocalPoint } from '@excalidraw/math';
import { bindArrowEndpoint } from './boardBinding';
import { boardElementFrame, pointInsideBoardFrame } from './boardFrame';
import { insertBoardElement } from './boardInsert';
import type { BoardPoint } from './boardShapes';

export type BoardLinearTool = 'line' | 'arrow';

export type BoardLinearInsert =
  | { type: 'created'; elements: readonly ExcalidrawElement[]; changedIds: readonly string[] }
  | { type: 'unchanged' }
  | { type: 'invalid' };

export function insertBoardLinear(
  source: readonly ExcalidrawElement[], tool: BoardLinearTool, start: BoardPoint, end: BoardPoint, zoom: number,
): BoardLinearInsert {
  const dx = end.x - start.x, dy = end.y - start.y;

  if (![start.x, start.y, end.x, end.y, dx, dy, zoom].every(Number.isFinite) || zoom <= 0) return { type: 'invalid' };

  if (!dx && !dy) return { type: 'unchanged' };
  const points = [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(dx, dy)];
  const attributes = { x: start.x, y: start.y, width: Math.abs(dx), height: Math.abs(dy), points };

  const element = tool === 'arrow'
    ? newArrowElement({ ...attributes, type: 'arrow', elbowed: false, startArrowhead: null, endArrowhead: 'arrow' })
    : newLinearElement({ ...attributes, type: 'line' });

  const inserted = insertBoardElement(source, element);

  if (inserted.type !== 'created') return { type: 'invalid' };
  let elements: readonly ExcalidrawElement[] = [...source, inserted.element];
  const changedIds = new Set([inserted.element.id]);

  if (tool === 'line') return { type: 'created', elements, changedIds: [...changedIds] };
  let scene: Scene | null = null;

  try {
    scene = new Scene(structuredClone(source), { skipValidation: true });
    const map = scene.getNonDeletedElementsMap();
    const all = scene.getNonDeletedElements();

    const target = (point: BoardPoint) => {
      const visible = all.filter(candidate => {
        const frame = boardElementFrame(candidate, map);

        return !frame || pointInsideBoardFrame(point, frame, zoom);
      });

      // The renderer's zoom is validated above before it is given the library's brand.
      const value = zoom as NonNullable<Parameters<typeof getHoveredElementForBinding>[3]>['value'];

      return getHoveredElementForBinding(point, visible, map, { value })?.id ?? null;
    };

    for (const [endpoint, targetId] of [['start', target(start)], ['end', target(end)]] as const) {
      if (!targetId) continue;
      const bound = bindArrowEndpoint(elements, inserted.element.id, endpoint, targetId);

      if (bound.type === 'invalid') return { type: 'invalid' };
      elements = bound.elements;

      if (bound.type === 'changed') for (const id of bound.changedIds) changedIds.add(id);
    }

    return { type: 'created', elements, changedIds: [...changedIds] };
  } catch {
    return { type: 'invalid' };
  } finally { scene?.destroy(); }
}
