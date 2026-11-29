// Fixtures for the native header tests (docs/foldkit-frontend/shell-parity-failures-5.md): a started header, a message fold and a vnode reader.
import { type Html, type HtmlBuilder, inertHtml } from 'foldkit/html';
import { runCommand } from '../../sidebar/page/dialogs.steps';
import { type Message } from './message';
import { type ActionsTarget } from './actionsModel';
import { init, type Context, type Model } from './model';
import { update, type Commands, type Out } from './update';

export const target = (overrides: Partial<ActionsTarget> = {}): ActionsTarget => ({
  space: 'one', pageId: 'page-runbook', pagePath: 'ops/runbook.md', title: 'Deploy runbook', canEdit: true, fileActions: false, routeLifetime: 1, ...overrides,
});

export const context = (overrides: Partial<Context> = {}): Context => ({
  generation: 1, lifetime: 1, locale: 'en', viewer: { subject: 'user-ivan', isAdmin: false }, timer: null, icon: null, actions: target(), ...overrides,
});

export const start = (overrides: Partial<Context> = {}): Model => init(context(overrides));

export type Run = Readonly<{ model: Model; commands: Commands; outs: ReadonlyArray<Out>; models: ReadonlyArray<Model> }>;

/** Feeds the messages in order and keeps every command and out of every step, with every model on the way. */
export const run = (from: Model, ...messages: ReadonlyArray<Message>): Run => {
  let model = from;
  const commands: Array<Commands[number]> = [];
  const outs: Array<Out> = [];
  const models: Array<Model> = [from];

  for (const message of messages) {
    const result = update(model, message);
    model = result.model;
    models.push(model);
    commands.push(...(result.commands ?? []));
    outs.push(...(result.outs ?? []));
  }

  return { model, commands, outs, models };
};

export const only = <C extends { name: string }>(commands: ReadonlyArray<C>, name: string): C[] => commands.filter(command => command.name === name);

export const h = inertHtml as unknown as HtmlBuilder<Message>;

type Node = Readonly<{ data?: { attrs?: Record<string, unknown>; props?: Record<string, unknown> }; children?: ReadonlyArray<Node | string | undefined> }>;

const attr = (node: Node, name: string): string | undefined => {
  const value = node.data?.attrs?.[name] ?? node.data?.props?.[name];

  return value === undefined ? undefined : String(value);
};

/** The `aria-label` of every element that has one, in document order. */
export const labels = (view: Html): ReadonlyArray<string> => {
  const found: string[] = [];

  const walk = (node: Node | string | undefined | null) => {
    if (!node || typeof node === 'string') return;
    const label = attr(node, 'aria-label');

    if (label !== undefined) found.push(label);

    for (const child of node.children ?? []) walk(child);
  };

  walk(view as unknown as Node);

  return found;
};

export type Recorded = Readonly<{ models: Model[]; messages: Message[]; commands: Array<{ name: string; args: unknown }> }>;

/** Plays messages through `update` and runs the Commands named in `execute` (their answers go back into `update`). Keeps what DevTools would record. */
export const drive = async (from: Model, messages: ReadonlyArray<Message>, execute: ReadonlyArray<string>) => {
  let model = from;
  const recorded: Recorded = { models: [from], messages: [], commands: [] };
  const queue = [...messages];

  for (let next = queue.shift(); next; next = queue.shift()) {
    recorded.messages.push(next);
    const result = update(model, next);
    model = result.model;
    recorded.models.push(model);

    for (const command of result.commands ?? []) {
      recorded.commands.push({ name: command.name, args: command.args });

      if (execute.includes(command.name)) queue.push((await runCommand(command)).message);
    }
  }

  return { model, recorded };
};

export const recordedJson = (recorded: Recorded): string => JSON.stringify([recorded.models, recorded.messages, recorded.commands]);
