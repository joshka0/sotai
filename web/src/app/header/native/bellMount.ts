import { anchorSetup } from '@foldkit/ui/anchor';
import { Effect, Queue, Schema, Stream } from 'effect';
import { Mount } from 'foldkit';
import { Message } from './message';

/**
 * Places an open panel at its trigger and keeps it on screen. `close` is told to close it: on Escape (focus goes back to
 * the trigger), a press outside, a scroll outside the panel and a resize. Returns the cleanup.
 */
export const attachPanel = (element: Element, buttonId: string, close: (restoreFocus: boolean) => void, placement: 'bottom-end' | 'bottom-start' = 'bottom-end', holdsPanels = false): (() => void) => {
  const stop = anchorSetup(element, { buttonId, anchor: { placement, gap: 6, padding: 8, portal: true }, interceptTab: false });
  // A menu that holds controls with panels of their own stays open for a press in one of those panels, and leaves Escape to the open one.
  const inPanel = (target: Node) => holdsPanels && target instanceof Element && target.closest('[data-header-panel]') !== null;

  const onPress = (event: Event) => {
    const target = event.target;

    if (target instanceof Node && !element.contains(target) && !document.getElementById(buttonId)?.contains(target) && !inPanel(target)) close(false);
  };

  const onKey = (event: Event) => { if (event instanceof KeyboardEvent && event.key === 'Escape' && !(holdsPanels && document.querySelector('[data-header-panel]'))) close(true); };

  const onScroll = (event: Event) => { if (!(event.target instanceof Node && (element.contains(event.target) || inPanel(event.target)))) close(false); };

  const onResize = () => close(false);
  document.addEventListener('pointerdown', onPress, true);
  document.addEventListener('keydown', onKey);
  window.addEventListener('scroll', onScroll, { capture: true });
  window.addEventListener('resize', onResize);

  return () => {
    document.removeEventListener('pointerdown', onPress, true); document.removeEventListener('keydown', onKey);
    window.removeEventListener('scroll', onScroll, { capture: true }); window.removeEventListener('resize', onResize); stop();
  };
};

/** The notification list. */
export const BellPanel = Mount.defineStream('HeaderBellPanel', {
  args: { buttonId: Schema.String },
  messages: [Message.BellClosed],
  execute: ({ element, buttonId }) => Stream.callback<typeof Message.BellClosed.Type>(queue => Effect.acquireRelease(
    Effect.sync(() => attachPanel(element, buttonId, restoreFocus => Queue.offerUnsafe(queue, Message.BellClosed({ restoreFocus })))), stop => Effect.sync(stop),
  ).pipe(Effect.flatMap(() => Effect.never))),
});

/** The page timer's panel. */
export const TimerPanel = Mount.defineStream('HeaderTimerPanel', {
  args: { buttonId: Schema.String },
  messages: [Message.TimerClosed],
  execute: ({ element, buttonId }) => Stream.callback<typeof Message.TimerClosed.Type>(queue => Effect.acquireRelease(
    Effect.sync(() => attachPanel(element, buttonId, restoreFocus => Queue.offerUnsafe(queue, Message.TimerClosed({ restoreFocus })))), stop => Effect.sync(stop),
  ).pipe(Effect.flatMap(() => Effect.never))),
});

/** The page icon menu. It opens at the left edge of its button, where the icon sits. */
export const IconPanel = Mount.defineStream('HeaderIconPanel', {
  args: { buttonId: Schema.String },
  messages: [Message.IconClosed],
  execute: ({ element, buttonId }) => Stream.callback<typeof Message.IconClosed.Type>(queue => Effect.acquireRelease(
    Effect.sync(() => attachPanel(element, buttonId, restoreFocus => Queue.offerUnsafe(queue, Message.IconClosed({ restoreFocus })), 'bottom-start')), stop => Effect.sync(stop),
  ).pipe(Effect.flatMap(() => Effect.never))),
});

/** The phone's More actions menu. */
export const MorePanel = Mount.defineStream('HeaderMorePanel', {
  args: { buttonId: Schema.String },
  messages: [Message.MoreClosed],
  execute: ({ element, buttonId }) => Stream.callback<typeof Message.MoreClosed.Type>(queue => Effect.acquireRelease(
    Effect.sync(() => attachPanel(element, buttonId, restoreFocus => Queue.offerUnsafe(queue, Message.MoreClosed({ restoreFocus })), 'bottom-end', true)), stop => Effect.sync(stop),
  ).pipe(Effect.flatMap(() => Effect.never))),
});

/** The Export panel, at the control that was pressed. */
export const ExportPanel = Mount.defineStream('HeaderExportPanel', {
  args: { buttonId: Schema.String },
  messages: [Message.ExportClosed],
  execute: ({ element, buttonId }) => Stream.callback<typeof Message.ExportClosed.Type>(queue => Effect.acquireRelease(
    Effect.sync(() => attachPanel(element, buttonId, restoreFocus => Queue.offerUnsafe(queue, Message.ExportClosed({ restoreFocus })))), stop => Effect.sync(stop),
  ).pipe(Effect.flatMap(() => Effect.never))),
});

/** The Share panel, at the control that was pressed. */
export const SharePanel = Mount.defineStream('HeaderSharePanel', {
  args: { buttonId: Schema.String },
  messages: [Message.ShareClosed],
  execute: ({ element, buttonId }) => Stream.callback<typeof Message.ShareClosed.Type>(queue => Effect.acquireRelease(
    Effect.sync(() => attachPanel(element, buttonId, restoreFocus => Queue.offerUnsafe(queue, Message.ShareClosed({ restoreFocus })))), stop => Effect.sync(stop),
  ).pipe(Effect.flatMap(() => Effect.never))),
});
