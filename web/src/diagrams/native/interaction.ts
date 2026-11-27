import { getElementBounds, hitElementItself } from '@excalidraw/element';
import { pointFrom, type GlobalPoint } from '@excalidraw/math';
import type { FitViewport } from '../boardFit';
import { boardElementFrame, pointInsideBoardFrame, pointInsideBoardFrameTitle } from '../boardFrame';
import type { BoardStrokeSample } from '../boardFreeDraw';
import { prepareScene } from '../boardScene';
import { createBoardEraserInput } from './eraserInput';
import { boardFrameTitleBounds } from './frameTitles';
import { canEdit, Message, type Model } from './model';

type Scene = ReturnType<typeof prepareScene>;

export interface CompletedGesture {
  pointerId: number;
  model: Model;
  start: { x: number; y: number };
  end: { x: number; y: number };
  target: string | null;
  zoom: number;
  stroke: { samples: readonly BoardStrokeSample[]; simulatePressure: boolean } | null;
  eraser?: readonly string[];
}

export function attachBoardInput(
  canvas: HTMLCanvasElement,
  options: {
    model: () => Model | null;
    scene: () => Scene | null;
    viewport: () => FitViewport | null;
    live: () => boolean;
    send: (message: Message) => void;
    startText: (model: Model, point: { x: number; y: number }) => void;
  },
): {
  active: () => boolean;
  pointerType: () => string | null;
  stroke: () => readonly BoardStrokeSample[] | null;
  cancel: () => number | null;
  takeCompleted: () => CompletedGesture | null;
  close: () => void;
} {
  let pointer: number | null = null;
  let kind: string | null = null;
  let started: Omit<CompletedGesture, 'end' | 'stroke'> | null = null;
  let completed: CompletedGesture | null = null;
  let stroke: { samples: BoardStrokeSample[]; simulatePressure: boolean; invalid: boolean } | null = null;
  let erasing = false;
  const eraser = createBoardEraserInput(canvas, { scene: options.scene, viewport: options.viewport });

  const point = (event: PointerEvent) => {
    const viewport = options.viewport();

    if (!viewport || viewport.zoom <= 0) return null;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / viewport.zoom - viewport.scrollX;
    const y = (event.clientY - rect.top) / viewport.zoom - viewport.scrollY;

    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  };

  const cancel = () => {
    const id = pointer;
    pointer = null;
    kind = null;
    started = null;
    stroke = null;
    erasing = false;
    eraser.cancel();

    if (id !== null) {
      try {
        if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
      } catch {
        /* the pointer is already gone */
      }
    }

    return id;
  };

  const collect = (event: PointerEvent) => {
    if (!stroke) return;
    const location = point(event);

    if (!location || !Number.isFinite(event.pressure) || event.pressure < 0 || event.pressure > 1) {
      stroke.invalid = true;

      return;
    }

    const last = stroke.samples.at(-1);

    if (!last || last.x !== location.x || last.y !== location.y || (!stroke.simulatePressure && last.pressure !== event.pressure)) {
      stroke.samples.push({ ...location, pressure: event.pressure });
    }
  };

  const down = (event: PointerEvent) => {
    const model = options.model();

    if (
      !options.live() ||
      !model ||
      !canEdit(model) ||
      model.tool === 'hand' ||
      model.tool === 'laser' ||
      pointer !== null ||
      !event.isPrimary ||
      event.button !== 0
    )
      return;
    const location = point(event);
    const viewport = options.viewport();

    if (!location || !viewport) return;

    if (model.tool === 'text') {
      event.preventDefault();
      options.startText(model, location);

      return;
    }

    let hit: string | null = null;

    try {
      const scene = options.scene();

      if (!scene) return;
      const probe = pointFrom<GlobalPoint>(location.x, location.y);
      const context = canvas.getContext('2d');

      for (let index = scene.elements.length - 1; index >= 0; index--) {
        const element = scene.elements[index];
        const frame = boardElementFrame(element, scene.map);

        const frameNameBound =
          context && (element.type === 'frame' || element.type === 'magicframe') ? boardFrameTitleBounds(context, element, viewport.zoom) : null;

        if (
          element.locked ||
          (frame && !pointInsideBoardFrame(location, frame, viewport.zoom)) ||
          (!(frameNameBound && pointInsideBoardFrameTitle(location, frameNameBound, 5 / viewport.zoom)) &&
            !hitElementItself({ point: probe, element, threshold: 5 / viewport.zoom, elementsMap: scene.map }))
        )
          continue;
        const owner = element.type === 'text' && element.containerId ? scene.map.get(element.containerId) : element;

        if (owner && !owner.locked) {
          hit = owner.id;
          break;
        }
      }
    } catch {
      options.send(Message.ActionFailed({ reason: 'failed' }));

      return;
    }

    event.preventDefault();
    canvas.focus({ preventScroll: true });
    pointer = event.pointerId;

    try {
      canvas.setPointerCapture(pointer);
    } catch {
      pointer = null;

      return;
    }

    kind = event.pointerType;
    started = { pointerId: event.pointerId, model, start: location, target: hit, zoom: viewport.zoom };

    if (model.tool === 'freedraw') {
      stroke = { samples: [], simulatePressure: event.pointerType !== 'pen', invalid: false };
      collect(event);
    } else if (model.tool === 'eraser') {
      erasing = true;

      if (!eraser.collect(location, event.altKey)) {
        cancel();
        options.send(Message.ActionFailed({ reason: 'failed' }));

        return;
      }
    }

    options.send(Message.PointerDown({ pointerId: event.pointerId, point: location, hit }));
  };

  const move = (event: PointerEvent) => {
    if (pointer !== event.pointerId || !options.live()) return;

    if (stroke || erasing) {
      let events: PointerEvent[] = [];

      try {
        events = event.getCoalescedEvents?.() ?? [];
      } catch {
        /* Use the dispatched event. */
      }

      if (stroke) {
        for (const sample of events) collect(sample);
        collect(event);
      } else {
        const samples = [...events, event].map((sample) => ({ point: point(sample), restore: sample.altKey }));

        if (
          samples.some((sample) => !sample.point) ||
          !eraser.collectMany(samples.flatMap((sample) => (sample.point ? [{ point: sample.point, restore: sample.restore }] : [])))
        ) {
          cancel();
          options.send(Message.PointerCancel({ pointerId: event.pointerId }));
          options.send(Message.ActionFailed({ reason: 'failed' }));

          return;
        }
      }
    }

    const location = point(event);

    if (location) options.send(Message.PointerMove({ pointerId: event.pointerId, point: location }));
  };

  const up = (event: PointerEvent) => {
    if (pointer !== event.pointerId) return;
    const location = point(event);
    const gesture = started;
    collect(event);
    let erased: readonly string[] | undefined;

    if (erasing) {
      if (!location || (!eraser.at(location) && !eraser.collect(location, event.altKey))) {
        cancel();
        options.send(Message.PointerCancel({ pointerId: event.pointerId }));

        if (options.live()) options.send(Message.ActionFailed({ reason: 'failed' }));

        return;
      }

      erased = eraser.finish();
    }

    const finished = stroke;
    cancel();

    if (location && options.live() && gesture && (!finished || (!finished.invalid && finished.samples.length))) {
      completed = {
        ...gesture,
        end: location,
        stroke: finished ? { samples: finished.samples, simulatePressure: finished.simulatePressure } : null,
        ...(erased ? { eraser: erased } : {}),
      };
      options.send(Message.PointerUp({ pointerId: event.pointerId, point: location }));
    } else {
      options.send(Message.PointerCancel({ pointerId: event.pointerId }));

      if (finished?.invalid && options.live()) options.send(Message.ActionFailed({ reason: 'failed' }));
    }
  };

  const lost = (event: PointerEvent) => {
    if (pointer !== event.pointerId) return;
    cancel();
    options.send(Message.PointerCancel({ pointerId: event.pointerId }));
  };

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', lost);
  canvas.addEventListener('lostpointercapture', lost);

  return {
    active: () => pointer !== null,
    pointerType: () => kind,
    stroke: () => (erasing ? eraser.stroke() : (stroke?.samples ?? null)),
    cancel,
    takeCompleted: () => {
      const value = completed;
      completed = null;

      return value;
    },
    close() {
      cancel();
      completed = null;
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', lost);
      canvas.removeEventListener('lostpointercapture', lost);
    },
  };
}

export function drawBoardOverlay(
  context: CanvasRenderingContext2D,
  viewport: FitViewport,
  scene: Scene,
  model: Model,
  stroke: readonly BoardStrokeSample[] | null,
): void {
  const gesture = model.gesture;
  const selected = model.selected ? scene.map.get(model.selected) : undefined;
  const dx = gesture && model.tool === 'select' ? gesture.current.x - gesture.start.x : 0;
  const dy = gesture && model.tool === 'select' ? gesture.current.y - gesture.start.y : 0;
  context.save();
  context.strokeStyle = '#6965db';
  context.lineWidth = 1.5 / viewport.zoom;
  context.setLineDash([5 / viewport.zoom, 3 / viewport.zoom]);

  if (selected) {
    const [x1, y1, x2, y2] = getElementBounds(selected, scene.map);
    context.strokeRect(x1 + dx + viewport.scrollX, y1 + dy + viewport.scrollY, x2 - x1, y2 - y1);
  }

  if ((model.tool === 'freedraw' || model.tool === 'eraser') && stroke?.length) {
    if (model.tool === 'eraser') context.strokeStyle = '#e03131';
    context.setLineDash([]);
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(stroke[0].x + viewport.scrollX, stroke[0].y + viewport.scrollY);

    for (const sample of stroke.slice(1)) context.lineTo(sample.x + viewport.scrollX, sample.y + viewport.scrollY);

    if (stroke.length === 1) context.lineTo(stroke[0].x + viewport.scrollX + 0.001, stroke[0].y + viewport.scrollY + 0.001);
    context.stroke();
  } else if (
    gesture &&
    model.tool !== 'select' &&
    model.tool !== 'hand' &&
    model.tool !== 'laser' &&
    model.tool !== 'freedraw' &&
    model.tool !== 'eraser' &&
    model.tool !== 'text'
  ) {
    const x = Math.min(gesture.start.x, gesture.current.x) + viewport.scrollX;
    const y = Math.min(gesture.start.y, gesture.current.y) + viewport.scrollY;
    const width = Math.abs(gesture.current.x - gesture.start.x);
    const height = Math.abs(gesture.current.y - gesture.start.y);
    context.beginPath();

    if (model.tool === 'line' || model.tool === 'arrow') {
      const startX = gesture.start.x + viewport.scrollX,
        startY = gesture.start.y + viewport.scrollY;

      const endX = gesture.current.x + viewport.scrollX,
        endY = gesture.current.y + viewport.scrollY;

      context.moveTo(startX, startY);
      context.lineTo(endX, endY);

      if (model.tool === 'arrow' && (startX !== endX || startY !== endY)) {
        const angle = Math.atan2(endY - startY, endX - startX),
          size = 10 / viewport.zoom;

        context.moveTo(endX - size * Math.cos(angle - Math.PI / 6), endY - size * Math.sin(angle - Math.PI / 6));
        context.lineTo(endX, endY);
        context.lineTo(endX - size * Math.cos(angle + Math.PI / 6), endY - size * Math.sin(angle + Math.PI / 6));
      }
    } else if (model.tool === 'ellipse') context.ellipse(x + width / 2, y + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
    else if (model.tool === 'diamond') {
      context.moveTo(x + width / 2, y);
      context.lineTo(x + width, y + height / 2);
      context.lineTo(x + width / 2, y + height);
      context.lineTo(x, y + height / 2);
      context.closePath();
    } else context.rect(x, y, width, height);
    context.stroke();
  }

  context.restore();
}
