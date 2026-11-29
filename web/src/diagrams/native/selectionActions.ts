import type { FitViewport } from '../boardFit';
import type { createAcceptedBoardWrites } from './acceptedWrites';
import { createBoardStickyAction } from './stickyAction';
import { canStartEdit, CanvasAction, Message, type Model } from './model';

export function createBoardSelectionActions(options: {
  canvas: HTMLCanvasElement;
  viewport: () => FitViewport | null;
  active: () => boolean;
  writes: ReturnType<typeof createAcceptedBoardWrites>;
  message: (message: Message) => void;
}) {
  return {
    insertSticky: createBoardStickyAction(options.canvas, options),
    deleteSelection(model: Model): boolean {
      if (!options.active() || !canStartEdit(model) || model.gesture || model.imageJob || !model.selected) return false;
      const accepted = options.writes.stageDelete(model, model.selected);
      options.message(Message.DeleteSelected({ accepted, id: model.selected }));

      return true;
    },
    duplicateSelection(model: Model): boolean {
      if (!options.active() || !canStartEdit(model) || model.gesture || model.imageJob || !model.selected) return false;
      const accepted = options.writes.stageAction(model, CanvasAction.Duplicate({ id: model.selected }), 1);
      options.message(Message.DuplicateSelected({ accepted, id: model.selected }));

      return true;
    },
    connectTarget(model: Model, id: string): boolean {
      const from = model.connectionFrom;

      if (!options.active() || !canStartEdit(model) || model.gesture || model.imageJob || model.pendingEdits.length || !from || from === id ||
          !model.elementListOpen || !model.elements.some(element => element.id === from && element.connectable) ||
          !model.elements.some(element => element.id === id && element.connectable)) return false;
      const accepted = options.writes.stageAction(model, CanvasAction.Connect({ from, to: id }), 1);
      options.message(Message.ConnectionRequested({ accepted }));

      return true;
    },
  };
}
