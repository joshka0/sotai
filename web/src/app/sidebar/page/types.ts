import { Data } from 'effect';
import { type Command } from 'foldkit';
import { type TrashEffects } from '../../fk/uiEffects';
import { type Message } from './message';
import { type Model } from './model';
import { type QueryStore } from './store';

/** What the sidebar asks of the shell. The root turns each one into navigation, a dialog of the header or a session refresh. */
export type Out = Data.TaggedEnum<{
  Navigate: Readonly<{ url: string }>;
  ReplaceUrl: Readonly<{ url: string }>;
  NavigateToNewBase: Readonly<{ url: string; pageId: string }>;
  OpenMembers: {};
  OpenSearch: Readonly<{ query: string }>;
  CloseMobile: {};
  RefreshSession: {};
  SignOut: {};
}>;

export const Out = Data.taggedEnum<Out>();

export type Resources = QueryStore | TrashEffects;

export type Commands = ReadonlyArray<Command.Command<Message, never, Resources>>;

export type Result = Readonly<{ model: Model; commands?: Commands; outs?: ReadonlyArray<Out> }>;

export const join = (model: Model, ...results: ReadonlyArray<Result | null>): Result => {
  let current = model;
  const commands: Array<Commands[number]> = [];
  const outs: Array<Out> = [];

  for (const result of results) {
    if (!result) continue;
    current = result.model;
    commands.push(...(result.commands ?? []));
    outs.push(...(result.outs ?? []));
  }

  return { model: current, commands, outs };
};
