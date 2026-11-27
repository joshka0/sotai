import { elementWithCanvasCache, IMAGE_INVERT_FILTER, pathsCache, renderElement, ShapeCache, type TextMetricsProvider } from '@excalidraw/element';
import type { NonDeletedSceneElementsMap } from '@excalidraw/element/types';
import type { RenderableElementsMap, StaticCanvasRenderConfig } from '@excalidraw/excalidraw/scene/types';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import type { FitViewport } from '../boardFit';
import type { ColorScheme } from '../colorScheme';
import type { BoardCollabSession } from '../boardRoom';
import type { prepareScene } from '../boardScene';
import { withBoardTextMetrics } from '../boardTextMetrics';
import { boardFieldsFromMap } from '../boardYdoc';
import { canvasRenderState } from './canvasRenderState';
import { clipBoardFrame, rotateBoardFrameOutline } from './frameClip';
import { drawBoardFrameTitles } from './frameTitles';

interface PaintBoardCanvas {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  roughCanvas: RoughCanvas;
  scene: ReturnType<typeof prepareScene>;
  viewport: FitViewport;
  width: number;
  height: number;
  board: BoardCollabSession['board'];
  imageCache: StaticCanvasRenderConfig['imageCache'];
  metrics: TextMetricsProvider;
  idleMetrics: TextMetricsProvider;
  theme: ColorScheme;
  overlay: (context: CanvasRenderingContext2D, viewport: FitViewport, scene: ReturnType<typeof prepareScene>) => void;
}

export function paintBoardCanvas({ canvas, context, roughCanvas, scene, viewport, width, height, board,
  imageCache, metrics, idleMetrics, theme, overlay }: PaintBoardCanvas): void {
  const { elements, map } = scene;
  // The renderer brands its maps; these contain only normalized, live elements.
  const renderable = map as RenderableElementsMap;
  const all = map as NonDeletedSceneElementsMap;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const background = boardFieldsFromMap(board).viewBackgroundColor ?? '#ffffff';
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.setTransform(ratio * viewport.zoom, 0, 0, ratio * viewport.zoom, 0, 0);
  const { config, state } = canvasRenderState(viewport, width, height, background, imageCache);

  try {
    const currentViewport = viewport;
    withBoardTextMetrics(metrics, idleMetrics, elements, () => {
      for (const element of elements) {
        context.save();

        try {
          clipBoardFrame(context, element, map, currentViewport);
          rotateBoardFrameOutline(context, element, currentViewport);
          const image = element.type === 'image' && element.fileId ? imageCache.get(element.fileId) : null;

          if (theme === 'dark' && image && image.mimeType !== 'image/svg+xml') context.filter = IMAGE_INVERT_FILTER;
          renderElement(element, renderable, all, roughCanvas, context, config, state);
        } finally { context.restore(); }
      }

      drawBoardFrameTitles(context, elements, currentViewport);
      overlay(context, currentViewport, scene);
    });
  } finally {
    for (const element of elements) {
      ShapeCache.delete(element);
      elementWithCanvasCache.delete(element);

      if (element.type === 'freedraw') pathsCache.delete(element);
    }
  }
}
