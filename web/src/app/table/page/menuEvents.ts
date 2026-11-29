import { Effect, Queue, Stream } from 'effect';
import { Mount } from 'foldkit';
import { Message } from './message';

/**
 * Takes focus for the open table menu, and closes it on a press outside.
 * The press that closes the menu is the whole of that press: the click that follows it reaches no button.
 */
export const MenuEvents = Mount.defineStream('NativeTableMenuEvents', {
  messages: [Message],
  execute: ({ element }) => Stream.callback<Message>(queue => Effect.acquireRelease(Effect.sync(() => {
    if (element instanceof HTMLElement) element.focus({ preventScroll: true });
    const swallow = (event: Event) => { event.stopPropagation(); event.preventDefault(); };

    let release = 0;

    const onPress = (event: Event) => {
      if (event.target instanceof Node && element.contains(event.target)) return;
      window.addEventListener('click', swallow, { capture: true, once: true });
      release = window.setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 400);
      Queue.offerUnsafe(queue, Message.ClosedTableMenu());
    };

    document.addEventListener('pointerdown', onPress, true);

    return () => { document.removeEventListener('pointerdown', onPress, true); window.clearTimeout(release); };
  }), release => Effect.sync(release)).pipe(Effect.flatMap(() => Effect.never))),
});
