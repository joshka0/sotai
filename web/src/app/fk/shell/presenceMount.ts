import { positionMenu } from '../../ui/Menu';
import { BridgeEvent, type IslandBridge } from '../root/bridge';
import { Message } from './model';
import { presenceTriggerId } from './presenceView';

export function mountPresence(element: HTMLElement, bridge: IslandBridge, generation: number, lifetime: number): () => void {
  const signal = bridge.routeSignal(lifetime);
  const trigger = document.getElementById(presenceTriggerId(generation, lifetime));

  if (signal.aborted || !bridge.isRouteCurrent(generation, 'Authenticated', lifetime) || !(trigger instanceof HTMLElement)) {
    element.hidden = true;

    return () => {};
  }

  const current = () => !signal.aborted && bridge.isRouteCurrent(generation, 'Authenticated', lifetime);
  const close = () => { if (current()) bridge.send(BridgeEvent.Shell({ generation, routeLifetime: lifetime, message: Message.PresenceClose() })); };

  const position = () => {
    if (!current() || !element.isConnected || !trigger.isConnected) return;
    const coords = positionMenu(trigger.getBoundingClientRect(), element.getBoundingClientRect(), 'right');
    element.style.top = `${coords.top - 4}px`;
    element.style.left = `${coords.left}px`;
    element.style.visibility = 'visible';
  };

  const key = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };

  const scroll = (event: Event) => { if (!(event.target instanceof Node) || !element.contains(event.target)) close(); };

  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(position);

  const cleanup = () => {
    observer?.disconnect();
    document.removeEventListener('keydown', key);
    window.removeEventListener('scroll', scroll, true);
    window.removeEventListener('resize', close);
    signal.removeEventListener('abort', abort);
  };

  const abort = () => { element.hidden = true; cleanup(); };

  signal.addEventListener('abort', abort, { once: true });
  document.addEventListener('keydown', key);
  window.addEventListener('scroll', scroll, true);
  window.addEventListener('resize', close);
  observer?.observe(element);
  position();

  return cleanup;
}
