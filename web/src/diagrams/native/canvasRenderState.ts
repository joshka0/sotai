import type { StaticCanvasRenderConfig } from '@excalidraw/excalidraw/scene/types';
import type { NormalizedZoomValue, StaticCanvasAppState } from '@excalidraw/excalidraw/types';
import type { FitViewport } from '../boardFit';

export function canvasRenderState(viewport: FitViewport, width: number, height: number, background: string,
  imageCache: StaticCanvasRenderConfig['imageCache']): { config: StaticCanvasRenderConfig; state: StaticCanvasAppState } {
  const config: StaticCanvasRenderConfig = {
    canvasBackgroundColor: background, imageCache, renderGrid: false, isExporting: true,
    embedsValidationStatus: new Map(), elementsPendingErasure: new Set(), pendingFlowchartNodes: null,
  };

  const state: StaticCanvasAppState = {
    zoom: { value: viewport.zoom as NormalizedZoomValue }, scrollX: viewport.scrollX, scrollY: viewport.scrollY,
    width, height, viewModeEnabled: true, openDialog: null, editingGroupId: null,
    selectedElementIds: {}, frameToHighlight: null, offsetLeft: 0, offsetTop: 0,
    theme: 'light', pendingImageElementId: null, shouldCacheIgnoreZoom: false,
    viewBackgroundColor: background, exportScale: 1, selectedElementsAreBeingDragged: false,
    gridSize: 20, gridStep: 5, frameRendering: { enabled: true, name: true, outline: true, clip: true },
    currentHoveredFontFamily: null, hoveredElementIds: {}, croppingElementId: null,
  };

  return { config, state };
}
