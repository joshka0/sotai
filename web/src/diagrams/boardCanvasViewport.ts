import type { ExcalidrawInitialDataState, NormalizedZoomValue } from '@excalidraw/excalidraw/types';
import { isCanvasMeasured, type CanvasSize } from './boardFit';
import type { readStoredViewport } from './boardViewport';

/** The canvas container's size when it has been laid out, else null (jsdom, a hidden or collapsed container). */
export function measuredCanvasSize(container: HTMLElement | null): CanvasSize | null {
  if (!container) return null;
  const rect = container.getBoundingClientRect();
  const size = { width: rect.width, height: rect.height };

  return isCanvasMeasured(size) ? size : null;
}

/** Best guess for the canvas before it exists: the window. Only used to judge whether a saved viewport still looks at the content. */
export function windowCanvasSize(): CanvasSize {
  return { width: window.innerWidth || 1280, height: window.innerHeight || 800 };
}

/**
 * Merges a saved viewport (if any) into an initialData appState. A stored
 * viewport always wins over Excalidraw's own default view — see
 * boardViewport.ts's docblock for why this lives in localStorage rather than
 * the file. `zoom.value` is a branded NormalizedZoomValue at Excalidraw's own
 * type level; boardViewport.ts stores a plain number (it has no dependency on
 * excalidraw's types), so the re-brand happens here, at the one place that
 * actually needs it.
 */
export function applyStoredViewport(
  appState: ExcalidrawInitialDataState['appState'],
  viewport: ReturnType<typeof readStoredViewport>,
): ExcalidrawInitialDataState['appState'] {
  if (!viewport) return appState;

  return {
    ...appState,
    scrollX: viewport.scrollX,
    scrollY: viewport.scrollY,
    zoom: { value: viewport.zoom as NormalizedZoomValue },
  };
}

