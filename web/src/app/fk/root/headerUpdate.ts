import { Command, type Update } from 'foldkit';
import { observeScreen, type Sender } from './agentHostState';
import { init as initHeader, update as updateHeader } from '../../header/native/update';
import { type Context } from '../../header/native/model';
import { Message as HeaderMessage } from '../../header/native/message';
import { shellSpace } from '../shell/route';
import { Navigate } from './commands';
import { NavigationRequest } from './location';
import { Message } from './message';
import { type Model } from './model';
import { type Resources } from './update';

type Result = Update.Return<Model, Message, Resources>;

/** The timer belongs to the open page; with no page open it is the space timer. A local page, or a page whose details have not come, has none. */
const timerTarget = (model: Model): Context['timer'] => {
  const space = shellSpace(model.route);
  const header = model.shell.header;
  const context = model.shell.headerContext;

  if (!space || (header && !context) || context?.isLocal) return null;

  return { space, pageId: header?.pageId && context ? header.pageId : null, routeLifetime: model.routeLifetime };
};

/** The icon menu is for a page that exists on the server, in the header of the route that shows it. */
const iconTarget = (model: Model): Context['icon'] => {
  const space = shellSpace(model.route);
  const header = model.shell.header;

  if (!space || !header?.pageId || !model.shell.headerContext || model.shell.headerContext.isLocal) return null;

  return { pageId: header.pageId, space, icon: header.icon ?? null, routeLifetime: model.routeLifetime };
};

/** The page actions are for a page on the server, in the header of the route that shows it. */
const actionsTarget = (model: Model): Context['actions'] => {
  const space = shellSpace(model.route);
  const header = model.shell.header;
  const context = model.shell.headerContext;

  if (!space || !header?.pageId || !context || context.isLocal) return null;

  return { space, pageId: header.pageId, pagePath: header.pagePath, title: header.title, canEdit: context.canEdit, table: header.table,
    fileActions: header.fileActions ?? false, routeLifetime: model.routeLifetime };
};

const contextOf = (model: Model): Context | null =>
  model.session && shellSpace(model.route) && model.auth.phase._tag === 'Authenticated'
    ? { generation: model.session.reporter, lifetime: model.shell.lifetime, locale: model.locale, viewer: { subject: model.session.subject, isAdmin: model.session.isAdmin }, timer: timerTarget(model), icon: iconTarget(model), actions: actionsTarget(model) } : null;

const lift = (context: Context, commands: ReturnType<typeof updateHeader>['commands']) => (commands ?? []).map(command =>
  Command.mapMessage(command, (message): Message => Message.Header({ generation: context.generation, lifetime: context.lifetime, message })));

/** Keeps the header's native controls in step with the shell: they exist while a private space route and a session do. */
export const withHeader = (result: Result): Result => {
  const model = result.model;
  const context = contextOf(model);

  if (!context) return model.header ? { ...result, model: { ...model, header: null } } : result;
  const current = model.header;

  if (!current || current.lifetime !== context.lifetime || current.model.context.generation !== context.generation) {
    return { ...result, model: { ...model, header: { lifetime: context.lifetime, model: initHeader(context) } } };
  }

  const message = HeaderMessage.Synced({ context });
  const synced = updateHeader(current.model, message);

  return synced.model === current.model ? result
    : { ...result, model: observeScreen({ ...model, header: { lifetime: current.lifetime, model: synced.model } }, 'header', message, current.model, synced.model, 'page') };
};

/** One message for the header's controls. A late one of a retired session or shell is dropped. */
export const headerMessage = (model: Model, generation: number, lifetime: number, message: HeaderMessage, sender: Sender = 'page'): Result => {
  const current = model.header;
  const context = current?.model.context;

  if (!current || !context || context.generation !== generation || context.lifetime !== lifetime || model.session?.reporter !== generation) return { model };
  const result = updateHeader(current.model, message);
  // Spike (malleable UI): the header's agent host sees the step; `sender` is `agent` after admission, `host` for its restores.
  const next = observeScreen({ ...model, header: { lifetime: current.lifetime, model: result.model } }, 'header', message, current.model, result.model, sender);

  return { model: next, commands: [
    ...lift(context, result.commands),
    ...(result.outs ?? []).map(out => Navigate({ request: NavigationRequest.Push({ url: out.url, state: out.threadId ? { sotaiOpenCommentThread: out.threadId } : null }), id: null, lifetime: model.routeLifetime })),
  ] };
};
