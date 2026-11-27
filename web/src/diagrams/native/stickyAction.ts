import { STICKY_NOTE_COLORS } from '../boardStickyPalette';
import type { FitViewport } from '../boardFit';
import type { createAcceptedBoardWrites } from './acceptedWrites';
import { canStartEdit, CanvasAction, Message, type Model } from './model';

export function createBoardStickyAction(canvas: HTMLCanvasElement, options: {
  active: () => boolean;
  viewport: () => FitViewport | null;
  writes: ReturnType<typeof createAcceptedBoardWrites>;
  message: (message: Message) => void;
}) {
  return (model: Model, color: string, point: { x: number; y: number } | null): boolean => {
    const viewport = options.viewport();

    if (!options.active() || !canStartEdit(model) || model.gesture || model.imageJob || !viewport || viewport.zoom <= 0 ||
        !canvas.clientWidth || !canvas.clientHeight || !STICKY_NOTE_COLORS.some(value => value.id === color)) return false;
    const rect = canvas.getBoundingClientRect();

    const center = point ? { x: (point.x - rect.left) / viewport.zoom - viewport.scrollX,
      y: (point.y - rect.top) / viewport.zoom - viewport.scrollY }
      : { x: canvas.clientWidth / 2 / viewport.zoom - viewport.scrollX,
        y: canvas.clientHeight / 2 / viewport.zoom - viewport.scrollY };

    if (![center.x, center.y].every(Number.isFinite)) return false;
    const accepted = options.writes.stageAction(model, CanvasAction.CreateSticky({ color, center }), viewport.zoom);
    options.message(Message.StickyRequested({ accepted }));

    return true;
  };
}
