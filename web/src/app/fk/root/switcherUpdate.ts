import { Command } from 'foldkit';
import { init as initSwitcher, update as updateSwitcher } from '../../switcher/page/update';
import { Message as ShellMessage, update as updateShell } from '../shell/model';
import { shellSpace } from '../shell/route';
import { Message } from './message';
import { type Model } from './model';
import { CycleTheme } from './commands';
import { whileCurrent } from './whileCurrent';

type Result = Readonly<{ model: Model; commands?: ReadonlyArray<any> }>;

type Publish = <R extends Result>(result: R) => any;

/** Folds a switcher result into the root: any out message closes the search in the shell. The overlay actions are the sidebar's native dialogs: `switcherMessage` opens them. */
export const switcherResult = (model: Model, lifetime: number, result: ReturnType<typeof updateSwitcher>, publish: Publish): Result => {
  const out = result.outMessage;
  const shell = out ? updateShell(model.shell, ShellMessage.CloseSearch()) : model.shell;

  const commands = [...(result.commands ?? []).map(command => Command.mapEffect(
    Command.mapMessage(command, (message): Message => Message.Switcher({ lifetime, message })),
    effect => whileCurrent(effect, model.routeLifetime, model),
  )), ...(out?._tag === 'CycleTheme' ? [CycleTheme({})] : [])];

  const next: Result = { model: { ...model, shell, switcher: { lifetime, model: result.model }, revision: shell === model.shell ? model.revision : model.revision + 1 }, commands };

  return shell === model.shell ? next : publish(next);
};

export const openSwitcher = (model: Model, publish: Publish): Result => {
  if (!model.session || model.auth.phase._tag !== 'Authenticated') return { model };
  const lifetime = model.shell.searchVersion;

  return switcherResult(model, lifetime, initSwitcher({
    id: `foldkit-switcher-${model.instance}-${lifetime}`, space: shellSpace(model.route) ?? '', subject: model.session.subject,
    memberships: model.auth.phase.state.memberships, locale: model.locale, query: model.shell.searchQuery,
  }), publish);
};
