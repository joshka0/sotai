import { getElementBounds, hitElementItself } from '@excalidraw/element';
import { pointFrom, type GlobalPoint } from '@excalidraw/math';
import { updateBoardEraserTargets } from '../boardEraser';
import { sampleBoardEraserSegment } from '../boardEraserPath';
import { boardElementFrame, boardFrameTitleBox, pointInsideBoardFrame, pointInsideBoardFrameTitle } from '../boardFrame';
import type { BoardStrokeSample } from '../boardFreeDraw';
import type { FitViewport } from '../boardFit';
import type { prepareScene } from '../boardScene';
import type { BoardPoint } from '../boardShapes';
import { boardFrameTitleBounds } from './frameTitles';

export function createBoardEraserInput(
  canvas: HTMLCanvasElement,
  options: {
    scene: () => ReturnType<typeof prepareScene> | null;
    viewport: () => FitViewport | null;
  },
) {
  let last: BoardPoint | null = null;
  let selected: readonly string[] = [];
  let trace: BoardStrokeSample[] = [];

  const cancel = () => {
    last = null;
    selected = [];
    trace = [];
  };

  const collectMany = (samples: readonly { point: BoardPoint; restore: boolean }[]): boolean => {
    if (!samples.length) return true;
    const scene = options.scene();
    const viewport = options.viewport();
    const rect = canvas.getBoundingClientRect();

    if (!scene || !viewport || viewport.zoom <= 0 || rect.width <= 0 || rect.height <= 0) return false;
    const threshold = 5 / viewport.zoom;

    const bounds = {
      minX: -viewport.scrollX - threshold,
      minY: -viewport.scrollY - threshold,
      maxX: rect.width / viewport.zoom - viewport.scrollX + threshold,
      maxY: rect.height / viewport.zoom - viewport.scrollY + threshold,
    };

    try {
      const context = canvas.getContext('2d');

      const candidates = scene.elements.map((element) => {
        const [x1, y1, x2, y2] = getElementBounds(element, scene.map);
        const title = context && (element.type === 'frame' || element.type === 'magicframe') ? boardFrameTitleBounds(context, element, viewport.zoom) : null;
        const titleBox = title && boardFrameTitleBox(title);

        return {
          element,
          frame: boardElementFrame(element, scene.map),
          title,
          x1: Math.min(x1, titleBox?.x1 ?? x1) - threshold,
          y1: Math.min(y1, titleBox?.y1 ?? y1) - threshold,
          x2: Math.max(x2, titleBox?.x2 ?? x2) + threshold,
          y2: Math.max(y2, titleBox?.y2 ?? y2) + threshold,
        };
      });

      let hits = new Set<string>();
      let restore = samples[0].restore;

      const apply = () => {
        const result = updateBoardEraserTargets(scene.elements, selected, [...hits], restore);

        if (result.type === 'invalid') return false;
        selected = result.ids;
        hits = new Set();

        return true;
      };

      for (const sample of samples) {
        if (sample.restore !== restore) {
          if (!apply()) return false;
          restore = sample.restore;
        }

        const points = sampleBoardEraserSegment(last ?? sample.point, sample.point, bounds, threshold);

        if (!points) return false;

        for (const location of points) {
          const probe = pointFrom<GlobalPoint>(location.x, location.y);

          for (const candidate of candidates) {
            if (
              location.x < candidate.x1 ||
              location.x > candidate.x2 ||
              location.y < candidate.y1 ||
              location.y > candidate.y2 ||
              (candidate.frame && !pointInsideBoardFrame(location, candidate.frame, viewport.zoom))
            )
              continue;

            if (
              (candidate.title && pointInsideBoardFrameTitle(location, candidate.title, threshold)) ||
              hitElementItself({ point: probe, element: candidate.element, threshold, elementsMap: scene.map })
            ) {
              hits.add(candidate.element.id);
            }
          }
        }

        last = sample.point;
        trace.push({ ...sample.point, pressure: 0.5 });
      }

      if (trace.length > 160) trace = trace.slice(-160);

      return apply();
    } catch {
      return false;
    }
  };

  return {
    collect: (point: BoardPoint, restore: boolean) => collectMany([{ point, restore }]),
    collectMany,
    at: (point: BoardPoint) => last?.x === point.x && last.y === point.y,
    stroke: () => trace,
    finish: () => {
      const result = selected;
      cancel();

      return result;
    },
    cancel,
  };
}
