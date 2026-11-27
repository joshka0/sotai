import { newElement, type ElementConstructorOpts } from '@excalidraw/element';

export type BoardShape = 'rectangle' | 'diamond' | 'ellipse';

export type BoardShapeStyle = Pick<ElementConstructorOpts,
  'strokeColor' | 'backgroundColor' | 'fillStyle' | 'strokeWidth' | 'strokeStyle' | 'roundness' | 'roughness' | 'opacity'>;

export interface BoardPoint { x: number; y: number }

export function createBoardShape(type: BoardShape, start: BoardPoint, end: BoardPoint, style: BoardShapeStyle) {
  const x = Math.min(start.x, end.x);
  const y = Math.min(start.y, end.y);
  const width = Math.abs(end.x - start.x);
  const height = Math.abs(end.y - start.y);

  if (![x, y, width, height].every(Number.isFinite)) return null;

  return newElement({ ...style, type, x, y, width, height });
}
