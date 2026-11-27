import { Effect, Schema } from 'effect';
import { Mount } from 'foldkit';
import type { IslandBridge } from './bridge';
import { Message } from './message';
import { openBoardLink } from './openBoardLink';

export const createBoardLinkMount = (bridge: IslandBridge) => Mount.define('NativeBoardLink', {
  args: { generation: Schema.Number, lifetime: Schema.Number, attempt: Schema.Number, id: Schema.String, href: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ element, generation, lifetime, attempt, id, href }) => Effect.gen(function* () {
    if (!(element instanceof HTMLButtonElement)) return Message.EffectFinished();
    yield* Effect.acquireRelease(Effect.sync(() => {
      const click = () => openBoardLink(bridge, { generation, lifetime, attempt }, element, id, href);
      element.addEventListener('click', click);

      return () => element.removeEventListener('click', click);
    }), release => Effect.sync(release));

    return Message.EffectFinished();
  }),
});
