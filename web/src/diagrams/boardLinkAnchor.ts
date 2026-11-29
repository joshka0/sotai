import { getElementBounds } from '@excalidraw/element';
import { lineSegment, pointFrom, segmentsIntersectAt } from '@excalidraw/math';
import type { ExcalidrawElement, ExcalidrawFrameLikeElement } from '@excalidraw/element/types';
import { boardElementFrame, boardFrameRadius, pointInsideBoardFrame } from './boardFrame';
import type { FitViewport } from './boardFit';

type Point = { x: number; y: number };

export function boardLinkAnchor(element: ExcalidrawElement, elements: Map<string, ExcalidrawElement>,
  viewport: FitViewport, size: { width: number; height: number },
  corner: 'top-right' | 'bottom-right' | 'bottom-left' = 'top-right'): Point | null {
  if (!(viewport.zoom > 0) || !(size.width > 0) || !(size.height > 0)) return null;
  const [x1, y1, x2, y2] = getElementBounds(element, elements);
  const left = Math.max(x1, -viewport.scrollX), top = Math.max(y1, -viewport.scrollY);
  const right = Math.min(x2, size.width / viewport.zoom - viewport.scrollX);
  const bottom = Math.min(y2, size.height / viewport.zoom - viewport.scrollY);

  if (![left, top, right, bottom].every(Number.isFinite) || left > right || top > bottom) return null;
  const preferred = { x: corner === 'bottom-left' ? left : right, y: corner === 'top-right' ? top : bottom };
  const frame = boardElementFrame(element, elements);

  return frame ? insideFrame(preferred, { left, top, right, bottom }, frame, viewport.zoom) : preferred;
}

function insideFrame(preferred: Point, box: { left: number; top: number; right: number; bottom: number },
  frame: ExcalidrawFrameLikeElement, zoom: number): Point | null {
  if (pointInsideBoardFrame(preferred, frame, zoom)) return preferred;

  if (frame.width <= 0 || frame.height <= 0) return null;
  const radius = boardFrameRadius(frame, zoom);
  const cx = frame.x + frame.width / 2, cy = frame.y + frame.height / 2;
  const halfWidth = frame.width / 2 - radius, halfHeight = frame.height / 2 - radius;
  const cos = Math.cos(frame.angle), sin = Math.sin(frame.angle);

  const frameCorners = [
    { x: -halfWidth, y: -halfHeight }, { x: halfWidth, y: -halfHeight },
    { x: halfWidth, y: halfHeight }, { x: -halfWidth, y: halfHeight },
  ].map(point => ({ x: cx + point.x * cos - point.y * sin, y: cy + point.x * sin + point.y * cos }));

  const boxCorners = [
    { x: box.left, y: box.top }, { x: box.right, y: box.top },
    { x: box.right, y: box.bottom }, { x: box.left, y: box.bottom },
  ];

  const candidates = [...boxCorners, ...frameCorners.map(point => ({
    x: Math.min(box.right, Math.max(box.left, point.x)),
    y: Math.min(box.bottom, Math.max(box.top, point.y)),
  }))];

  for (let i = 0; i < 4; i++) {
    const a = boxCorners[i], b = boxCorners[(i + 1) % 4];

    for (let j = 0; j < 4; j++) {
      const c = frameCorners[j], d = frameCorners[(j + 1) % 4];

      const intersection = segmentsIntersectAt(lineSegment(pointFrom(a.x, a.y), pointFrom(b.x, b.y)),
        lineSegment(pointFrom(c.x, c.y), pointFrom(d.x, d.y)));

      if (intersection) candidates.push({ x: intersection[0], y: intersection[1] });
    }
  }

  let nearest: Point | null = null, distance = Infinity;

  for (const point of candidates) {
    if (!pointInsideBoardFrame(point, frame, zoom)) continue;
    const next = Math.hypot(point.x - preferred.x, point.y - preferred.y);

    if (next < distance) { nearest = point; distance = next; }
  }

  return nearest;
}
