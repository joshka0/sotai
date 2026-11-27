import { elementWithCanvasCache, getBoundTextElement, pathsCache, renderElement, ShapeCache } from '@excalidraw/element';
import type { ExcalidrawElement, NonDeletedExcalidrawElement, NonDeletedSceneElementsMap } from '@excalidraw/element/types';
import type { RenderableElementsMap, StaticCanvasRenderConfig } from '@excalidraw/excalidraw/scene/types';
import type { NormalizedZoomValue, StaticCanvasAppState } from '@excalidraw/excalidraw/types';
import rough from 'roughjs/bin/rough';
import type { BoardExportScene } from '../boardExportPayload';
import { loadExportImages } from './exportImages';
import { exportEmbeddableLabel } from './exportLabel';
import { withExportFonts, type ExportSubset } from './exportFonts';
import { clipBoardFrame, rotateBoardFrameOutline } from './frameClip';
import { withExportDrawing, type ExportDrawing } from './exportScene';
import { withExportFontContext, type ExportTypography } from './exportTypography';

function live(element: ExcalidrawElement): element is NonDeletedExcalidrawElement {
  return element.isDeleted === false;
}

function drawPng(canvas: HTMLCanvasElement, drawing: ExportDrawing, imageCache: StaticCanvasRenderConfig['imageCache']): void {
  canvas.width = Math.ceil(drawing.width * 2);
  canvas.height = Math.ceil(drawing.height * 2);
  const canvasContext = canvas.getContext('2d');

  if (!canvasContext || !canvas.width || !canvas.height) throw new Error('Board canvas is unavailable for export');
  const context = drawing.typography ? withExportFontContext(canvasContext, drawing.typography) : canvasContext;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.setTransform(2, 0, 0, 2, 0, 0);

  const config: StaticCanvasRenderConfig = {
    canvasBackgroundColor: '#ffffff',
    imageCache,
    renderGrid: false,
    isExporting: true,
    embedsValidationStatus: new Map(),
    elementsPendingErasure: new Set(),
    pendingFlowchartNodes: null,
  };

  const state: StaticCanvasAppState = {
    zoom: { value: 1 as NormalizedZoomValue },
    scrollX: drawing.offsetX,
    scrollY: drawing.offsetY,
    width: drawing.width,
    height: drawing.height,
    viewModeEnabled: true,
    openDialog: null,
    editingGroupId: null,
    selectedElementIds: {},
    frameToHighlight: null,
    offsetLeft: 0,
    offsetTop: 0,
    theme: 'light',
    pendingImageElementId: null,
    shouldCacheIgnoreZoom: false,
    viewBackgroundColor: '#ffffff',
    exportScale: 2,
    selectedElementsAreBeingDragged: false,
    gridSize: 20,
    gridStep: 5,
    frameRendering: { enabled: true, name: true, outline: true, clip: true },
    currentHoveredFontFamily: null,
    hoveredElementIds: {},
    croppingElementId: null,
  };

  // The renderer brands its maps; these contain the prepared, live scene.
  const renderable = drawing.map as RenderableElementsMap;
  const all = drawing.map as NonDeletedSceneElementsMap;
  const rc = rough.canvas(canvas);

  const paint = (element: NonDeletedExcalidrawElement) => {
    context.save();

    try {
      clipBoardFrame(context, element, drawing.map, { scrollX: drawing.offsetX, scrollY: drawing.offsetY, zoom: 1 });
      context.save();

      try {
        rotateBoardFrameOutline(context, element, { scrollX: drawing.offsetX, scrollY: drawing.offsetY });
        renderElement(element, renderable, all, rc, context, config, state);
      } finally {
        context.restore();
      }

      if (element.type === 'iframe' || element.type === 'embeddable') {
        renderElement(exportEmbeddableLabel(element, drawing.typography), renderable, all, rc, context, config, state);
      } else {
        const label = getBoundTextElement(element, drawing.map);

        if (label && live(label)) renderElement(label, renderable, all, rc, context, config, state);
      }
    } finally {
      context.restore();
    }
  };

  try {
    for (const element of drawing.elements) {
      if (!live(element) || element.type === 'iframe' || element.type === 'embeddable') continue;

      if (element.type === 'text' && element.containerId && drawing.map.has(element.containerId)) continue;
      paint(element);
    }

    for (const element of drawing.elements) {
      if (live(element) && (element.type === 'iframe' || element.type === 'embeddable')) paint(element);
    }
  } finally {
    for (const element of drawing.elements) {
      ShapeCache.delete(element);
      elementWithCanvasCache.delete(element);

      if (element.type === 'freedraw') pathsCache.delete(element);
    }
  }
}

function pngBlob(canvas: HTMLCanvasElement, signal: AbortSignal): Promise<Blob> {
  return new Promise((resolve, reject) => {
    let settled = false;

    const finish = (blob: Blob | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);

      if (signal.aborted) reject(new DOMException('Board export was cancelled', 'AbortError'));
      else if (!blob) reject(new Error('Board PNG could not be encoded'));
      else resolve(blob);
    };

    const abort = () => finish(null);
    const timer = setTimeout(() => finish(null), 30_000);

    if (signal.aborted) {
      abort();

      return;
    }

    signal.addEventListener('abort', abort, { once: true });

    try {
      canvas.toBlob(finish, 'image/png');
    } catch {
      finish(null);
    }
  });
}

export async function renderBoardPng(
  scene: BoardExportScene,
  doc: Document,
  signal: AbortSignal,
  typography?: ExportTypography,
  fonts: readonly ExportSubset[] = [],
): Promise<Blob> {
  const images = await loadExportImages(scene, doc, signal);
  const canvas = doc.createElement('canvas');

  try {
    if (signal.aborted) throw new DOMException('Board export was cancelled', 'AbortError');
    withExportFonts(doc, fonts, () => withExportDrawing(scene, doc, (drawing) => drawPng(canvas, drawing, images.cache), typography));

    if (signal.aborted) throw new DOMException('Board export was cancelled', 'AbortError');

    return await pngBlob(canvas, signal);
  } finally {
    images.close();
    canvas.width = 1;
    canvas.height = 1;
  }
}
