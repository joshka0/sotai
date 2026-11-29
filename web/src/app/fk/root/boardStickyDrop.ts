import { STICKY_NOTE_DRAG_MIME } from '../../../diagrams/boardStickyPalette';
import type { BoardLease } from '../../../diagrams/native/port';
import type { IslandBridge } from './bridge';

export function attachBoardStickyDrop(canvas: HTMLCanvasElement, bridge: IslandBridge, lease: BoardLease): () => void {
  const current = () => bridge.isRouteCurrent(lease.generation, 'Authenticated', lease.lifetime);

  const drag = (event: DragEvent) => {
    if (!current() || !event.dataTransfer?.types.includes(STICKY_NOTE_DRAG_MIME)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  };

  const drop = (event: DragEvent) => {
    if (!current() || !event.dataTransfer?.types.includes(STICKY_NOTE_DRAG_MIME)) return;
    const color = event.dataTransfer.getData(STICKY_NOTE_DRAG_MIME);

    if (bridge.board.insertSticky(lease, color, { x: event.clientX, y: event.clientY })) event.preventDefault();
  };

  canvas.addEventListener('dragover', drag);
  canvas.addEventListener('drop', drop);

  return () => { canvas.removeEventListener('dragover', drag); canvas.removeEventListener('drop', drop); };
}
