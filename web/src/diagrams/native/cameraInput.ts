import { panBoardViewport, zoomBoardViewport } from '../boardCamera';
import type { FitViewport } from '../boardFit';

export function attachBoardCameraInput(
  canvas: HTMLCanvasElement,
  options: {
    active: () => boolean;
    touchEnabled: () => boolean;
    singlePan: () => boolean;
    mouseEnabled: () => boolean;
    handPan: () => boolean;
    pointerType: () => string | null;
    cancelGesture: () => void;
    viewport: () => FitViewport | null;
    change: (viewport: FitViewport) => void;
  },
): { cancel: () => void; close: () => void } {
  const touches = new Map<number, { x: number; y: number }>();
  let suppress = false;
  let pinch: { x: number; y: number; distance: number } | null = null;
  let space = false;
  let drag: { id: number; x: number; y: number } | null = null;

  const measure = () => {
    const [a, b] = [...touches.values()];

    return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) } : null;
  };

  const clearDrag = () => {
    const id = drag?.id;
    drag = null;

    if (id !== undefined) {
      try {
        if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
      } catch {
        /* The pointer may have ended. */
      }
    }
  };

  const clear = () => {
    clearDrag();
    const ids = [...touches.keys()];
    touches.clear();
    suppress = false;
    pinch = null;
    space = false;

    for (const id of ids) {
      try {
        if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
      } catch {
        /* The pointer may have ended. */
      }
    }
  };

  const capture = (id: number): boolean => {
    try {
      canvas.setPointerCapture(id);

      return true;
    } catch {
      return false;
    }
  };

  const down = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') {
      if (suppress) {
        event.preventDefault();
        event.stopImmediatePropagation();
      } else if (
        !drag &&
        !touches.size &&
        options.active() &&
        options.touchEnabled() &&
        options.mouseEnabled() &&
        event.isPrimary &&
        !event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        (event.button === 1 || (event.button === 0 && (space || options.handPan())))
      ) {
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY };

        if (!capture(event.pointerId)) {
          drag = null;

          return;
        }

        canvas.focus({ preventScroll: true });
        event.preventDefault();
        event.stopImmediatePropagation();
      }

      return;
    }

    if (!options.touchEnabled()) {
      clear();

      return;
    }

    if (options.pointerType() === 'pen' || drag) return;
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (suppress) {
      event.preventDefault();
      event.stopImmediatePropagation();

      return;
    }

    if (touches.size === 2) {
      options.cancelGesture();
      suppress = true;
      pinch = measure();

      for (const id of touches.keys()) capture(id);
      event.preventDefault();
      event.stopImmediatePropagation();
    } else if (options.singlePan()) {
      capture(event.pointerId);
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };

  const move = (event: PointerEvent) => {
    if (drag?.id === event.pointerId) {
      if (!options.active() || !options.touchEnabled() || !options.mouseEnabled()) {
        clearDrag();

        return;
      }

      const viewport = options.viewport();
      const moved = viewport && panBoardViewport(viewport, drag.x - event.clientX, drag.y - event.clientY);
      drag.x = event.clientX;
      drag.y = event.clientY;

      if (moved) options.change(moved);
      event.preventDefault();
      event.stopImmediatePropagation();

      return;
    }

    const previous = touches.get(event.pointerId);

    if (!previous) return;

    if (!options.touchEnabled()) {
      clear();

      return;
    }

    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const viewport = options.viewport();

    if (suppress) {
      const next = measure();

      if (viewport && pinch && next && pinch.distance > 0 && next.distance > 0) {
        const rect = canvas.getBoundingClientRect();
        const zoomed = zoomBoardViewport(viewport, (viewport.zoom * next.distance) / pinch.distance, { x: pinch.x - rect.left, y: pinch.y - rect.top });
        const moved = zoomed && panBoardViewport(zoomed, pinch.x - next.x, pinch.y - next.y);

        if (moved) options.change(moved);
      }

      pinch = next;
      event.preventDefault();
      event.stopImmediatePropagation();
    } else if (viewport && options.singlePan()) {
      const moved = panBoardViewport(viewport, previous.x - event.clientX, previous.y - event.clientY);

      if (moved) options.change(moved);
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };

  const up = (event: PointerEvent) => {
    if (drag?.id === event.pointerId) {
      clearDrag();
      event.preventDefault();
      event.stopImmediatePropagation();

      return;
    }

    if (!touches.delete(event.pointerId)) return;

    if (suppress) {
      pinch = null;
      event.preventDefault();
      event.stopImmediatePropagation();

      if (!touches.size) clear();
    }
  };

  const wheel = (event: WheelEvent) => {
    const viewport = options.viewport();

    if (!viewport || !options.active()) return;
    event.preventDefault();
    let next: FitViewport | null;

    if (event.metaKey || event.ctrlKey) {
      const delta = Math.max(-10, Math.min(10, event.deltaY));

      const adjusted =
        viewport.zoom - delta / 100 + Math.log10(Math.max(1, viewport.zoom)) * -Math.sign(event.deltaY) * Math.min(1, Math.abs(event.deltaY) / 20);

      const rect = canvas.getBoundingClientRect();
      next = zoomBoardViewport(viewport, adjusted, { x: event.clientX - rect.left, y: event.clientY - rect.top });
    } else {
      next = event.shiftKey ? panBoardViewport(viewport, event.deltaY || event.deltaX, 0) : panBoardViewport(viewport, event.deltaX, event.deltaY);
    }

    if (next) options.change(next);
  };

  const keydown = (event: KeyboardEvent) => {
    if (
      event.target !== canvas ||
      event.code !== 'Space' ||
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      !options.active() ||
      !options.touchEnabled() ||
      !options.mouseEnabled()
    )
      return;
    space = true;
    event.preventDefault();
  };

  const keyup = (event: KeyboardEvent) => {
    if (event.code === 'Space') space = false;
  };

  const lost = (event: PointerEvent) => {
    if (drag?.id === event.pointerId) drag = null;

    if (touches.has(event.pointerId)) clear();
  };

  const blur = () => clear();
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('pointerdown', down, true);
  canvas.addEventListener('pointermove', move, true);
  canvas.addEventListener('pointerup', up, true);
  canvas.addEventListener('pointercancel', up, true);
  canvas.addEventListener('lostpointercapture', lost);
  canvas.addEventListener('keydown', keydown);
  canvas.addEventListener('keyup', keyup);
  canvas.addEventListener('blur', blur);

  return {
    cancel: clear,
    close() {
      clear();
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('pointerdown', down, true);
      canvas.removeEventListener('pointermove', move, true);
      canvas.removeEventListener('pointerup', up, true);
      canvas.removeEventListener('pointercancel', up, true);
      canvas.removeEventListener('lostpointercapture', lost);
      canvas.removeEventListener('keydown', keydown);
      canvas.removeEventListener('keyup', keyup);
      canvas.removeEventListener('blur', blur);
    },
  };
}
