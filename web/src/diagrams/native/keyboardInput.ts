import type { FitViewport } from '../boardFit';
import { boardToolForShortcut } from '../boardToolShortcuts';
import type { BoardEdit } from './editor';
import { canStartEdit, canUseLaser, CanvasAction, type Model } from './model';

export function attachBoardKeyboardInput(
  canvas: HTMLCanvasElement,
  options: {
    model: () => Model | null;
    active: () => boolean;
    viewport: () => FitViewport | null;
    create: (model: Model, action: BoardEdit, zoom: number) => void;
    startText: (model: Model, point: { x: number; y: number }) => void;
    move: (model: Model, id: string, dx: number, dy: number) => boolean;
    deleteSelection: (model: Model) => boolean;
    duplicateSelection: (model: Model) => boolean;
    setTool: (tool: Model['tool']) => void;
    toggleTool: (tool: 'hand' | 'eraser' | 'laser') => void;
  },
): () => void {
  const keydown = (event: KeyboardEvent) => {
    if (event.target !== canvas || event.defaultPrevented || event.isComposing || event.altKey) return;
    const model = options.model();

    if (!options.active() || !model || model.gesture || model.imageJob) return;

    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && event.key.toLowerCase() === 'k' && canUseLaser(model)) {
      options.toggleTool('laser');
      event.preventDefault();

      return;
    }

    if (!canStartEdit(model)) return;

    if (event.ctrlKey || event.metaKey) {
      if (!event.shiftKey && event.key.toLowerCase() === 'd' && options.duplicateSelection(model)) event.preventDefault();

      return;
    }

    const tool = !event.shiftKey ? boardToolForShortcut(event.key) : null;

    if (tool) {
      if (tool === 'hand' && event.key.toLowerCase() === 'h') options.toggleTool('hand');
      else if (tool === 'eraser' && event.key.toLowerCase() === 'e') options.toggleTool('eraser');
      else options.setTool(tool);
      event.preventDefault();

      return;
    }

    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      model.tool !== 'select' &&
      model.tool !== 'hand' &&
      model.tool !== 'eraser' &&
      model.tool !== 'laser' &&
      model.tool !== 'freedraw'
    ) {
      const viewport = options.viewport();

      if (!viewport || viewport.zoom <= 0) return;
      const center = { x: canvas.clientWidth / 2 / viewport.zoom - viewport.scrollX, y: canvas.clientHeight / 2 / viewport.zoom - viewport.scrollY };

      if (model.tool === 'text') options.startText(model, center);
      else {
        const start = { x: center.x - 80, y: center.y - 50 };

        const action =
          model.tool === 'frame'
            ? CanvasAction.CreateFrame({ start: { x: center.x - 120, y: center.y - 80 }, end: { x: center.x + 120, y: center.y + 80 } })
            : model.tool === 'line' || model.tool === 'arrow'
              ? CanvasAction.CreateLinear({ tool: model.tool, start: { x: center.x - 80, y: center.y }, end: { x: center.x + 80, y: center.y } })
              : CanvasAction.Create({ shape: model.tool, start, end: { x: center.x + 80, y: center.y + 50 } });

        options.create(model, action, viewport.zoom);
      }

      event.preventDefault();

      return;
    }

    if (model.tool !== 'select' || !model.selected) return;

    if (!event.shiftKey && (event.key === 'Delete' || event.key === 'Backspace')) {
      if (options.deleteSelection(model)) event.preventDefault();

      return;
    }

    const step = event.shiftKey ? 10 : 1;

    const delta =
      event.key === 'ArrowLeft'
        ? { x: -step, y: 0 }
        : event.key === 'ArrowRight'
          ? { x: step, y: 0 }
          : event.key === 'ArrowUp'
            ? { x: 0, y: -step }
            : event.key === 'ArrowDown'
              ? { x: 0, y: step }
              : null;

    if (delta && options.move(model, model.selected, delta.x, delta.y)) event.preventDefault();
  };

  canvas.addEventListener('keydown', keydown);

  return () => canvas.removeEventListener('keydown', keydown);
}
