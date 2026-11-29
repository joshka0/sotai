import type { ExcalidrawElement } from '@excalidraw/element/types';
import { boardElementFrame, boardFrameRadius } from '../boardFrame';

export function rotateBoardFrameOutline(
  context: CanvasRenderingContext2D,
  element: ExcalidrawElement,
  viewport: { scrollX: number; scrollY: number },
): void {
  if (element.type !== 'frame' && element.type !== 'magicframe') return;
  const x = element.x + element.width / 2 + viewport.scrollX;
  const y = element.y + element.height / 2 + viewport.scrollY;
  context.translate(x, y);
  context.rotate(element.angle);
  context.translate(-x, -y);
}

export function clipBoardFrame(
  context: CanvasRenderingContext2D,
  element: ExcalidrawElement,
  elements: Map<string, ExcalidrawElement>,
  viewport: { scrollX: number; scrollY: number; zoom: number },
): void {
  const frame = boardElementFrame(element, elements);

  if (!frame) return;
  const x = frame.x + viewport.scrollX, y = frame.y + viewport.scrollY;
  const cx = frame.width / 2, cy = frame.height / 2;
  context.translate(x + cx, y + cy);
  context.rotate(frame.angle);
  context.translate(-cx, -cy);
  context.beginPath();

  if (context.roundRect) context.roundRect(0, 0, frame.width, frame.height, boardFrameRadius(frame, viewport.zoom));
  else context.rect(0, 0, frame.width, frame.height);
  context.clip();
  context.translate(cx, cy);
  context.rotate(-frame.angle);
  context.translate(-x - cx, -y - cy);
}
