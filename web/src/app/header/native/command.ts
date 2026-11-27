import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { requestSync, retryLocalPage } from '../../offline/syncEngine';
import { QueryStore } from '../../sidebar/page/store';
import { nextFrame } from '../../sidebar/page/command';
import { Message } from './message';

export const RequestSync = Command.define('HeaderRequestSync', {
  messages: [Message.EffectFinished],
  execute: Effect.promise(() => requestSync()).pipe(Effect.as(Message.EffectFinished())),
});

export const RetryPage = Command.define('HeaderRetryPage', {
  args: { id: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ id }) =>
    Effect.flatMap(QueryStore, (store) => Effect.promise(() => retryLocalPage(id, store.client()))).pipe(Effect.as(Message.EffectFinished())),
});

export const FocusControl = Command.define('HeaderFocusControl', {
  args: { id: Schema.String },
  messages: [Message.EffectFinished],
  // The control is drawn after this update: wait one frame, or it does not exist yet.
  execute: ({ id }) =>
    nextFrame.pipe(
      Effect.map(() => {
        document.getElementById(id)?.focus({ preventScroll: true });

        return Message.EffectFinished();
      }),
    ),
});
