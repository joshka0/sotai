import { appliers } from './agentAppliers';
import { Child as ChildConstructor } from './model';
import { type SessionLogout } from '../session/logout';
import { Predicate, Match, Data } from 'effect';
import { Command, type Update } from 'foldkit';
import { instanceTheme, productName } from '../../../theme';
import { logoOf, themeChanged } from './themeUpdate';
import { type ImportJobs } from '../../onboarding/importReport/importJobs';
import { Message as ImportMessage } from '../../onboarding/importReport/message';
import { type Model as ImportModel } from '../../onboarding/importReport/model';
import { update as updateImport } from '../../onboarding/importReport/update';
import { beginFolder, folderLocale, folderMessage } from './folderUpdate';
import { beginSpaceHome, spaceHomeLocale, spaceHomeMessage } from './spaceHomeUpdate';
import { beginInvite, inviteMessage } from './inviteUpdate';
import { shellEvent } from './shellEvent';
import { beginSettings, settingsLocale, settingsMessage } from './settingsUpdate';
import { pageOf } from '../../spaceHome/page/rules';
import { activityMessage, beginScreen, childTitle, homeMessage, importResult, oauthMessage, sharedLinksMessage, trashResult } from './childResults';
import { type TrashApi } from '../api/trash';
import { type SessionApi } from '../api/session';
import { ApplyEvent, type EventEffects } from '../events/command';
import { ObserveSession, type SessionObservers, type SessionRetirement } from '../session/command';
import { Message as SessionMessage } from '../session/message';
import { init as initSession, update as updateSession } from '../session/update';
import { init as initShell } from '../shell/model';
import { shellSpace } from '../shell/route';
import { Message as TrashMessage } from '../../trash/page/message';
import { type SwitcherEffects } from '../../switcher/page/command';
import { update as updateSwitcher } from '../../switcher/page/update';
import { sidebarMessage, switcherMessage, withSidebar } from './sidebarUpdate';
import { agentCall, agentMarks, agentUndo, agentPanelMessage, proposedTour, secretFilled } from './agentHost';
import { withAgentHost } from './agentHostState';
import { dismissedWelcome, endedTour, startedBuiltIn, withTourAnnouncement } from './tourHost';
import { withHeader, headerMessage } from './headerUpdate';
import { type QueryStore } from '../../sidebar/page/store';
import { init as initTrash, update as updateTrash } from '../../trash/page/update';
import { matchesInvite, type BridgeEvent, type IslandInputs } from './bridge';
import { LeaveDocument, Navigate, NavigateInvite, Publish, Retire } from './commands';
import { NavigationRequest, type Location } from './location';
import { beginNativeBoard, focusNativeBoard, refreshNativeBoardPermission, updateNativeBoard } from './nativeBoard';
import { isDocumentRoute } from './documentRoute';
import { Message } from './message';
import { type Model, type Session } from './model';
import { routeFor, type AppRoute } from './routes';
import { RootBridge } from './services';
import {  type TrashEffects } from '../uiEffects';

export type Resources = QueryStore | SessionLogout | RootBridge | ImportJobs | TrashApi | TrashEffects | SwitcherEffects | SessionApi | SessionRetirement | SessionObservers | EventEffects;

type Result = Update.Return<Model, Message, Resources>;

export const isPrivate = (route: AppRoute): boolean => {
  return Match.value(route).pipe(
    Match.tag('ShareHome', 'SharePage', 'Invite', 'PublicHome', 'PublicPage', 'PublicNotFound', 'EmptyPublicBranch', (_route) => false),
    Match.tag('Redirect', (route) => route.private),
    Match.orElse((_route) => true),
  );
};

const inputs = (model: Model): IslandInputs => ({
  revision: model.revision, branch: model.branch, routeLifetime: model.routeLifetime,
  route: model.route, location: model.location, locale: model.locale,
  home: Predicate.isTagged(model.child, 'SpaceHome') ? pageOf(model.child.model) : null,
  auth: model.auth,
  shell: model.shell,
  subject: model.session?.subject ?? null, isAdmin: model.session?.isAdmin ?? null, reporter: model.session?.reporter ?? null,
});

const publish = (result: Result): Result => {
  const auth = result.model.auth;

  const observed = Predicate.isTagged(auth.phase, 'Authenticated') || Predicate.isTagged(auth.phase, 'Guest')
    ? [Command.mapMessage(ObserveSession({ generation: auth.generation, sequence: auth.sequence }),
      message => Message.Session({ message }))] : [];

  const resultCommands = result.commands ?? [];

  return { ...result, commands: [...resultCommands, ...observed, Publish({ inputs: inputs(result.model) })] };
};

const ImportState = Data.taggedEnum<ImportModel['state']>();

const beginChild = (model: Model): Result => {
  const lifetime = model.routeLifetime;

  if (Predicate.isTagged(model.route, 'Invite')) return beginInvite(model, lifetime);
  const session = model.session;

  if (!session || !isPrivate(model.route)) return { model };

  if (Predicate.isTagged(model.route, 'NativeBoard')) return beginNativeBoard(model);

  if (Predicate.isTagged(model.route, 'Folder')) return beginFolder(model, lifetime);

  if (Predicate.isTagged(model.route, 'SpaceHome')) return beginSpaceHome(model, lifetime);

  if (Predicate.isTagged(model.route, 'SpaceSettings')) return beginSettings(model, lifetime);

  if (Predicate.isTagged(model.route, 'ImportReport')) {
    const child: ImportModel = { subject: session.subject, locale: model.locale, jobId: '', generation: 0, state: ImportState.Idle() };

    return importResult(model, lifetime, updateImport(child, ImportMessage.ChangedRoute({ jobId: model.route.jobId })));
  }

  if (Predicate.isTagged(model.route, 'Trash')) return trashResult({ ...model, title: childTitle('Trash', model.locale, model.brand) ?? model.title }, lifetime, initTrash({
    subject: session.subject, locale: model.locale, isAdmin: session.isAdmin,
    search: model.location.search, dialogId: `foldkit-trash-${model.instance}-${lifetime}`,
  }));

  return beginScreen(model, lifetime) ?? { model };
};

const redirect = (model: Model): Result => Predicate.isTagged(model.route, 'Redirect') && (!model.route.private || model.session)
  ? { model, commands: [Navigate({ request: NavigationRequest.Replace({ url: model.route.url, state: null, preserveState: false }), id: null, lifetime: model.routeLifetime })] }
  : { model };

export const init = (location: Location, hostSite: string | null, locale: string, language: string, instance: string, awaitPrevious: boolean, collapsed = false, width?: number, agentSurface = false): Result => {
  const session = initSession(awaitPrevious);

  const model: Model = {
    location, hostSite, locale, language, siteLanguage: null, instance, route: routeFor(location.pathname, location.search, location.hash, hostSite),
    branch: 1, routeLifetime: 1, revision: 1, brand: productName(), brandLogo: logoOf(instanceTheme()), title: productName(), session: null, switcher: null,
    auth: session.model, shell: initShell(collapsed, width), header: null, sidebar: null, agentSurface, agentDetails: false, agentOutline: { clicks: [], typing: [] }, agent: null, tour: null, welcomeDismissed: false, child: ChildConstructor.members[0].make({}),
  };

  const redirected = redirect(model);
  const begun = Predicate.isTagged(redirected.model.route, 'Invite') ? beginInvite(redirected.model, redirected.model.routeLifetime) : { model: redirected.model, commands: [] };

  const redirectedCommands = redirected.commands ?? [];

  const begunCommands = begun.commands ?? [];

  return publish({ model: begun.model, commands: [
    ...(session.commands ?? []).map(command => Command.mapMessage(command, message => Message.Session({ message }))),
    ...redirectedCommands, ...begunCommands,
  ] });
};

const sessionProjection = (model: Model): Session | null => {
  const phase = model.auth.phase;

  return isPrivate(model.route) && Predicate.isTagged(phase, 'Authenticated')
    ? { branch: model.branch, reporter: model.auth.generation, subject: phase.state.user.id, isAdmin: phase.state.user.isAdmin }
    : null;
};

const changedLocation = (model: Model, location: Location): Result => {
  const route = routeFor(location.pathname, location.search, location.hash, model.hostSite);
  const branchChanged = isPrivate(route) !== isPrivate(model.route);

  const leaving = branchChanged && isPrivate(model.route) && Predicate.isTagged(model.auth.phase, 'Authenticated')
    ? updateSession(model.auth, SessionMessage.LeavePrivate({ generation: model.auth.generation })) : null;

  const routeChanged = location.pathname !== model.location.pathname || branchChanged;
  const oldSite = Predicate.isTagged(model.route, 'PublicHome') || Predicate.isTagged(model.route, 'PublicPage') ? model.route : null;
  const newSite = Predicate.isTagged(route, 'PublicHome') || Predicate.isTagged(route, 'PublicPage') ? route : null;
  const sameSite = oldSite && newSite && oldSite.space === newSite.space && oldSite.mode === newSite.mode;

  let next: Model = {
    ...model, location, route, revision: model.revision + 1,
    branch: model.branch + (branchChanged ? 1 : 0),
    routeLifetime: model.routeLifetime + (routeChanged ? 1 : 0),
    title: routeChanged ? model.brand : model.title,
    siteLanguage: routeChanged && !sameSite ? null : model.siteLanguage,
    auth: leaving?.model ?? model.auth,
    session: null,
    shell: routeChanged ? { ...model.shell, mobileOpen: false, header: null, headerContext: null, presence: [], presenceOpen: false,
      presenceSequence: model.shell.presenceSequence + 1,
      rename: { editing: false, draft: '', optimistic: null, sequence: model.shell.rename.sequence + 1 },
      searchOpen: shellSpace(route) && location.pathname === model.location.pathname ? model.shell.searchOpen : false } : model.shell,
    child: routeChanged ? ChildConstructor.members[0].make({}) : model.child,
  };

  next = { ...next, session: sessionProjection(next) };

  if (next.session && shellSpace(route) && !shellSpace(model.route)) {
    next = { ...next, shell: { ...next.shell, lifetime: next.routeLifetime } };
  }

  let result: Result;

  if (routeChanged) {
    result = beginChild(next);
    const resultCommands2 = result.commands ?? [];

    result = { ...result, commands: [Retire({ lifetime: model.routeLifetime }), ...resultCommands2] };
  } else if (Predicate.isTagged(next.child, 'Trash')) {
    result = trashResult(next, next.child.lifetime, updateTrash(next.child.model, TrashMessage.ChangedSearch({ search: location.search })));
  } else if (Predicate.isTagged(next.child, 'NativeBoard')) {
    result = focusNativeBoard(next);
  } else result = { model: next };
  next = result.model;
  const redirection = redirect(next);

  const resultCommands3 = result.commands ?? [];

  const redirectionCommands = redirection.commands ?? [];

  return publish({ model: redirection.model, commands: [
    ...(leaving?.commands ?? []).map(command => Command.mapMessage(command, message => Message.Session({ message }))),
    ...resultCommands3, ...redirectionCommands,
  ] });
};

const sessionResult = (model: Model, message: SessionMessage): Result => {
  const result = updateSession(model.auth, message);

  if (result.model === model.auth && !result.commands?.length) return { model };
  let next: Model = { ...model, auth: result.model, revision: model.revision + 1 };
  next = { ...next, session: sessionProjection(next) };
  const previous = model.session;
  const current = next.session;
  const replaced = previous?.reporter !== current?.reporter;
  let child: Result = { model: next };

  if (replaced) {
    next = { ...next, child: ChildConstructor.members[0].make({}), routeLifetime: model.routeLifetime + 1, title: model.brand,
      shell: { ...next.shell, lifetime: current && shellSpace(next.route) ? model.routeLifetime + 1 : 0,
        mobileOpen: false, searchOpen: false, header: null, headerContext: null, presence: [], presenceOpen: false,
        presenceSequence: next.shell.presenceSequence + 1,
        rename: { editing: false, draft: '', optimistic: null, sequence: next.shell.rename.sequence + 1 } } };
    child = beginChild(next);
    const childCommands = child.commands ?? [];

    child = { ...child, commands: [Retire({ lifetime: model.routeLifetime }), ...childCommands] };
  } else if (current && previous && current.isAdmin !== previous.isAdmin && Predicate.isTagged(next.route, 'Activity')) {
    child = beginChild({ ...next, routeLifetime: next.routeLifetime + 1 });
    const childCommands2 = child.commands ?? [];

    child = { ...child, commands: [Retire({ lifetime: model.routeLifetime }), ...childCommands2] };
  } else if (current && previous && current.isAdmin !== previous.isAdmin && Predicate.isTagged(next.child, 'Trash')) {
    child = trashResult(next, next.child.lifetime, updateTrash(next.child.model, TrashMessage.ChangedAdmin({ isAdmin: current.isAdmin })));
  } else if (Predicate.isTagged(next.child, 'NativeBoard')) {
    child = refreshNativeBoardPermission(next);
  }

  const redirection = redirect(child.model);

  const childCommands3 = child.commands ?? [];

  const redirectionCommands2 = redirection.commands ?? [];

  return publish({ model: redirection.model, commands: [
    ...(result.commands ?? []).map(command => Command.mapMessage(command, value => Message.Session({ message: value }))),
    ...childCommands3, ...redirectionCommands2,
  ] });
};

const handleBridge = (model: Model, event: BridgeEvent): Result => {
  return Match.value(event).pipe(
    Match.tag('Ready', (_event) => publish({ model })),
    Match.tag('NativeBoard', (event) => updateNativeBoard(model, event)),
    Match.tag('NativeBoardLink', (event) => model.session?.reporter === event.generation && Predicate.isTagged(model.child, 'NativeBoard') &&
      model.child.lifetime === event.lifetime && model.child.model.attempt === event.attempt && model.routeLifetime === event.lifetime
      ? { model, commands: [Navigate({ request: NavigationRequest.Push({ url: event.url, state: null }), id: null, lifetime: event.lifetime })] }
      : { model }),
    Match.tag('Navigation', (event) => event.lifetime === model.routeLifetime
      ? { model, commands: [Navigate({ request: event.request, id: null, lifetime: event.lifetime })] } : { model }),
    Match.tag('NativeNavigation', (event) => 'lifetime' in model.child && model.child.lifetime === event.lifetime
      ? { model, commands: [Navigate({ request: NavigationRequest.Push({ url: event.url, state: null }), id: null, lifetime: event.lifetime })] }
      : { model }),
    Match.tag('Session', (event) => sessionResult(model, event.message)),
    Match.tag('InviteAccepted', (event) => {
      if (!matchesInvite(model, event.origin)) return { model };

      return { model, commands: [NavigateInvite({ origin: event.origin, url: event.url })] };
    }),
    Match.tag('TitleChanged', (event) => event.routeLifetime === model.routeLifetime ? { model: { ...model, title: event.title } } : { model }),
    Match.tag('Shell', (event) => shellEvent(model, event, publish)),
    Match.tag('Agent', (event) => agentCall(model, event.generation, event.lifetime, event.name, event.args, appliers(publish))),
    Match.tag('AgentSecretFilled', (event) => secretFilled(model, event.generation, event.lifetime, event.name, appliers(publish))),
    Match.tag('AgentTour', (event) => ({ model: proposedTour(model, event.generation, event.lifetime, event.plan) })),
    Match.tag('AgentUndo', (event) => agentUndo(model, event.generation, event.redo, event.agent, appliers(publish))),
    Match.tag('SiteLanguageChanged', (event) => event.routeLifetime === model.routeLifetime ? { model: { ...model, siteLanguage: event.language } } : { model }),
    Match.tag('ThemeChanged', (event) => ({ model: themeChanged(model, event) })),
    Match.tag('LocaleChanged', (event) => {
      if (model.locale === event.locale && model.language === event.language) return { model };
      const next = { ...model, locale: event.locale, language: event.language, revision: model.revision + 1, title: childTitle(model.child._tag, event.locale, model.brand) ?? model.title };

      if (Predicate.isTagged(next.child, 'Trash')) return publish(trashResult(next, next.child.lifetime, updateTrash(next.child.model, TrashMessage.ChangedLocale({ locale: event.locale }))));

      if (Predicate.isTagged(next.child, 'ImportReport')) return publish({ model: { ...next, child: { ...next.child, model: { ...next.child.model, locale: event.locale } } } });

      if (Predicate.isTagged(next.child, 'Activity')) return publish({ model: { ...next, child: { ...next.child, model: { ...next.child.model, locale: event.locale } } } });

      if (Predicate.isTagged(next.child, 'SharedLinks')) return publish({ model: { ...next, child: { ...next.child, model: { ...next.child.model, locale: event.locale } } } });

      if (Predicate.isTagged(next.child, 'Folder')) return publish(folderLocale(next, publish));

      if (Predicate.isTagged(next.child, 'SpaceHome')) return publish(spaceHomeLocale(next, publish));

      if (Predicate.isTagged(next.child, 'SpaceSettings')) return publish(settingsLocale(next, publish));

      return publish({ model: next });
    }),
    Match.exhaustive,
  );
};

export const update = (model: Model, message: Message): Result => withTourAnnouncement(model, withAgentHost(model, withHeader(withSidebar(updateRoot(model, message)))));

const updateRoot = (model: Model, message: Message): Result => {
  return Match.value(message).pipe(Match.tagsExhaustive({
'Bridge': (message) => { return handleBridge(model, message.event); },
'LocationChanged': (message) => { return changedLocation(model, message.location); },
'NavigationRequested': (message) => { return { model, commands: [Navigate({ request: message.request, id: message.id, lifetime: null })] }; },
'UrlRequested': (message) => { {
      if (message.lifetime !== model.routeLifetime) return { model };

      if (message.external) return { model, commands: [LeaveDocument({ url: message.url, lifetime: message.lifetime })] };

      if (isDocumentRoute(message.url)) return { model, commands: [LeaveDocument({ url: message.url, lifetime: message.lifetime })] };

      return { model, commands: [Navigate({ request: NavigationRequest.Push({ url: message.url, state: null }), id: null, lifetime: message.lifetime })] };
    } },
'InviteNavigated': (message) => { {
      if (message.generation !== model.auth.generation) return { model };
      const located = changedLocation(model, message.location);
      const refreshed = sessionResult(located.model, SessionMessage.Refresh({ generation: message.generation }));

      const locatedCommands = located.commands ?? [];

      const refreshedCommands = refreshed.commands ?? [];

      return { ...refreshed, commands: [...locatedCommands, ...refreshedCommands] };
    } },
'Session': (message) => { return sessionResult(model, message.message); },
'Event': (message) => { {
      const event = message.message;

      if (!('generation' in event) || !model.session || event.generation !== model.session.reporter) return { model };

      return { model, commands: [Command.mapMessage(ApplyEvent({ message: event }), value => Message.Event({ message: value }))] };
    } },
'ImportReport': (message) => { return Predicate.isTagged(model.child, 'ImportReport') && model.child.lifetime === message.lifetime
      ? importResult(model, message.lifetime, updateImport(model.child.model, message.message)) : { model }; },
'Home': (message) => { return homeMessage(model, message.lifetime, message.message); },
'Activity': (message) => { return activityMessage(model, message.lifetime, message.message); },
'SharedLinks': (message) => { return sharedLinksMessage(model, message.lifetime, message.message); },
'Folder': (message) => { return folderMessage(model, message.lifetime, message.message, publish); },
'SpaceHome': (message) => { return spaceHomeMessage(model, message.lifetime, message.message, publish); },
'OAuthConsent': (message) => { return oauthMessage(model, message.lifetime, message.message); },
'Invite': (message) => { return inviteMessage(model, message.lifetime, message.message); },
'SpaceSettings': (message) => { return settingsMessage(model, message.lifetime, message.message, publish); },
'Trash': (message) => { return Predicate.isTagged(model.child, 'Trash') && model.child.lifetime === message.lifetime
      ? trashResult(model, message.lifetime, updateTrash(model.child.model, message.message)) : { model }; },
'Switcher': (message) => { return model.switcher?.lifetime === message.lifetime && model.switcher.model.subject === model.session?.subject
      ? switcherMessage(model, message.lifetime, updateSwitcher(model.switcher.model, message.message), publish) : { model }; },
'Header': (message) => { return headerMessage(model, message.generation, message.lifetime, message.message); },
'Sidebar': (message) => { return sidebarMessage(model, message.generation, message.lifetime, message.message, publish); },
'AgentPanel': (message) => { return agentPanelMessage(model, message, appliers(publish)); },
'AgentMarks': (message) => { return { model: agentMarks(model, message) }; },
'TourEnded': (message) => { return { model: model.session?.reporter === message.generation ? endedTour(model) : model }; },
'TourStarted': (message) => { return model.session?.reporter === message.generation ? startedBuiltIn(model, message.tour) : { model }; },
'WelcomeDismissed': (message) => { return model.session?.reporter === message.generation ? dismissedWelcome(model) : { model }; },
'Retired': (_message) => { return { model }; },
'EffectFinished': (_message) => { return { model }; }
}));
};
