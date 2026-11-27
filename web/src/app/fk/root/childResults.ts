import { Schema } from 'effect';
import { init as initActivity, update as updateActivity } from '../adminActivity/update';
import { Message as ActivityMessage } from '../adminActivity/model';
import { Command, type Update } from 'foldkit';
import i18next from 'i18next';
import { Message as HomeMessage } from '../../home/page/message';
import { type Model as HomeModel } from '../../home/page/model';
import { init as initHome, update as updateHome } from '../../home/page/update';
import { type ImportJobs } from '../../onboarding/importReport/importJobs';
import { Message as ImportMessage } from '../../onboarding/importReport/message';
import { type Model as ImportModel } from '../../onboarding/importReport/model';
import { init as initOAuth, update as updateOAuth } from '../../oauthConsent/page/update';
import { type TrashApi } from '../api/trash';
import { type TrashEffects } from '../uiEffects';
import { update as updateImport } from '../../onboarding/importReport/update';
import { update as updateTrash } from '../../trash/page/update';
import { Message as TrashMessage } from '../../trash/page/message';
import { Message as OAuthMessage } from '../../oauthConsent/page/message';
import { Message as SharedLinksMessage } from '../../sharedLinks/page/message';
import { init as initSharedLinks, update as updateSharedLinks } from '../../sharedLinks/page/update';
import { Navigate } from './commands';
import { NavigationRequest } from './location';
import { Message } from './message';
import { Child, type Model } from './model';

const ChildVariants = Child.pipe(Schema.toTaggedUnion('_tag')).cases;
import { type RootBridge } from './services';
import { whileCurrent } from './whileCurrent';

type Result = Update.Return<Model, Message, RootBridge | ImportJobs | TrashApi | TrashEffects>;

/** A child's commands run for one route lifetime: they end with `Retired` when the route or session retires. */
export const lifted = <A, E, R>(
  model: Model, lifetime: number, result: { commands?: ReadonlyArray<Command.Command<A, E, R>> | undefined },
  toMessage: (message: A) => Message,
) => (result.commands ?? []).map(command => Command.mapEffect(
  Command.mapMessage(command, toMessage), effect => whileCurrent(effect, lifetime, model)));

export const importResult = (model: Model, lifetime: number, result: ReturnType<typeof updateImport>): Result => ({
  model: { ...model, child: { _tag: 'ImportReport', lifetime, model: result.model } },
  commands: lifted(model, lifetime, result, (message: ImportMessage): Message => Message.ImportReport({ lifetime, message })),
});

export const trashResult = (model: Model, lifetime: number, result: ReturnType<typeof updateTrash>): Result => ({
  model: { ...model, child: { _tag: 'Trash', lifetime, model: result.model } },
  commands: lifted(model, lifetime, result, (message: TrashMessage): Message => Message.Trash({ lifetime, message })),
});

export const activityResult = (model: Model, lifetime: number, result: ReturnType<typeof updateActivity>): Result => ({
  model: { ...model, child: { _tag: 'Activity', lifetime, model: result.model } },
  commands: lifted(model, lifetime, result, (message: ActivityMessage): Message => Message.Activity({ lifetime, message })),
});

export const activityMessage = (model: Model, lifetime: number, message: ActivityMessage): Result =>
  model.child._tag === 'Activity' && model.child.lifetime === lifetime
    ? activityResult(model, lifetime, updateActivity(model.child.model, message)) : { model };

export const sharedLinksResult = (model: Model, lifetime: number, result: ReturnType<typeof updateSharedLinks>): Result => ({
  model: { ...model, child: { _tag: 'SharedLinks', lifetime, model: result.model } },
  commands: lifted(model, lifetime, result, (message: SharedLinksMessage): Message => Message.SharedLinks({ lifetime, message })),
});

/** The redirect of `/` replaces the history entry, so Back does not return to `/` and bounce again. */
export const homeResult = (model: Model, lifetime: number, result: { model: HomeModel }): Result => {
  const before = model.child._tag === 'Home' ? model.child.model.list._tag : null;
  const list = result.model.list;

  return {
    model: { ...model, child: { _tag: 'Home', lifetime, model: result.model } },
    commands: list._tag === 'Redirecting' && before !== 'Redirecting'
      ? [Navigate({ request: NavigationRequest.Replace({ url: `/s/${list.space}`, state: null, preserveState: false }), id: null, lifetime })]
      : [],
  };
};

export const oauthResult = (model: Model, lifetime: number, result: ReturnType<typeof updateOAuth>): Result => ({
  model: { ...model, child: { _tag: 'OAuthConsent', lifetime, model: result.model } },
  commands: lifted(model, lifetime, result, (message: OAuthMessage): Message => Message.OAuthConsent({ lifetime, message })),
});

/** The native screens that have no state of their own to start, or a small one. Null when the route is not one of them. */
export const beginScreen = (model: Model, lifetime: number): Result | null => {
  switch (model.route._tag) {
    case 'Activity': return activityResult({ ...model, title: childTitle('Activity', model.locale, model.brand) ?? model.title }, lifetime, initActivity(model.locale, model.session?.isAdmin === true));
    case 'NotFound': return { model: { ...model, title: childTitle('NotFound', model.locale, model.brand) ?? model.title, child: { _tag: 'NotFound', lifetime } } };
    case 'Tours': return { model: { ...model, title: childTitle('Tours', model.locale, model.brand) ?? model.title, child: ChildVariants.Tours.make({ lifetime }) } };
    case 'Home': return homeResult(model, lifetime, initHome());
    case 'SharedLinks': return sharedLinksResult({ ...model, title: childTitle('SharedLinks', model.locale, model.brand) ?? model.title }, lifetime, initSharedLinks({ locale: model.locale }));
    case 'OAuthConsent': return oauthResult({ ...model, title: childTitle('OAuthConsent', model.locale, model.brand) ?? model.title }, lifetime, initOAuth());
    default: return null;
  }
};

export const homeMessage = (model: Model, lifetime: number, message: HomeMessage): Result =>
  model.child._tag === 'Home' && model.child.lifetime === lifetime
    ? homeResult(model, lifetime, updateHome(model.child.model, message)) : { model };

export const sharedLinksMessage = (model: Model, lifetime: number, message: SharedLinksMessage): Result =>
  model.child._tag === 'SharedLinks' && model.child.lifetime === lifetime
    ? sharedLinksResult(model, lifetime, updateSharedLinks(model.child.model, message)) : { model };

export const oauthMessage = (model: Model, lifetime: number, message: OAuthMessage): Result =>
  model.child._tag === 'OAuthConsent' && model.child.lifetime === lifetime
    ? oauthResult(model, lifetime, updateOAuth(model.child.model, message)) : { model };

/** The document title of a native screen, or null for a screen that keeps the product name. */
export const childTitle = (tag: Model['child']['_tag'], locale: string, brand: string): string | null => {
  const key = tag === 'Activity' ? 'activity.title' : tag === 'Trash' ? 'trash.title' : tag === 'SharedLinks' ? 'sharedLinks.title' : tag === 'NotFound' ? 'routes.notFound.title' : tag === 'Tours' ? 'tours.title' : tag === 'OAuthConsent' ? 'oauth.consent.title' : tag === 'SpaceSettings' ? 'spaceSettings.title' : null;

  return key === null ? null : `${i18next.getFixedT(locale, 'app')(key)} · ${brand}`;
};
