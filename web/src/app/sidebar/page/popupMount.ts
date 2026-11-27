import { anchorSetup } from '@foldkit/ui/anchor';
import { Effect, Queue, Schema, Stream } from 'effect';
import { Mount } from 'foldkit';
import { Message } from './message';

type Closed = typeof Message.ClosedPopup.Type;

const FOCUSABLE = 'button, input, select, textarea, a[href], [tabindex]';

const ITEMS = '[role="menuitem"]:not([disabled])';

/**
 * Places an open menu or panel at its trigger and keeps it on screen. It closes on Escape (focus goes back to the
 * trigger), on a press outside (focus stays where the person pressed) and on Tab. A menu moves focus between its items
 * with the arrow keys, Home and End. The listeners live and die with the panel.
 */
export const SidebarPopup = Mount.defineStream('SidebarPopup', {
  args: {
    buttonId: Schema.String,
    placement: Schema.Literals(['bottom-start', 'bottom-end', 'right-end', 'top-start']),
    menu: Schema.Boolean,
    focusSelector: Schema.String,
  },
  messages: [Message.ClosedPopup],
  execute: ({ element, buttonId, placement, menu, focusSelector }) =>
    Stream.callback<Closed>((queue) =>
      Effect.acquireRelease(
        Effect.sync(() => {
          const stop = anchorSetup(element, {
            buttonId,
            anchor: { placement, gap: 4, padding: 8, portal: true },
            interceptTab: false,
            focusAfterPosition: true,
            focusSelector: focusSelector || `#${element.id}`,
          });

          const close = (restoreFocus: boolean) => Queue.offerUnsafe(queue, Message.ClosedPopup({ restoreFocus }));

          const onPress = (event: Event) => {
            const target = event.target;

            if (!(target instanceof Element) || element.contains(target) || document.getElementById(buttonId)?.contains(target)) return;
            close(target.closest(FOCUSABLE) === null);
          };

          const onKey = (event: Event) => {
            if (!(event instanceof KeyboardEvent)) return;

            if (event.key === 'Escape') {
              event.preventDefault();
              close(true);

              return;
            }

            if (event.key === 'Tab') {
              close(false);

              return;
            }

            if (!menu || !element.contains(document.activeElement)) return;
            const items = Array.from(element.querySelectorAll<HTMLElement>(ITEMS));
            const index = items.findIndex((item) => item === document.activeElement);

            const move =
              event.key === 'ArrowDown'
                ? index + 1
                : event.key === 'ArrowUp'
                  ? index - 1
                  : event.key === 'Home'
                    ? 0
                    : event.key === 'End'
                      ? items.length - 1
                      : null;

            if (move === null || items.length === 0) return;
            event.preventDefault();
            items[(move + items.length) % items.length]?.focus();
          };

          document.addEventListener('pointerdown', onPress, true);
          document.addEventListener('keydown', onKey);

          return () => {
            document.removeEventListener('pointerdown', onPress, true);
            document.removeEventListener('keydown', onKey);
            stop();
          };
        }),
        (release) => Effect.sync(release),
      ).pipe(Effect.flatMap(() => Effect.never)),
    ),
});

/** The undo list opens on hover and closes on resize or on any scroll too. */
export const ChangesPopup = Mount.defineStream('SidebarChangesPopup', {
  args: { buttonId: Schema.String },
  messages: [Message.ClosedPopup],
  execute: ({ element, buttonId }) =>
    Stream.callback<Closed>((queue) =>
      Effect.acquireRelease(
        Effect.sync(() => {
          const stop = anchorSetup(element, { buttonId, anchor: { placement: 'right-end', gap: 8, padding: 8, portal: true }, interceptTab: false });
          const close = () => Queue.offerUnsafe(queue, Message.ClosedPopup({ restoreFocus: false }));

          const onPress = (event: Event) => {
            const target = event.target;

            if (target instanceof Node && !element.contains(target) && !document.getElementById(buttonId)?.contains(target)) close();
          };

          const onKey = (event: Event) => {
            if (event instanceof KeyboardEvent && event.key === 'Escape') close();
          };

          document.addEventListener('pointerdown', onPress, true);
          document.addEventListener('keydown', onKey);
          window.addEventListener('resize', close);
          window.addEventListener('scroll', close, { capture: true });

          return () => {
            document.removeEventListener('pointerdown', onPress, true);
            document.removeEventListener('keydown', onKey);
            window.removeEventListener('resize', close);
            window.removeEventListener('scroll', close, { capture: true });
            stop();
          };
        }),
        (release) => Effect.sync(release),
      ).pipe(Effect.flatMap(() => Effect.never)),
    ),
});
