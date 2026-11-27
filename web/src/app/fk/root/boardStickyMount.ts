import { Effect, Schema } from 'effect';
import { Mount } from 'foldkit';
import { STICKY_NOTE_DRAG_MIME } from '../../../diagrams/boardStickyPalette';
import type { IslandBridge } from './bridge';
import { Message } from './message';

export const createBoardStickyMount = (bridge: IslandBridge) => Mount.define('NativeBoardSticky', {
  args: { generation: Schema.Number, lifetime: Schema.Number, attempt: Schema.Number, color: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ element, generation, lifetime, attempt, color }) => Effect.gen(function* () {
    if (!(element instanceof HTMLButtonElement)) return Message.EffectFinished();
    yield* Effect.acquireRelease(Effect.sync(() => {
      const lease = { generation, lifetime, attempt };
      const click = () => { bridge.board.insertSticky(lease, color, null); };

      const drag = (event: DragEvent) => {
        if (element.disabled || !bridge.isRouteCurrent(generation, 'Authenticated', lifetime) || !event.dataTransfer) {
          event.preventDefault();

          return;
        }

        event.dataTransfer.setData(STICKY_NOTE_DRAG_MIME, color);
        event.dataTransfer.effectAllowed = 'copy';
      };

      element.addEventListener('click', click);
      element.addEventListener('dragstart', drag);

      return () => { element.removeEventListener('click', click); element.removeEventListener('dragstart', drag); };
    }), release => Effect.sync(release));

    return Message.EffectFinished();
  }),
});
