import type { ExcalidrawElement } from '@excalidraw/element/types';
import type { FitViewport } from '../boardFit';
import type { BoardCollabSession } from '../boardRoom';
import { createBoardCanvasLinks } from './canvasLinks';
import type { Model } from './model';
import { createBoardReactions } from './reactions';

export function createBoardOverlays(canvas: HTMLCanvasElement, options: {
  schedule: () => void;
  toggle: (id: string, emoji: string) => boolean;
  openLink: (id: string, href: string) => void;
}) {
  const reactions = createBoardReactions(canvas, options);
  const links = createBoardCanvasLinks(canvas, options);

  return {
    render(elements: readonly ExcalidrawElement[], viewport: FitViewport, room: BoardCollabSession,
      model: Model | null, editable: boolean, live: boolean) {
      reactions.render(elements, viewport, room, model, editable, live);
      links.render(elements, viewport, model, live);
    },
    closePicker: reactions.closePicker,
    withdraw() { reactions.withdraw(); links.withdraw(); },
    close() { reactions.close(); links.close(); },
  };
}
