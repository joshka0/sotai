import { zoomBoardViewport } from '../boardCamera';
import { snapshotBoardExport } from '../boardExportPayload';
import { computeFitViewport, sceneBounds, type FitViewport } from '../boardFit';
import { exportFilename } from '../exportFilename';
import type { BoardCollabSession } from '../boardRoom';
import { boardFieldsFromMap, filesFromMap, orderedElementsFromMap } from '../boardYdoc';
import type { createExportControl } from './exportControl';
import type { CameraOperation, ExportFormat, PageInfo } from './model';
import type { CanvasResult } from './port';

export function moveBoardCamera(canvas: HTMLCanvasElement, room: BoardCollabSession, viewport: FitViewport,
  operation: typeof CameraOperation.Type, change: (viewport: FitViewport) => void): CanvasResult {
  const next = operation === 'fit'
    ? computeFitViewport(sceneBounds(orderedElementsFromMap(room.elements)), { width: canvas.clientWidth, height: canvas.clientHeight })
    : zoomBoardViewport(viewport, operation === 'resetZoom' ? 1 : viewport.zoom + (operation === 'zoomIn' ? 0.1 : -0.1),
      { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 });

  if (next) change(next);

  return { type: 'projected' };
}

export function exportBoard(room: BoardCollabSession, page: typeof PageInfo.Type, downloads: ReturnType<typeof createExportControl>,
  format: typeof ExportFormat.Type, attempt: number): CanvasResult {
  try {
    const scene = snapshotBoardExport(orderedElementsFromMap(room.elements), filesFromMap(room.files));

    if (format !== 'png') scene.appState.viewBackgroundColor = boardFieldsFromMap(room.board).viewBackgroundColor ?? '#ffffff';
    downloads.start(scene, format, exportFilename(page, format), attempt);

    return { type: 'projected' };
  } catch { return { type: 'failed', reason: 'failed' }; }
}
