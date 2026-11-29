// Fixtures for the native dialog tests (docs/foldkit/shell-parity-failures-5.md): a started sidebar, a message fold, and a runner for Commands.
import { QueryClient } from '@tanstack/react-query';
import { Effect } from 'effect';
import i18next from 'i18next';
import '../../i18n/register';
import { TrashEffects, type ToastNotice } from '../../fk/uiEffects';
import { type Message } from './message';
import { type Context, type Model } from './model';
import { QueryStore } from './store';
import { type Commands, type Out } from './types';
import * as Dialog from '@foldkit/ui/dialog';
import { type HtmlBuilder } from 'foldkit/html';
import { Mount, scene, type given } from 'foldkit/scene';
import { init, update } from './update';
import { dialogsView } from './view';

export const useEnglish = async () => { await i18next.changeLanguage('en'); };

/** The English words of a key, so a test names what the person reads. A key with no words fails the test. */
export const text = (key: string, values?: Record<string, unknown>, namespace: 'app' | 'bases' = 'app'): string => {
  const words = String(i18next.getFixedT('en', namespace)(key, values));

  if (words === key) throw new Error(`No English text for ${key}`);

  return words;
};

export const context = (overrides: Partial<Context> = {}): Context => ({
  generation: 1, lifetime: 1, space: 'one', subject: 'user-ivan', userName: 'Ivan Kovalenko', username: 'ivan.k', isAdmin: false,
  errorReporting: true, replayAvailable: true, demo: false, microsoftSignIn: false, locale: 'en', memberships: { one: 'editor' }, activeId: null, folderPath: null, graphActive: false,
  ...overrides,
});

export const start = (overrides: Partial<Context> = {}): Model => init(context(overrides)).model;

export type Run = Readonly<{ model: Model; commands: Commands; outs: ReadonlyArray<Out>; models: ReadonlyArray<Model>; messages: ReadonlyArray<Message> }>;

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

  return { model, commands, outs, models, messages };
};

export const names = (commands: ReadonlyArray<{ name: string }>): ReadonlyArray<string> => commands.map(command => command.name);

export const only = <C extends { name: string }>(commands: ReadonlyArray<C>, name: string): C[] => commands.filter(command => command.name === name);

/** Runs one Command with a toast log and a query client (a fresh one, or the one given). */
export const runCommand = async <M>(command: Readonly<{ effect: Effect.Effect<M, never, QueryStore | TrashEffects> }>, options: Readonly<{ client?: QueryClient }> = {}) => {
  const toasts: ToastNotice[] = [];
  const client = options.client ?? new QueryClient({ defaultOptions: { queries: { retry: false } } });

  const effect = command.effect.pipe(
    Effect.provideService(TrashEffects, { toast: notice => Effect.sync(() => { toasts.push(notice); }), invalidate: () => Effect.void }),
    Effect.provideService(QueryStore, { client: () => client }),
  );

  const message = await Effect.runPromise(effect);

  return { message, toasts, client };
};

export type Recorded = Readonly<{ models: Model[]; messages: Message[]; commands: Array<{ name: string; args: unknown }> }>;

/**
 * Plays messages through `update` and runs the Commands named in `execute` (their answers go back into `update`). Every
 * Model, Message and Command that DevTools would record is kept.
 */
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

/** The sidebar's dialogs as a scene: `given` a model from `run`, then assert on what the open dialog draws. */
export const dialogScene = { update, view: (model: Model, h: HtmlBuilder<Message>) => dialogsView(model, { locale: 'en' }, h) };

/** Draws an open dialog and resolves the one Mount of its kit modal. Dialogs with Mounts of their own need more resolvers. */
/** The Mount of the kit modal that every sidebar dialog draws. */
export const dialogMount = [Dialog.AcquireResources({ id: 'sidebar-dialog-1', focusSelector: '[autofocus]' }), Dialog.Message.SucceededAcquireResources()] as const;

export type SceneSteps = Parameters<typeof scene<Model, Message>> extends [unknown, ...infer Rest] ? Rest : never;

export const shows = (start: ReturnType<typeof given<Model>>, ...steps: SceneSteps) => scene(
  dialogScene, start,
  Mount.resolveAll(dialogMount),
  ...steps,
);
