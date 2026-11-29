import { type Update } from 'foldkit';
import { applyPatches } from '../../../tables/patch';
import { type clearRange } from '../grid/cells';
import { ApplyPatches, FocusGrid } from './command';
import { type Message } from './message';
import { gridId } from './ids';
import { type Model } from './model';
import { project } from './project';

export type Result = Update.Return<Model, Message, never>;

/** A person's own edit reaches the model at once. The doc reports it a frame later, and a key in between must read the new value. */
export const applied = (model: Model, patches: ReturnType<typeof clearRange>): Result => patches.length === 0 || !model.doc
  ? { model }
  : { model: project(model, applyPatches(model.doc, [...patches]), model.search), commands: [ApplyPatches({ key: model.key, patches })] };

export const withFocus = (result: Result): Result => ({ ...result, commands: [...(result.commands ?? []), FocusGrid({ id: gridId(result.model) })] });

export const chain = (first: Result, next: (model: Model) => Result): Result => {
  const second = next(first.model);

  return { model: second.model, commands: [...(first.commands ?? []), ...(second.commands ?? [])] };
};

