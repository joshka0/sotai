import { FRAME_STYLE } from '@excalidraw/common';
import { getContainingFrame } from '@excalidraw/element';
import type { ExcalidrawElement, ExcalidrawFrameLikeElement } from '@excalidraw/element/types';

export function boardElementFrame(element: ExcalidrawElement, elements: Map<string, ExcalidrawElement>): ExcalidrawFrameLikeElement | null {
  const frame = getContainingFrame(element, elements);

  if (frame) return frame;

  if (element.type !== 'text' || !element.containerId) return null;
  const container = elements.get(element.containerId);

  return container ? getContainingFrame(container, elements) : null;
}

export function boardFrameRadius(frame: ExcalidrawFrameLikeElement, zoom: number): number {
  return Math.max(0, Math.min(FRAME_STYLE.radius / zoom, Math.abs(frame.width) / 2, Math.abs(frame.height) / 2));
}

export interface BoardFrameTitle {
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
}

export function rotateBoardFrameTitle(frame: ExcalidrawFrameLikeElement, title: Omit<BoardFrameTitle, 'angle'>): BoardFrameTitle {
  const cx = frame.x + frame.width / 2, cy = frame.y + frame.height / 2;
  const dx = title.x + title.width / 2 - cx, dy = title.y + title.height / 2 - cy;
  const cosine = Math.cos(frame.angle), sine = Math.sin(frame.angle);

  return { ...title, x: cx + dx * cosine - dy * sine - title.width / 2,
    y: cy + dx * sine + dy * cosine - title.height / 2, angle: frame.angle };
}

export function boardFrameTitleBox(title: BoardFrameTitle) {
  const cx = title.x + title.width / 2, cy = title.y + title.height / 2;
  const cosine = Math.abs(Math.cos(title.angle)), sine = Math.abs(Math.sin(title.angle));
  const halfWidth = (title.width * cosine + title.height * sine) / 2;
  const halfHeight = (title.width * sine + title.height * cosine) / 2;

  return { x1: cx - halfWidth, y1: cy - halfHeight, x2: cx + halfWidth, y2: cy + halfHeight };
}

export function pointInsideBoardFrameTitle(point: { x: number; y: number }, title: BoardFrameTitle, threshold: number): boolean {
  const dx = point.x - title.x - title.width / 2, dy = point.y - title.y - title.height / 2;
  const cosine = Math.cos(title.angle), sine = Math.sin(title.angle);
  const x = dx * cosine + dy * sine, y = -dx * sine + dy * cosine;

  return Math.abs(x) <= title.width / 2 + threshold && Math.abs(y) <= title.height / 2 + threshold;
}

export function pointInsideBoardFrame(point: { x: number; y: number }, frame: ExcalidrawFrameLikeElement, zoom: number): boolean {
  if (!(zoom > 0) || frame.width <= 0 || frame.height <= 0) return false;
  const cx = frame.x + frame.width / 2, cy = frame.y + frame.height / 2;
  const cosine = Math.cos(frame.angle), sine = Math.sin(frame.angle);
  const dx = point.x - cx, dy = point.y - cy;
  const x = dx * cosine + dy * sine + frame.width / 2;
  const y = -dx * sine + dy * cosine + frame.height / 2;

  if (x < 0 || x > frame.width || y < 0 || y > frame.height) return false;
  const radius = boardFrameRadius(frame, zoom);

  if (!radius) return true;
  const cornerX = Math.max(radius - x, 0, x - (frame.width - radius));
  const cornerY = Math.max(radius - y, 0, y - (frame.height - radius));

  return cornerX * cornerX + cornerY * cornerY <= radius * radius;
}
