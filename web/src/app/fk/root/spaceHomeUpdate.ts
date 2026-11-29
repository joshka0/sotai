import { type Update } from 'foldkit';
import i18next from 'i18next';
import { Message as SpaceHomeMessage } from '../../spaceHome/page/message';
import { type Model as SpaceHomeModel } from '../../spaceHome/page/model';
import { pageOf, screenOf } from '../../spaceHome/page/rules';
import { init as initSpaceHome, update as updateSpaceHome } from '../../spaceHome/page/update';
import { lifted } from './childResults';
import { Message } from './message';
import { type Model } from './model';
import { openedByShell } from './shellOuts';
import { type Resources } from './update';

type Result = Update.Return<Model, Message, Resources>;

type Publish = (result: Result) => Result;

/**
 * The tab title. A 403 and a 404 name themselves. A root page names itself through the island, so the title stays what it
 * reported. Anything else is the product name: the listing names nothing of its own.
 */
const titleOf = (model: Model, home: SpaceHomeModel): string => {
  const t = i18next.getFixedT(model.locale, 'app');

  switch (screenOf(home)._tag) {
    case 'NoAccess': return `${String(t('routes.noAccess.title'))} · ${model.brand}`;
    case 'NoSpace': return `${String(t('routes.notFound.title'))} · ${model.brand}`;
    case 'Page': return model.title;
    default: return model.brand;
  }
};

/**
 * Folds one result of the space home into the root: its title, its commands for this route lifetime and the dialogs it asks
 * of the shell. The island draws the root page, so a change of that page is published to it.
 */
export const spaceHomeResult = (model: Model, lifetime: number, result: ReturnType<typeof updateSpaceHome>, publish: Publish): Result => {
  const before = model.child._tag === 'SpaceHome' ? pageOf(model.child.model) : null;
  const titled: Model = { ...model, title: titleOf(model, result.model), child: { _tag: 'SpaceHome', lifetime, model: result.model } };
  const opened = openedByShell(titled, result.outs ?? [], publish);
  const commands = [...lifted(model, lifetime, result, (message: SpaceHomeMessage): Message => Message.SpaceHome({ lifetime, message })), ...(opened.commands ?? [])];
  const done: Result = { model: opened.model, commands };

  if (pageOf(result.model) !== before) return publish({ ...done, model: { ...opened.model, revision: opened.model.revision + 1 } });

  return opened.model.shell === model.shell ? done : publish(done);
};

export const beginSpaceHome = (model: Model, lifetime: number): Result => {
  const route = model.route;

  if (route._tag !== 'SpaceHome') return { model };
  const phase = model.auth.phase;

  return spaceHomeResult(model, lifetime, initSpaceHome({
    space: route.space, locale: model.locale, role: phase._tag === 'Authenticated' ? phase.state.memberships[route.space] ?? null : null,
    dialogId: `foldkit-space-home-${model.instance}-${lifetime}`,
  }), result => result);
};

export const spaceHomeMessage = (model: Model, lifetime: number, message: SpaceHomeMessage, publish: Publish): Result =>
  model.child._tag === 'SpaceHome' && model.child.lifetime === lifetime
    ? spaceHomeResult(model, lifetime, updateSpaceHome(model.child.model, message), publish) : { model };

/** A language change: the screen redraws in it, and a tab title in words (the 403 and 404 ones) follows. */
export const spaceHomeLocale = (model: Model, publish: Publish): Result => {
  const child = model.child;

  return child._tag === 'SpaceHome' ? spaceHomeResult(model, child.lifetime, updateSpaceHome(child.model, SpaceHomeMessage.ChangedLocale({ locale: model.locale })), publish) : { model };
};
