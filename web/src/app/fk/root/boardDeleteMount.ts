import { Effect, Schema } from 'effect';
import { Mount } from 'foldkit';
import type { IslandBridge } from './bridge';
import { Message } from './message';

export const createBoardDeleteMount = (bridge: IslandBridge) => Mount.define('NativeBoardDelete', {
  args: { generation: Schema.Number, lifetime: Schema.Number, attempt: Schema.Number },
  messages: [Message.EffectFinished],
  execute: ({ element, generation, lifetime, attempt }) => Effect.gen(function* () {
    if (!(element instanceof HTMLButtonElement)) return Message.EffectFinished();
    yield* Effect.acquireRelease(Effect.sync(() => {
      const click = () => { bridge.board.deleteSelection({ generation, lifetime, attempt }); };

      element.addEventListener('click', click);

      return () => element.removeEventListener('click', click);
    }), release => Effect.sync(release));

    return Message.EffectFinished();
  }),
});
