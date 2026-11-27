import type { FitViewport } from '../boardFit';
import type { BoardPeer } from '../boardPresence';

export function drawBoardPresence(
  context: CanvasRenderingContext2D, viewport: FitViewport, peers: readonly BoardPeer[], size: { width: number; height: number },
): void {
  for (const peer of peers) {
    if (!peer.cursor) continue;
    const x = peer.cursor.x + viewport.scrollX, y = peer.cursor.y + viewport.scrollY;
    const px = x * viewport.zoom, py = y * viewport.zoom;

    if (![px, py].every(Number.isFinite) || px < -200 || py < -50 || px > size.width + 50 || py > size.height + 50) continue;
    context.save();

    try {
      context.translate(x, y);
      context.scale(1 / viewport.zoom, 1 / viewport.zoom);
      context.fillStyle = '#868e96';
      context.fillStyle = peer.user.color;
      context.strokeStyle = '#ffffff';
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(0, 16);
      context.lineTo(5, 12);
      context.lineTo(9, 19);
      context.lineTo(12, 17);
      context.lineTo(8, 10);
      context.lineTo(15, 10);
      context.closePath();
      context.fill();
      context.stroke();
      context.font = '12px sans-serif';
      context.textBaseline = 'middle';
      let name = '';
      let characters = 0;

      for (const character of peer.user.name) {
        if (characters++ === 128) break;
        name += character;
      }

      const width = context.measureText(name).width;
      context.fillRect(12, 16, width + 12, 20);
      context.fillStyle = '#ffffff';
      context.fillText(name, 18, 26);
    } finally { context.restore(); }
  }
}
