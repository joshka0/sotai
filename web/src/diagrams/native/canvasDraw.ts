import type { TextMetricsProvider } from '@excalidraw/element';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import type { ColorScheme } from '../colorScheme';
import { boardElementList } from '../boardElementList';
import { focusBoardElement } from '../boardElementFocus';
import { computeFitViewport, isCanvasMeasured, sceneBounds, viewportShowsContent, type FitViewport } from '../boardFit';
import { readBoardPeers, type BoardPointer } from '../boardPresence';
import type { BoardCollabSession } from '../boardRoom';
import { prepareScene } from '../boardScene';
import { readStoredViewport } from '../boardViewport';
import { filesFromMap, orderedElementsFromMap } from '../boardYdoc';
import type { createBoardFontGate } from './fontGate';
import type { createBoardImageCache } from './imageCache';
import { drawBoardOverlay } from './interaction';
import { Message, type Model } from './model';
import { paintBoardCanvas } from './paintCanvas';
import { drawBoardPresence } from './presenceDraw';
import { createBoardLaserTrails } from './laserTrails';
import type { BoardStrokeSample } from '../boardFreeDraw';
import type { ExcalidrawElement } from '@excalidraw/element/types';

export function createBoardCanvasDrawing(options: {
  canvas: HTMLCanvasElement;
  pageId: string;
  context: CanvasRenderingContext2D | null;
  roughCanvas: RoughCanvas;
  metrics: TextMetricsProvider;
  idleMetrics: TextMetricsProvider;
  fonts: ReturnType<typeof createBoardFontGate>;
  images: ReturnType<typeof createBoardImageCache>;
  active: () => boolean;
  synced: () => boolean;
  room: () => BoardCollabSession | null;
  live: () => boolean;
  projection: () => Model | null;
  sceneVersion: () => number;
  viewport: () => FitViewport | null;
  theme: () => ColorScheme;
  setViewport: (viewport: FitViewport) => void;
  focused: (viewport: FitViewport) => void;
  focusBlocked: () => boolean;
  stroke: () => readonly BoardStrokeSample[] | null;
  positionText: () => void;
  afterDraw: (elements: readonly ExcalidrawElement[], viewport: FitViewport, room: BoardCollabSession) => void;
  message: (message: Message) => void;
  ready: () => void;
  failed: () => void;
}) {
  let listedVersion = -1;
  let listed = '';
  let announced = false;
  let hintOpen = false;
  let autoFit = false;
  let waitingForFit = false;
  let fittedSize: { width: number; height: number } | null = null;
  const laserTrails = createBoardLaserTrails(options.canvas);
  let focusRequest: { id: string; search: string } | null = null;
  let focusedTarget: { id: string; search: string; width: number; height: number } | null = null;

  const draw = () => {
    const { canvas, context, roughCanvas, metrics, idleMetrics, images, fonts } = options;
    const currentRoom = options.room();

    if (!options.active() || !currentRoom || !context || !options.synced()) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    if (width < 1 || height < 1) return;

    try {
      images.update(filesFromMap(currentRoom.files));
      const scene = prepareScene(orderedElementsFromMap(currentRoom.elements));
      const { elements } = scene;

      if (!fonts.ensure(elements)) return;
      const projection = options.projection();
      const sceneVersion = options.sceneVersion();

      if (projection?.elementListOpen && listedVersion !== sceneVersion) {
        listedVersion = sceneVersion;
        const entries = boardElementList(elements, canvas.ownerDocument.baseURI);
        const key = JSON.stringify(entries);

        if (key !== listed) { listed = key; options.message(Message.ElementsChanged({ elements: entries })); }
      }

      const size = { width, height };
      const bounds = sceneBounds(elements);
      let viewport = options.viewport();

      if (!viewport) {
        if (!isCanvasMeasured({ width, height })) return;
        const saved = readStoredViewport(options.pageId);

        if (saved && viewportShowsContent(saved, bounds, size)) viewport = saved;
        else {
          const fitted = computeFitViewport(bounds, size);
          viewport = fitted ?? { zoom: 1, scrollX: 0, scrollY: 0 };
          autoFit = true;
          waitingForFit = !fitted;

          if (fitted) fittedSize = size;
        }

        options.setViewport(viewport);
        options.message(Message.CameraChanged({ zoom: viewport.zoom }));
      } else if (autoFit && ((waitingForFit && bounds) ||
          fittedSize?.width !== width || fittedSize?.height !== height)) {
        const fitted = computeFitViewport(bounds, size);

        if (fitted) {
          viewport = fitted;
          options.setViewport(viewport);
          waitingForFit = false;
          fittedSize = size;
          options.message(Message.CameraChanged({ zoom: viewport.zoom }));
        }
      }

      const search = canvas.ownerDocument.defaultView?.location.search;

      if (focusRequest && search !== focusRequest.search) focusRequest = null;

      if (focusedTarget && search !== focusedTarget.search) focusedTarget = null;

      if (!focusRequest && focusedTarget && (focusedTarget.width !== width || focusedTarget.height !== height)) {
        focusRequest = { id: focusedTarget.id, search: focusedTarget.search };
      }

      if (focusRequest && options.live() && !options.focusBlocked()) {
        const request = focusRequest;
        const result = focusBoardElement(elements, request.id, size);

        if (result.type !== 'unmeasured') {
          focusRequest = null;
          focusedTarget = null;

          if (result.type === 'focused') {
            viewport = result.viewport;
            options.focused(viewport);
            focusedTarget = { ...request, width, height };
          }

          options.message(Message.FocusResult({ search: request.search, status: result.type === 'focused' ? 'focused' : result.type === 'missing' ? 'missing' : 'failed' }));
        }
      }

      if (!options.active() || options.room() !== currentRoom) return;
      options.positionText();
      paintBoardCanvas({
        canvas, context, roughCanvas, scene, viewport, width, height, board: currentRoom.board,
        imageCache: images.imageCache, metrics, idleMetrics, theme: options.theme(),
        overlay: (context, currentViewport, scene) => {
          const currentProjection = options.projection();

          if (currentProjection && options.live()) drawBoardOverlay(context, currentViewport, scene, currentProjection, options.stroke());

          if (options.live()) {
            const peers = readBoardPeers(currentRoom.awareness);
            laserTrails.render(currentViewport, peers);
            drawBoardPresence(context, currentViewport, peers, { width, height });
          }
        },
      });
      options.afterDraw(elements, viewport, currentRoom);

      if (!announced && options.active()) {
        announced = true;
        hintOpen = currentRoom.elements.size === 0;
        options.message(Message.InitialScene({ empty: hintOpen }));
        options.ready();
      }
    } catch {
      options.failed();
    }
  };

  return {
    draw,
    sceneChanged() {
      if (hintOpen && options.room()?.elements.size) {
        hintOpen = false;
        options.message(Message.SceneEdited());
      }
    },
    pointer(value: BoardPointer | null, held: boolean): BoardPointer | null {
      const room = options.room();
      const laser = options.projection()?.tool === 'laser';
      const pointer: BoardPointer | null = value && laser ? { ...value, tool: 'laser', button: held ? 'down' : 'up' } : value;
      laserTrails.local(pointer?.tool === 'laser' && room && options.live() && options.active()
        ? { clientId: room.awareness.clientID, user: { ...room.user, color: 'red' }, cursor: pointer } : null);

      return pointer;
    },
    withdraw() { laserTrails.clear(); },
    close() { laserTrails.close(); },
    focus(id: string, search: string) { focusRequest = { id, search }; focusedTarget = null; },
    stopAutoFit() { autoFit = false; waitingForFit = false; focusRequest = null; focusedTarget = null; },
  };
}
