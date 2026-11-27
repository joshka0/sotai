import { Effect, Queue, Stream } from 'effect';
import { Mount } from 'foldkit';
import { Message } from './message';

/** Lives while a column edge is dragged: reports the pointer, and ends on pointer up or pointer cancel. Later moves reach no one. */
export const ResizeEvents = Mount.defineStream('NativeTableResizeEvents', {
  messages: [Message],
  execute: () => Stream.callback<Message>(queue => Effect.acquireRelease(Effect.sync(() => {
    const onMove = (event: Event) => { if (event instanceof PointerEvent) Queue.offerUnsafe(queue, Message.MovedResize({ x: event.clientX })); };

    const onEnd = () => { Queue.offerUnsafe(queue, Message.EndedResize()); };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);

    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }), release => Effect.sync(release)).pipe(Effect.flatMap(() => Effect.never))),
});
