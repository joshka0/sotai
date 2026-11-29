import { Effect, Schema, Stream } from 'effect';
import { Mount } from 'foldkit';
import { Message as BoardMessage } from '../../../diagrams/native/model';
import type { BoardSurface } from '../../../diagrams/native/port';
import { BridgeEvent, type IslandBridge } from './bridge';
import { Message } from './message';
import { attachBoardStickyDrop } from './boardStickyDrop';
import { openBoardLink } from './openBoardLink';

export const createBoardCanvasMount = (bridge: IslandBridge) =>
  Mount.define('NativeBoardCanvas', {
    args: {
      generation: Schema.Number,
      lifetime: Schema.Number,
      branch: Schema.Number,
      pathname: Schema.String,
      pageId: Schema.String,
      space: Schema.String,
      attempt: Schema.Number,
      identity: Schema.Struct({
        id: Schema.optional(Schema.String),
        name: Schema.String,
        username: Schema.optional(Schema.String),
        color: Schema.String,
        colorLight: Schema.String,
      }),
    },
    messages: [Message.EffectFinished],
    execute: ({ element, generation, lifetime, branch, pathname, pageId, space, attempt, identity, viewStateChanges }) =>
      Effect.gen(function* () {
        if (!(element instanceof HTMLCanvasElement)) return Message.EffectFinished();

        const owner = yield* Effect.acquireRelease(
          Effect.sync(() => {
            const signal = bridge.signal(lifetime, branch, generation, pathname);
            let closed = false;
            let live = false;
            let surface: BoardSurface | null = null;
            let detach = () => {};

            const stopStickyDrop = attachBoardStickyDrop(element, bridge, { generation, lifetime, attempt });

            const stop = () => {
              if (!closed) {
                closed = true;
                stopStickyDrop();
                detach();
                surface?.close();
                surface = null;
              }
            };

            const send = (message: BoardMessage) => {
              if (!closed && !signal.aborted && (message._tag !== 'FocusResult' || element.ownerDocument.defaultView?.location.search === message.search)) {
                bridge.send(BridgeEvent.NativeBoard({ generation, lifetime, attempt, message }));
              }
            };

            signal.addEventListener('abort', stop, { once: true });

            if (signal.aborted) stop();
            else
              void import('../../../diagrams/native/canvas')
                .then(({ mountBoardCanvas }) => {
                  if (closed || signal.aborted) return;

                  const mounted = mountBoardCanvas(element, {
                    pageId,
                    space,
                    identity,
                    signal,
                    onMessage: send,
                    onLink: (id, href) => openBoardLink(bridge, { generation, lifetime, attempt }, element, id, href),
                    onReady: () => send(BoardMessage.SceneReady()),
                    onFailed: () => send(BoardMessage.Failed()),
                  });

                  if (closed || signal.aborted) {
                    mounted.close();

                    return;
                  }

                  const release = bridge.board.attach({ generation, lifetime, attempt }, mounted);

                  if (!release) {
                    mounted.close();

                    return;
                  }

                  surface = mounted;
                  detach = release;
                  surface.setLive(live);
                })
                .catch(() => send(BoardMessage.Failed()));

            return {
              close: () => {
                signal.removeEventListener('abort', stop);
                stop();
              },
              setLive: (value: boolean) => {
                live = value;
                surface?.setLive(value);
              },
            };
          }),
          (owner) => Effect.sync(owner.close),
        );

        yield* Stream.runForEach(viewStateChanges, (state) => Effect.sync(() => owner.setLive(state === 'Live'))).pipe(Effect.forkScoped);

        return Message.EffectFinished();
      }),
  });
