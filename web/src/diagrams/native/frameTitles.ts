import { FRAME_STYLE } from '@excalidraw/common';
import { getFrameLikeTitle } from '@excalidraw/element';
import type { ExcalidrawElement, ExcalidrawFrameLikeElement } from '@excalidraw/element/types';
import type { FitViewport } from '../boardFit';
import { rotateBoardFrameTitle } from '../boardFrame';

function titleLayout(context: CanvasRenderingContext2D, frame: ExcalidrawFrameLikeElement, zoom: number) {
  const maxWidth = frame.width / zoom;

  if (!(maxWidth > 0)) return null;
  const title = getFrameLikeTitle(frame);
  let text = title;

  if (context.measureText(title).width > maxWidth) {
    const characters = Array.from(title);
    let low = 0, high = characters.length;

    while (low < high) {
      const mid = Math.ceil((low + high) / 2);

      if (context.measureText(`${characters.slice(0, mid).join('')}…`).width <= maxWidth) low = mid;
      else high = mid - 1;
    }

    text = low ? `${characters.slice(0, low).join('')}…` : context.measureText('…').width <= maxWidth ? '…' : '';
  }

  if (!text) return null;
  const height = FRAME_STYLE.nameFontSize * FRAME_STYLE.nameLineHeight / zoom;

  return { text, ...rotateBoardFrameTitle(frame, { x: frame.x, y: frame.y - FRAME_STYLE.nameOffsetY / zoom - height,
    width: context.measureText(text).width, height }) };
}

function useTitleFont<T>(context: CanvasRenderingContext2D, zoom: number, use: () => T): T {
  context.save();

  try {
    context.font = `${FRAME_STYLE.nameFontSize / zoom}px Assistant, sans-serif`;

    return use();
  } finally { context.restore(); }
}

export function boardFrameTitleBounds(context: CanvasRenderingContext2D, frame: ExcalidrawFrameLikeElement, zoom: number) {
  return useTitleFont(context, zoom, () => titleLayout(context, frame, zoom));
}

export function drawBoardFrameTitles(context: CanvasRenderingContext2D, elements: readonly ExcalidrawElement[], viewport: FitViewport): void {
  useTitleFont(context, viewport.zoom, () => {
    context.fillStyle = FRAME_STYLE.nameColorLightTheme;
    context.textAlign = 'start';
    context.textBaseline = 'bottom';

    for (const element of elements) {
      if (element.type !== 'frame' && element.type !== 'magicframe') continue;
      const title = titleLayout(context, element, viewport.zoom);

      if (title) {
        context.save();
        context.translate(title.x + title.width / 2 + viewport.scrollX, title.y + title.height / 2 + viewport.scrollY);
        context.rotate(title.angle);
        context.fillText(title.text, -title.width / 2, title.height / 2);
        context.restore();
      }
    }
  });
}
