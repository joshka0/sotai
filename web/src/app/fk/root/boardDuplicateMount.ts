import { Effect, Schema } from 'effect';
import { Mount } from 'foldkit';
import type { IslandBridge } from './bridge';
import { Message } from './message';

export const createBoardDuplicateMount = (bridge: IslandBridge) => Mount.define('NativeBoardDuplicate', {
  args: { generation: Schema.Number, lifetime: Schema.Number, attempt: Schema.Number },
  messages: [Message.EffectFinished],
  execute: ({ element, generation, lifetime, attempt }) => Effect.gen(function* () {
    if (!(element instanceof HTMLButtonElement)) return Message.EffectFinished();
    yield* Effect.acquireRelease(Effect.sync(() => {
      const click = () => { bridge.board.duplicateSelection({ generation, lifetime, attempt }); };

      element.addEventListener('click', click);

      return () => element.removeEventListener('click', click);
    }), release => Effect.sync(release));

    return Message.EffectFinished();
  }),
});
