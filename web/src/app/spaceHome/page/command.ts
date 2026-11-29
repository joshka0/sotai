import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { Message } from './message';

const nextFrame = Effect.callback<void>((resume) => {
  const frame = requestAnimationFrame(() => resume(Effect.void));

  return Effect.sync(() => cancelAnimationFrame(frame));
});

/** Moves the browser focus to a row of the section tree once the row is drawn. */
export const FocusSection = Command.define('FocusSpaceHomeSection', {
  args: { id: Schema.String },
  messages: [Message.EffectFinished],
  execute: ({ id }) =>
    nextFrame.pipe(
      Effect.map(() => {
        document.getElementById(id)?.focus({ preventScroll: true });

        return Message.EffectFinished();
      }),
    ),
});
