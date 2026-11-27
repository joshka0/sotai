/** The collab WebSocket server, closed on shutdown so `app.close()` is not held open by a socket. */
import type * as WS from 'ws';

let server: WS.WebSocketServer | undefined;

export function setCollabServer(next: WS.WebSocketServer): void {
  server = next;
}

export async function closeCollab(): Promise<void> {
  const current = server;
  server = undefined;

  if (!current) return;

  for (const client of current.clients) client.terminate();
  await new Promise<void>((resolve) => current.close(() => resolve()));
}
