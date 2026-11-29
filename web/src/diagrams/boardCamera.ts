import type { FitViewport } from './boardFit';
import type { BoardPoint } from './boardShapes';

const MIN_ZOOM = 0.1;

const MAX_ZOOM = 30;

function valid(viewport: FitViewport): boolean {
  return [viewport.zoom, viewport.scrollX, viewport.scrollY].every(Number.isFinite) && viewport.zoom > 0;
}

export function panBoardViewport(viewport: FitViewport, dx: number, dy: number): FitViewport | null {
  if (!valid(viewport) || ![dx, dy].every(Number.isFinite)) return null;
  const next = { ...viewport, scrollX: viewport.scrollX - dx / viewport.zoom, scrollY: viewport.scrollY - dy / viewport.zoom };

  return valid(next) ? next : null;
}

export function zoomBoardViewport(viewport: FitViewport, zoom: number, anchor: BoardPoint): FitViewport | null {
  if (!valid(viewport) || ![zoom, anchor.x, anchor.y].every(Number.isFinite)) return null;
  const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));

  const next = { zoom: nextZoom, scrollX: viewport.scrollX + anchor.x / nextZoom - anchor.x / viewport.zoom,
    scrollY: viewport.scrollY + anchor.y / nextZoom - anchor.y / viewport.zoom };

  return valid(next) ? next : null;
}
