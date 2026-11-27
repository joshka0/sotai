import { Command, type Update } from 'foldkit';
import { ClosePresenceLater, RenamePage, ResolveAncestor } from '../shell/commands';
import { update as updateShell } from '../shell/model';
import { shellSpace } from '../shell/route';
import { type BridgeEvent } from './bridge';
import { Message } from './message';
import { type Model } from './model';
import { refreshNativeBoardPermission } from './nativeBoard';
import { openSwitcher } from './switcherUpdate';
import { type Resources } from './update';
import { whileCurrent } from './whileCurrent';

type Result = Update.Return<Model, Message, Resources>;

/** A message of the shell (rename, presence, search, header context) that the island or a native view sent. Only the open session's current route may change the shell. */
export const shellEvent = (model: Model, event: Extract<BridgeEvent, { _tag: 'Shell' }>, publish: (result: Result) => Result): Result => {
  const space = shellSpace(model.route);

  if (!model.session || event.generation !== model.session.reporter || event.routeLifetime !== model.routeLifetime || !space) return { model };
  const message = event.message;
  const header = model.shell.header;
  const context = model.shell.headerContext;

  if (message._tag === 'HeaderContextChanged' && (message.context.space !== space ||
      message.context.pageId !== (header?.pageId ?? null) || message.context.pagePath !== (header?.pagePath ?? null))) return { model };

  if (message._tag === 'OpenAncestor') {
    if (!context?.ancestors.some(ancestor => ancestor.path === message.path)) return { model };

    return { model, commands: [Command.mapEffect(Command.mapMessage(ResolveAncestor({ generation: event.generation, lifetime: event.routeLifetime, space, path: message.path }), (value): Message => value),
      effect => whileCurrent(effect, event.routeLifetime, model))] };
  }

  const canRename = !!header?.pageId && !!context && context.canEdit && !context.isLocal && !header.fileActions;

  if ((message._tag === 'StartRename' || message._tag === 'EditRename' || message._tag === 'CommitRename') && !canRename) return { model };
  const shell = updateShell(model.shell, event.message);

  if (shell === model.shell) return { model };

  const commands = message._tag === 'CommitRename' && shell.rename.sequence !== model.shell.rename.sequence && header?.pageId && shell.rename.optimistic
    ? [Command.mapEffect(Command.mapMessage(RenamePage({ generation: event.generation, lifetime: event.routeLifetime, sequence: shell.rename.sequence,
      pageId: header.pageId, space, title: shell.rename.optimistic }), (value): Message => value), effect => whileCurrent(effect, event.routeLifetime, model))]
    : message._tag === 'PresenceLeave' ? [Command.mapEffect(Command.mapMessage(ClosePresenceLater({ generation: event.generation,
      lifetime: event.routeLifetime, sequence: shell.presenceSequence }), (value): Message => value), effect => whileCurrent(effect, event.routeLifetime, model))] : [];

  const refreshed = refreshNativeBoardPermission({ ...model, shell, revision: model.revision + 1 });

  if (message._tag === 'OpenSearch') {
    const opened = openSwitcher(refreshed.model, publish);

    return publish({ model: opened.model, commands: [...commands, ...(refreshed.commands ?? []), ...(opened.commands ?? [])] });
  }

  return publish({ model: refreshed.model, commands: [...commands, ...(refreshed.commands ?? [])] });
};
