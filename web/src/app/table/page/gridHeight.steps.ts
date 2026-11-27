// Helpers for the table height handle tests (docs/tables/grid-height-failure-list.md): play a step's Commands for real, against jsdom storage.
import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { Message } from './message';
import type { Model } from './model';
import { init } from './update';
import { KEY, PAGE, makeDoc, readyModel, run, send } from './acceptance.steps';
import type { Step } from './acceptance.steps';

export const OTHER_PAGE = 'page-other';

export const base = (options: Parameters<typeof readyModel>[1] = {}) => readyModel(makeDoc(30), options);

export const names = (step: Step): ReadonlyArray<string> => (step.commands ?? []).map(command => command.name);

type Playable = { name: string; effect: Effect.Effect<Message> };

/** Runs the Commands of a step as the browser would, and returns the Messages they send back. */
export const play = (step: Step): ReadonlyArray<Message> => ((step.commands ?? []) as unknown as ReadonlyArray<Playable>).map(command => Effect.runSync(command.effect));

/** What a table shows when its page opens: init for that page, then the height read from storage. A page with no space asks for nothing else. */
export const opened = (pageId: string = PAGE): Model => {
  const started = init(KEY, pageId, null) as unknown as Step;

  return send(started.model, ...play(started));
};

export const dragTo = (model: Model, from: number, ...to: ReadonlyArray<number>): Model =>
  send(model, Message.StartedHeightDrag({ y: from }), ...to.map(y => Message.MovedHeightDrag({ y })));

export { PAGE, run, send };

/** Stands for the Save Command of the page in scene steps, which match a Command by its name. */
export const SaveGridHeight = Command.define('SaveNativeTableGridHeight', {
  args: { pageId: Schema.String, height: Schema.NullOr(Schema.Number) },
  messages: [Message.Completed],
  execute: () => Effect.succeed(Message.Completed()),
});
