import { Predicate } from 'effect';
import { Command, type Update } from 'foldkit';
import { init as initSidebar, update as updateSidebar } from '../../sidebar/page/update';
import { type Context } from '../../sidebar/page/model';
import { type Out, type Result as SidebarResult } from '../../sidebar/page/types';
import { Message as SidebarMessage } from '../../sidebar/page/message';
import { isReplayAvailable, isSentryEnabled } from '../../../sentry';
import { Message as HeaderMessage } from '../../header/native/message';
import { Navigate } from './commands';
import { headerMessage } from './headerUpdate';
import { openSwitcher, switcherResult } from './switcherUpdate';
import { update as updateSwitcher, type SwitcherOverlay } from '../../switcher/page/update';
import { type Resources } from './update';
import { choseStage } from './agentHost';
import { observeScreen, type Sender } from './agentHostState';
import { NavigationRequest } from './location';
import { Message } from './message';
import { type Model } from './model';
import { Message as ShellMessage, update as updateShell } from '../shell/model';
import { shellSpace } from '../shell/route';
import { Message as SessionMessage } from '../session/message';
import { RequestLogout } from '../session/logout';
import { update as updateSession } from '../session/update';

type Result = Update.Return<Model, Message, Resources>;

type Publish = (result: Result) => Result;

/** The sidebar's view of where it is: the open space, page and folder, the person and the language. */
const contextOf = (model: Model): Context | null => {
  const phase = model.auth.phase;
  const space = shellSpace(model.route);

  if (!model.session || !space || phase._tag !== 'Authenticated') return null;
  const route = model.route;

  return {
    generation: model.session.reporter, lifetime: model.shell.lifetime, space, subject: model.session.subject, userName: phase.state.user.name, username: phase.state.user.username ?? '', isAdmin: phase.state.user.isAdmin, errorReporting: isSentryEnabled(), replayAvailable: isReplayAvailable(),
    demo: phase.state.demo !== undefined, microsoftSignIn: phase.state.signIn.microsoft, locale: model.locale, memberships: phase.state.memberships,
    activeId: route._tag === 'Page' ? route.id : null, folderPath: route._tag === 'Folder' ? route.path : null, graphActive: route._tag === 'Graph',
  };
};

/** Lifts the sidebar's commands. A result is dropped by `sidebarMessage` if its session or shell lifetime is gone by the time it arrives. */
const lift = (context: Context, commands: SidebarResult['commands']) => (commands ?? []).map(command =>
  Command.mapMessage(command, (message): Message => Message.Sidebar({ generation: context.generation, lifetime: context.lifetime, message })));

/** What the shell does for each request of the sidebar. */
const apply = (model: Model, outs: ReadonlyArray<Out>, publish: Publish): Result => {
  let next = model;
  const commands: Array<NonNullable<Result['commands']>[number]> = [];
  let shellChanged = false;

  for (const out of outs) {
    switch (out._tag) {
      case 'Navigate':
        commands.push(Navigate({ request: NavigationRequest.Push({ url: out.url, state: null }), id: null, lifetime: next.routeLifetime }));
        break;
      case 'CloseMobile': next = { ...next, shell: updateShell(next.shell, ShellMessage.CloseMobile()) }; shellChanged = true; break;
      case 'OpenSearch': {
        next = { ...next, shell: updateShell(next.shell, ShellMessage.OpenSearch({ query: out.query })) };
        const opened = openSwitcher(next, publish);
        next = opened.model;
        commands.push(...(opened.commands ?? []));
        shellChanged = true;
        break;
      }

      // Same entry, same history state: only the query changes.
      case 'ReplaceUrl':
        commands.push(Navigate({ request: NavigationRequest.Replace({ url: out.url, state: null, preserveState: true }), id: null, lifetime: next.routeLifetime }));
        break;
      case 'NavigateToNewBase':
        commands.push(Navigate({ request: NavigationRequest.Push({ url: out.url, state: { sotaiConfigureBase: out.pageId } }), id: null, lifetime: next.routeLifetime }));
        break;
      case 'OpenMembers': {
        const space = shellSpace(next.route);

        if (!space || !next.session) break;
        const opened = headerMessage(next, next.session.reporter, next.shell.lifetime, HeaderMessage.AccessOpened({ id: space, title: null }));
        next = opened.model;
        commands.push(...(opened.commands ?? []));
        break;
      }

      case 'SignOut': {
        if (next.auth.phase._tag === 'Authenticated') commands.push(Command.mapMessage(RequestLogout({ generation: next.auth.generation }), (message): Message => Message.Session({ message })));
        break;
      }

      case 'RefreshSession': {
        const refreshed = updateSession(next.auth, SessionMessage.Refresh({ generation: next.auth.generation }));
        next = { ...next, auth: refreshed.model };
        commands.push(...(refreshed.commands ?? []).map(command => Command.mapMessage(command, (message): Message => Message.Session({ message }))));
        break;
      }
    }
  }

  const done: Result = { model: shellChanged ? { ...next, revision: next.revision + 1 } : next, commands };

  return shellChanged ? publish(done) : done;
};

/**
 * Keeps the sidebar in step with the root: it exists while a private space route and a signed-in session do, starts again
 * when the shell does, and is told the route whenever it changes. Runs after every root update.
 */
export const withSidebar = (result: Result): Result => {
  const model = result.model;
  const context = contextOf(model);

  if (!context) return model.sidebar ? { ...result, model: { ...model, sidebar: null } } : result;
  const current = model.sidebar;

  if (!current || current.lifetime !== context.lifetime || current.model.context.generation !== context.generation) {
    const started = initSidebar(context);

    return { model: { ...model, sidebar: { lifetime: context.lifetime, model: started.model } }, commands: [...(result.commands ?? []), ...lift(context, started.commands)] };
  }

  const message = SidebarMessage.Synced({ context });
  const synced = updateSidebar(current.model, message);

  if (synced.model === current.model) return result;
  const next = observeScreen({ ...model, sidebar: { lifetime: current.lifetime, model: synced.model } }, 'sidebar', message, current.model, synced.model, 'page');

  return { model: next, commands: [...(result.commands ?? []), ...lift(context, synced.commands)] };
};

/**
 * One message for the sidebar. Late messages of a retired session or shell are dropped here. `sender` is for the
 * agent host (spike): `agent` after admission, `host` for its own restores.
 */
export const sidebarMessage = (model: Model, generation: number, lifetime: number, message: SidebarMessage, publish: Publish, sender: Sender = 'page'): Result => {
  const current = model.sidebar;
  const context = current?.model.context;

  if (!current || !context || context.generation !== generation || context.lifetime !== lifetime || model.session?.reporter !== generation) return { model };
  if (Predicate.isTagged(message, 'ChoseStage')) return choseStage(model, 'sidebar', message.keep, (root, restore, sender) =>
    // SAFETY: The sidebar host configuration produces only sidebar messages. Retain the admitted envelope's lease.
    sidebarMessage(root, generation, lifetime, restore as SidebarMessage, publish, sender));
  const result = updateSidebar(current.model, message);
  const next: Model = observeScreen({ ...model, sidebar: { lifetime: current.lifetime, model: result.model } }, 'sidebar', message, current.model, result.model, sender);
  const applied = apply(next, result.outs ?? [], publish);

  return { model: applied.model, commands: [...lift(context, result.commands), ...(applied.commands ?? [])] };
};

/** The sidebar message that opens the dialog of each quick switcher action. The search closes first, so two modals never stack. */
const dialogMessage = (overlay: SwitcherOverlay, query: string): SidebarMessage => {
  switch (overlay) {
    case 'help': return SidebarMessage.OpenedHelp();
    case 'newBase': return SidebarMessage.OpenedNewBase({ dir: '' });
    case 'taskBoard': return SidebarMessage.OpenedTaskBoard();
    case 'saveBase': return SidebarMessage.OpenedSaveBase({ query });
  }
};

/** One message for the switcher. Its overlay actions open the sidebar's native dialogs, which the shell overlay no longer holds. */
export const switcherMessage = (model: Model, lifetime: number, result: ReturnType<typeof updateSwitcher>, publish: Publish): Result => {
  const folded = switcherResult(model, lifetime, result, publish);
  const out = result.outMessage;

  if (out?._tag !== 'OpenOverlay' || !model.session) return folded;
  const opened = sidebarMessage(folded.model, model.session.reporter, model.shell.lifetime, dialogMessage(out.overlay, out.query), publish);

  return { model: opened.model, commands: [...(folded.commands ?? []), ...(opened.commands ?? [])] };
};
