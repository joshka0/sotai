import { anchorSetup } from '@foldkit/ui/anchor';
import { Effect, Queue, Schema, Stream } from 'effect';
import { Mount } from 'foldkit';
import { Message } from './message';

const FOCUSABLE = 'button, input, select, textarea, a[href], [tabindex]';

/**
 * Places an open panel under its button, keeps it on screen through scroll and resize, and closes it on a press outside.
 * A press on the panel or on its own button does not count. A press on any other control, a button too, does.
 */
export const PanelEvents = Mount.defineStream('NativeTablePanel', {
  args: { buttonId: Schema.String, focusSelector: Schema.String, portal: Schema.Boolean, placement: Schema.Literals(['bottom-start', 'bottom-end']) },
  messages: [Message],
  execute: ({ element, buttonId, focusSelector, portal, placement }) => Stream.callback<Message>(queue => Effect.acquireRelease(Effect.sync(() => {
    const stop = anchorSetup(element, {
      buttonId, anchor: { placement, gap: 4, padding: 8, portal }, interceptTab: false, focusAfterPosition: true, focusSelector,
    });

    const onPress = (event: Event) => {
      const target = event.target;

      if (!(target instanceof Element) || element.contains(target) || document.getElementById(buttonId)?.contains(target)) return;
      Queue.offerUnsafe(queue, Message.PressedOutside({ focusable: target.closest(FOCUSABLE) !== null }));
    };

    // A re-render can remove the focused control from the panel. Escape must still close it.
    const onKey = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key === 'Escape' && !element.contains(document.activeElement)) Queue.offerUnsafe(queue, Message.PressedEscape());
    };

    document.addEventListener('pointerdown', onPress, true);
    document.addEventListener('keydown', onKey);

    return () => { document.removeEventListener('pointerdown', onPress, true); document.removeEventListener('keydown', onKey); stop(); };
  }), release => Effect.sync(release)).pipe(Effect.flatMap(() => Effect.never))),
});

/** Places an open tooltip under its trigger. It closes on Escape, and on a scroll or resize of the page. */
export const HintEvents = Mount.defineStream('NativeTableHint', {
  args: { anchorId: Schema.String },
  messages: [Message],
  execute: ({ element, anchorId }) => Stream.callback<Message>(queue => Effect.acquireRelease(Effect.sync(() => {
    const stop = anchorSetup(element, { buttonId: anchorId, anchor: { placement: 'bottom', gap: 6, padding: 8 }, interceptTab: false });
    const close = () => { Queue.offerUnsafe(queue, Message.HidHint()); };

    const onKey = (event: Event) => { if (event instanceof KeyboardEvent && event.key === 'Escape') close(); };

    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, { capture: true });
    window.addEventListener('resize', close);

    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, { capture: true });
      window.removeEventListener('resize', close);
      stop();
    };
  }), release => Effect.sync(release)).pipe(Effect.flatMap(() => Effect.never))),
});
