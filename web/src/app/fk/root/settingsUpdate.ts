import { Predicate } from 'effect';
import { resolveSpaceRole } from '../../auth/roles';
import { type Update } from 'foldkit';
import { Message as SettingsMessage } from '../../settings/page/message';
import { init as initSettings, update as updateSettings, type Out } from '../../settings/page/update';
import { lifted, childTitle } from './childResults';
import { Navigate } from './commands';
import { NavigationRequest } from './location';
import { Message } from './message';
import { type Model } from './model';
import { openedByShell } from './shellOuts';
import { type Resources } from './update';
import { choseStage } from './agentHost';
import { observeScreen, type Sender } from './agentHostState';

type Result = Update.Return<Model, Message, Resources>;

type Publish = (result: Result) => Result;

/** The address a request of the screen leads to: its own page with another tab, or any link it holds. */
const urlOf = (model: Model, out: Extract<Out, { _tag: 'SelectTab' | 'Open' }>): string => {
  if (out._tag === 'Open') return out.url;
  const params = new URLSearchParams(model.location.search);
  params.set('tab', out.tab);

  return `${model.location.pathname}?${params.toString()}`;
};

/**
 * Folds one result of the settings page into the root: its commands for this route lifetime, the address it asks for, and
 * the publish dialog it asks of the shell. The shell owns that dialog, so two modals never stack.
 */
const settingsResult = (model: Model, lifetime: number, result: ReturnType<typeof updateSettings>, publish: Publish): Result => {
  const titled: Model = { ...model, child: { _tag: 'SpaceSettings', lifetime, model: result.model } };
  const outs = result.outs ?? [];

  const navigation = outs.flatMap(out => out._tag === 'OpenPublish' ? [] : [Navigate({
    request: NavigationRequest.Push({ url: urlOf(model, out), state: null }), id: null, lifetime })]);

  const opened = openedByShell(titled, outs.filter(out => out._tag === 'OpenPublish'), publish);
  const commands = [...lifted(model, lifetime, result, (message: SettingsMessage): Message => Message.SpaceSettings({ lifetime, message })), ...navigation, ...(opened.commands ?? [])];
  const done: Result = { model: opened.model, commands };

  return opened.model.shell === model.shell ? done : publish(done);
};

export const beginSettings = (model: Model, lifetime: number): Result => {
  const route = model.route;

  if (route._tag !== 'SpaceSettings') return { model };
  const phase = model.auth.phase;

  return settingsResult({ ...model, title: childTitle('SpaceSettings', model.locale, model.brand) ?? model.title }, lifetime, initSettings({
    space: route.space, locale: model.locale, role: phase._tag === 'Authenticated' ? resolveSpaceRole(phase.state.memberships, undefined, route.space) ?? null : null,
    dialogId: `foldkit-settings-dialog-${model.instance}-${lifetime}`, tabsId: `foldkit-settings-tabs-${model.instance}-${lifetime}`,
  }), result => result);
};

/** One message for the settings page. `sender` is for its agent host (spike): `agent` after admission, `host` for its restores. */
export const settingsMessage = (model: Model, lifetime: number, message: SettingsMessage, publish: Publish, sender: Sender = 'page'): Result => {
  const child = model.child;

  if (child._tag !== 'SpaceSettings' || child.lifetime !== lifetime) return { model };
  if (Predicate.isTagged(message, 'ChoseStage')) return choseStage(model, 'settings', message.keep, (root, restore, sender) =>
    // SAFETY: The settings host configuration produces only settings messages. Retain the admitted envelope's lease.
    settingsMessage(root, lifetime, restore as SettingsMessage, publish, sender));
  const result = updateSettings(child.model, message);
  const folded = settingsResult(model, lifetime, result, publish);

  return { ...folded, model: observeScreen(folded.model, 'settings', message, child.model, result.model, sender) };
};

/** A language change: the screen redraws in it. */
export const settingsLocale = (model: Model, publish: Publish): Result => {
  const child = model.child;

  return child._tag === 'SpaceSettings' ? settingsResult(model, child.lifetime, updateSettings(child.model, SettingsMessage.ChangedLocale({ locale: model.locale })), publish) : { model };
};
