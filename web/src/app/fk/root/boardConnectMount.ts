import { Effect, Schema } from 'effect';
import { Mount } from 'foldkit';
import { Message as BoardMessage } from '../../../diagrams/native/model';
import { BridgeEvent, type IslandBridge } from './bridge';
import { Message } from './message';

export const createBoardConnectMount = (bridge: IslandBridge) => Mount.define('NativeBoardConnect', {
  args: { generation: Schema.Number, lifetime: Schema.Number, attempt: Schema.Number,
    target: Schema.NullOr(Schema.String), focus: Schema.Boolean },
  messages: [Message.EffectFinished],
  execute: ({ element, generation, lifetime, attempt, target, focus }) => Effect.gen(function* () {
    if (!(element instanceof HTMLButtonElement)) return Message.EffectFinished();
    yield* Effect.acquireRelease(Effect.sync(() => {
      let mounted = true;

      if (focus) queueMicrotask(() => {
        if (mounted && element.isConnected && bridge.isRouteCurrent(generation, 'Authenticated', lifetime)) element.focus();
      });

      const click = () => {
        if (!bridge.isRouteCurrent(generation, 'Authenticated', lifetime)) return;
        const canvas = element.closest('[data-native-board]')?.querySelector('canvas');

        if (target === null) {
          bridge.send(BridgeEvent.NativeBoard({ generation, lifetime, attempt, message: BoardMessage.CancelConnection() }));
        } else if (!bridge.board.connectTarget({ generation, lifetime, attempt }, target)) return;

        if (canvas?.isConnected && bridge.isRouteCurrent(generation, 'Authenticated', lifetime)) canvas.focus({ preventScroll: true });
      };

      element.addEventListener('click', click);

      return () => { mounted = false; element.removeEventListener('click', click); };
    }), release => Effect.sync(release));

    return Message.EffectFinished();
  }),
});
