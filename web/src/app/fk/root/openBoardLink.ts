import type { BoardLease } from '../../../diagrams/native/port';
import { BridgeEvent, type IslandBridge } from './bridge';
import { isDocumentRoute } from './documentRoute';

export function openBoardLink(bridge: IslandBridge, lease: BoardLease, element: HTMLElement, id: string, href: string): void {
  if (!bridge.board.linkCurrent(lease, id, href)) return;
  const view = element.ownerDocument.defaultView;

  if (!view) return;
  const target = new URL(href, view.location.href);

  if (target.origin === view.location.origin && !isDocumentRoute(target.pathname)) {
    bridge.send(BridgeEvent.NativeBoardLink({ ...lease, url: target.href }));
  } else view.open(href, '_blank', 'noopener,noreferrer');
}
