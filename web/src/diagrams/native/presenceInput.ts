import type { BoardPointer } from '../boardPresence';
import type { FitViewport } from '../boardFit';

export function attachBoardPresenceInput(canvas: HTMLCanvasElement, options: {
  active: () => boolean;
  viewport: () => FitViewport | null;
  publish: (pointer: BoardPointer | null) => void;
}): () => void {
  const pointer = (event: PointerEvent) => {
    const viewport = options.viewport();

    if (!options.active() || !viewport || !(viewport.zoom > 0)) return;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / viewport.zoom - viewport.scrollX;
    const y = (event.clientY - rect.top) / viewport.zoom - viewport.scrollY;

    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    options.publish({ x, y, tool: 'pointer', button: event.buttons ? 'down' : 'up' });
  };

  const clear = () => { if (options.active()) options.publish(null); };

  const visibility = () => { if (canvas.ownerDocument.hidden) clear(); };

  for (const type of ['pointermove', 'pointerdown', 'pointerup'] as const) canvas.addEventListener(type, pointer);
  canvas.addEventListener('pointerleave', clear);
  canvas.addEventListener('pointercancel', clear);
  canvas.ownerDocument.addEventListener('visibilitychange', visibility);
  canvas.ownerDocument.defaultView?.addEventListener('blur', clear);

  return () => {
    for (const type of ['pointermove', 'pointerdown', 'pointerup'] as const) canvas.removeEventListener(type, pointer);
    canvas.removeEventListener('pointerleave', clear);
    canvas.removeEventListener('pointercancel', clear);
    canvas.ownerDocument.removeEventListener('visibilitychange', visibility);
    canvas.ownerDocument.defaultView?.removeEventListener('blur', clear);
  };
}
