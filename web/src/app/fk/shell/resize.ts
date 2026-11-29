import { Effect, Schema } from 'effect';
import { Mount } from 'foldkit';
import { clampSidebarWidth } from '../../sidebar/sidebarWidth';
import { BridgeEvent, type IslandBridge } from '../root/bridge';
import { Message as RootMessage } from '../root/message';
import { Message } from './model';

export function mountResize(element: HTMLElement, bridge: IslandBridge, generation: number, lifetime: number): () => void {
  if (!bridge.isShellCurrent(generation, lifetime)) {
    element.hidden = true;

    return () => {};
  }

  let stop = () => {};

  const cancel = () => stop();
  const unregister = bridge.registerResize(cancel);

  const start = (event: PointerEvent) => {
    if (
      event.button !== 0 ||
      !bridge.isShellCurrent(generation, lifetime) ||
      (typeof window.matchMedia === 'function' && !window.matchMedia('(min-width: 48rem)').matches)
    )
      return;
    const routeLifetime = bridge.shellRouteLifetime(generation, lifetime);
    const width = Number(element.getAttribute('aria-valuenow'));

    if (routeLifetime === null || !Number.isFinite(width)) return;
    event.preventDefault();
    stop();
    const pathname = window.location.pathname;
    const originalCursor = document.body.style.cursor;
    const originalSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const move = (next: PointerEvent) => {
      if (next.pointerId !== event.pointerId) return;

      if (window.location.pathname !== pathname || bridge.shellRouteLifetime(generation, lifetime) !== routeLifetime || next.buttons === 0) {
        stop();

        return;
      }

      const nextWidth = clampSidebarWidth(width + next.clientX - event.clientX);
      bridge.send(BridgeEvent.Shell({ generation, routeLifetime, message: Message.SetWidth({ width: nextWidth }) }));
    };

    const end = (next: PointerEvent) => {
      if (next.pointerId === event.pointerId) stop();
    };

    const key = (next: KeyboardEvent) => {
      if (next.key === 'Escape') stop();
    };

    stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('blur', cancel);
      window.removeEventListener('resize', cancel);
      document.removeEventListener('keydown', key, true);

      if (document.body.style.cursor === 'col-resize') document.body.style.cursor = originalCursor;

      if (document.body.style.userSelect === 'none') document.body.style.userSelect = originalSelect;
      stop = () => {};
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('blur', cancel);
    window.addEventListener('resize', cancel);
    document.addEventListener('keydown', key, true);
  };

  element.addEventListener('pointerdown', start);

  return () => {
    stop();
    unregister();
    element.removeEventListener('pointerdown', start);
  };
}

/** The resize handle of the sidebar: the pointer and key drags live and die with the element. */
export const createResizeMount = (bridge: IslandBridge) =>
  Mount.define('ShellResizeHandle', {
    args: { generation: Schema.Number, lifetime: Schema.Number },
    messages: [RootMessage.EffectFinished],
    execute: ({ element, generation, lifetime }) =>
      Effect.gen(function* () {
        if (!(element instanceof HTMLElement)) return RootMessage.EffectFinished();
        yield* Effect.acquireRelease(
          Effect.sync(() => mountResize(element, bridge, generation, lifetime)),
          (release) => Effect.sync(release),
        );

        return RootMessage.EffectFinished();
      }),
  });
