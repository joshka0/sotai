import { requestSessionLogout, SessionLogout } from '../session/logout';
import type { PageKind } from '@shared/contracts';
import { Effect, Layer, Option } from 'effect';
import { Runtime } from 'foldkit';
import i18next from 'i18next';
import { initAnalytics } from '../../../analytics';
import { captureLanguageChoiceRevision, reconcileLanguage } from '../../../i18n';
import { initSentry, setSentryUser } from '../../../sentry';
import { clearSessionCaches } from '../../../sessionCaches';
import { CanvasAction, Message as BoardMessage } from '../../../diagrams/native/model';
import { api } from '../../api';
import { applyEvent, eventsReopened } from '../../notifications/events';
import { ImportJobs } from '../../onboarding/importReport/importJobs';
import { readHostSiteSlug } from '../../public/publicSite';
import { rememberLastSpace } from '../../lastSpace';
import { makeSignOut, SessionApi } from '../api/session';
import { TrashApi } from '../api/trash';
import { EventEffects } from '../events/command';
import { offlineResources } from '../offline/resource';
import { SessionObservers, SessionRetirement } from '../session/command';
import { Message as SessionMessage } from '../session/message';
import { observeRetirement, SessionResources } from '../session/resources';
import { WidgetReleaseFailed } from '../session/releaseError';
import { installSession, isCurrentSession, retireSession } from '../session/unauthorized';
import { shellSpace } from '../shell/route';
import { readCollapsed, readWidth, saveCollapsed, saveWidth } from '../shell/storage';
import { focusBeforeSidebarHides } from '../shell/focus';
import { TrashEffects } from '../uiEffects';
import { QueryStore } from '../../sidebar/page/store';
import { switcherLayer } from '../../switcher/page/command';
import { createPageOfflineAware } from '../../offline/createPage';
import { newPageTitleKey } from '../../sidebar/slugUtils';
import { IslandBridge, BridgeEvent } from './bridge';
import { readLocation } from './location';
import { Message } from './message';
import { Model } from './model';
import { cancelNavigation } from './navigation';
import { completedRootRelease, rootReleaseBarrier, type RootReleaseBarrier } from './releaseBarrier';
import { routeFor } from './routes';
import { RootBridge } from './services';
import { makeSubscriptions, ports } from './subscriptions';
import { init, isPrivate, update } from './update';
import { makeView } from './view';
import { agentSurfaceEnabled, installPageAgent, pageAgentOf, type TourAnswer } from '../agentSurface/pageAgent';
import { type PlanInput } from '../agentSurface/tour.pure';
import { tourAnswer, tourScreens } from './tourHost';
import { matchesShortcut } from '../agentSurface/shortcut.pure';
import { connectRelay, readDevParams } from '../agentSurface/relayClient';
import { hostReadout } from './agentHost';
import { configOf, leaseOf, SCREENS, type ScreenKey } from './agentHostState';
import { combineAgents } from '../agentSurface/screensAgent';

let previousRootRelease: RootReleaseBarrier = completedRootRelease;

export function startApplication(container: HTMLElement) {
  const bridge = new IslandBridge();
  const instance = Array.from(crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16)).join('-');
  const previous = previousRootRelease;
  let current: typeof Model.Type | null = null;
  let uninstallSession: (() => void) | null = null;
  let languageReadSequence = 0;
  let languageReadRevision = captureLanguageChoiceRevision();
  const prefetched = new Set<number>();
  const signOut = makeSignOut();

  const sessionResources = new SessionResources(generation => {
    if (current?.auth.generation === generation) document.title = current.brand;
    bridge.withdrawIdentity(generation);
    setSentryUser(null);
  }, () => previous.requestLogout());

  const releaseSession = async (generation: number): Promise<void> => {
    try { await sessionResources.release(generation); }
    catch (error) {
      if (error instanceof WidgetReleaseFailed) {
        if (sessionResources.hasLogoutRequest(generation)) {
          await observeRetirement(signOut(generation).then(() => undefined, () => undefined));
        }

        await observeRetirement(sessionResources.confirmRetention());
      }

      throw error;
    }
  };

  const resources = Layer.mergeAll(
    Layer.succeed(SessionLogout, SessionLogout.of({
      request: generation => requestSessionLogout(sessionResources, instance, generation, () => bridge.send(BridgeEvent.Session({ message: SessionMessage.Logout({ generation }) }))),
    })),
    Layer.succeed(RootBridge, bridge), ImportJobs.layer, TrashApi.layer, SessionApi.make(() => previous.wait(), signOut),
    Layer.succeed(SessionRetirement, SessionRetirement.of({
      release: generation => Effect.tryPromise({ try: () => releaseSession(generation), catch: cause => cause }),
      retryPrevious: () => Effect.tryPromise({ try: () => previous.retry(), catch: cause => cause }),
    })),
    Layer.succeed(SessionObservers, SessionObservers.of({
      observe: (generation, sequence) => {
        const model = current;

        if (!model || model.auth.generation !== generation || model.auth.sequence !== sequence) return;
        const phase = model.auth.phase;

        if (phase._tag !== 'Authenticated' && phase._tag !== 'Guest') return;

        if (phase._tag === 'Authenticated' && !isCurrentSession({ instance, generation })) return;
        initSentry(phase.state.sentry);
        setSentryUser(phase.state.user?.id ?? null);

        if (!isPrivate(model.route)) return;
        initAnalytics(phase.state.analytics);

        if (!model.auth.pending && model.auth.sequence === languageReadSequence) {
          reconcileLanguage({ profile: phase.state.user?.lang, instanceDefault: phase.state.instanceLanguage }, languageReadRevision).catch((error: unknown) => {
            console.error('The interface language did not load; the app stays in the language it has.', error);
          });
        }

        if (phase._tag === 'Authenticated' && !prefetched.has(generation)) {
          prefetched.add(generation);
          void sessionResources.client(generation).prefetchQuery({ queryKey: ['stars'], queryFn: api.getStars });
        }
      },
    })),
    Layer.succeed(EventEffects, EventEffects.of({
      apply: message => {
        if (message._tag === 'Applied') return;

        if (current?.session?.reporter !== message.generation || !isCurrentSession({ instance, generation: message.generation })) return;
        const client = sessionResources.client(message.generation);

        if (message._tag === 'Reopened') eventsReopened(client);
        else if (message.frame.type !== 'ping') applyEvent(client, message.frame);
      },
    })),
    switcherLayer({
      createPage: ({ space, kind, locale }) => Effect.suspend(() => {
        const generation = current?.session?.reporter;

        if (generation === undefined) return Effect.fail(new Error('no session'));
        const client = sessionResources.client(generation);

        return Effect.tryPromise({
          try: () => createPageOfflineAware(client, { space, parentPath: '', title: i18next.getFixedT(locale, 'app')(newPageTitleKey(kind as PageKind)), kind: kind as PageKind }),
          catch: cause => cause,
        }).pipe(Effect.map(({ page, local }) => {
          if (!local) void client.invalidateQueries({ queryKey: ['tree', space] });

          return { url: `/s/${space}/p/${page.id}`, local };
        }));
      }),
    }),
    Layer.succeed(QueryStore, QueryStore.of({
      client: () => {
        const generation = current?.session?.reporter;

        if (generation === undefined) throw new Error('The sidebar has no session to read through');

        return sessionResources.client(generation);
      },
    })),
    Layer.succeed(TrashEffects, TrashEffects.of({
      toast: notice => Effect.sync(() => bridge.toast(notice)),
      invalidate: value => Effect.sync(() => bridge.invalidate(value)),
    })),
  );

  const record = (next: typeof Model.Type, before: typeof Model.Type | null): void => {
    const old = before?.auth;
    focusBeforeSidebarHides(before, next);

    if (before && (before.location.pathname !== next.location.pathname || before.session?.reporter !== next.session?.reporter ||
        (!before.shell.collapsed && next.shell.collapsed))) bridge.cancelResize();

    if (next.auth.pending && next.auth.sequence !== old?.sequence) {
      languageReadSequence = next.auth.sequence;
      languageReadRevision = captureLanguageChoiceRevision();
    }

    if (old?.phase._tag === 'Authenticated' &&
        (next.auth.phase._tag !== 'Authenticated' || next.auth.generation !== old.generation)) {
      if (!retireSession({ instance, generation: old.generation })) sessionResources.retireNow(old.generation);
    }

    if (next.auth.phase._tag === 'Authenticated' &&
        (old?.phase._tag !== 'Authenticated' || old.generation !== next.auth.generation)) {
      const generation = next.auth.generation;
      void sessionResources.clearPublicClient();
      clearSessionCaches();
      sessionResources.client(generation);
      sessionResources.bindPrincipal(generation, next.auth.phase.state.user.id);
      sessionResources.reserveIsland(generation);
      uninstallSession?.();
      uninstallSession = installSession({ instance, generation }, () => sessionResources.retireNow(generation), next.auth.phase.state.user.id);
    }

    const space = next.session && shellSpace(next.route);

    if (space && next.session && isCurrentSession({ instance, generation: next.session.reporter }) &&
        (!before || before.session?.reporter !== next.session.reporter || shellSpace(before.route) !== space)) {
      rememberLastSpace(space);
    }

    if (before && before.shell.collapsed !== next.shell.collapsed) saveCollapsed(next.shell.collapsed);

    if (before && before.shell.width !== next.shell.width) saveWidth(next.shell.width);
    current = next;
    bridge.observe(next);

    if (next.session && next.child._tag === 'NativeBoard') {
      const child = next.child;
      const request = child.model.modeRequest;
      const previous = before?.child._tag === 'NativeBoard' && before.child.lifetime === child.lifetime ? before.child.model : null;
      const lease = { generation: next.session.reporter, lifetime: child.lifetime, attempt: child.model.attempt };

      if (previous && (previous.tool !== child.model.tool || previous.page?.permission !== child.model.page?.permission)) {
        bridge.board.perform(lease, CanvasAction.Project());
      }

      if (request && request.sequence !== previous?.modeRequest?.sequence) {
        bridge.board.perform(lease, CanvasAction.PrepareMode());
        bridge.send(BridgeEvent.NativeBoard({ ...lease, message: BoardMessage.ModePrepared({ sequence: request.sequence }) }));
      }
    }
  };

  bridge.onBeforeNavigation(pathname => {
    const model = current;

    if (!model || !isPrivate(model.route) || model.auth.phase._tag !== 'Authenticated') return;

    if (isPrivate(routeFor(pathname, '', '', model.hostSite))) return;
    const generation = model.auth.generation;

    if (retireSession({ instance, generation })) bridge.send(BridgeEvent.Session({ message: SessionMessage.LeavePrivate({ generation }) }));
  });

  // Spike (malleable UI), dev builds only: `?agent-surface=1&agent-relay=…` turns the surface on for a driver that only opens URLs.
  if (import.meta.env.DEV) readDevParams(location, localStorage);
  const agentOn = agentSurfaceEnabled();
  // Set once the dev relay connects below; each model change may change the page's tools (J3a).
  let relayToolsMayHaveChanged = (): void => undefined;

  const program = Runtime.makeApplication({
    Model,
    init: () => {
      const result = init(readLocation(), readHostSiteSlug(), i18next.resolvedLanguage ?? i18next.language, i18next.language, instance, previous.incomplete(), readCollapsed(), readWidth(), agentOn);
      record(result.model, null);

      return result;
    },
    update: (model, message) => {
      const result = update(model, message);
      record(result.model, model);
      relayToolsMayHaveChanged();

      return result;
    },
    view: makeView(bridge, sessionResources, instance),
    subscriptions: makeSubscriptions(sessionResources, instance),
    managedResources: offlineResources(sessionResources, bridge),
    ports, resources, container,
    routing: {
      onUrlChange: () => {
        const location = readLocation();
        bridge.prepareNavigation(location.pathname);

        return Message.LocationChanged({ location });
      },
      onUrlRequest: request => request._tag === 'External'
        ? Message.UrlRequested({ external: true, url: request.href, lifetime: current?.routeLifetime ?? 0 })
        : Message.UrlRequested({ external: false, url: `${request.url.pathname}${Option.getOrElse(request.url.search, () => '') ? `?${Option.getOrElse(request.url.search, () => '')}` : ''}${Option.getOrElse(request.url.hash, () => '') ? `#${Option.getOrElse(request.url.hash, () => '')}` : ''}`, lifetime: current?.routeLifetime ?? 0 }),
    },
  });

  const handle = Runtime.embed(program);
  bridge.bind(event => { handle.ports.event.send(event); });

  // Spike (malleable UI): the agent surface of the screens shown (sidebar, header, settings page) and their hosts
  // (log, tour, Cmd-Z, staged form fill), for a browser that opted in. Each call is admitted again by the root.
  const screenAgent = (key: ScreenKey) => {
    const lease = current ? leaseOf(current, key) : null;

    if (!lease) return null;

    return pageAgentOf(configOf(key, lease.tab).surface, () => {
      const now = current ? leaseOf(current, key) : null;

      return now ? { model: now.model, generation: now.generation, lifetime: now.lifetime } : null;
    }, call => bridge.send(BridgeEvent.Agent(call)), {
      read: () => hostReadout(current),
      secretFilled: (at, name) => bridge.send(BridgeEvent.AgentSecretFilled({ generation: at.generation, lifetime: at.lifetime, name })),
    });
  };

  // The guided tour over all screens (ADR 0050). A plan to show carries the lease of its first step's screen, so the
  // root shows it only while that screen is still the one the agent saw.
  const agentTour = (plan: PlanInput, show: boolean): TourAnswer => {
    const answer = tourAnswer(current, plan);
    const first = answer.ok && current ? tourScreens(current).screenOf(plan.steps[0]!.tool) : null;
    const lease = first && current ? leaseOf(current, first) : null;

    if (show && lease) bridge.send(BridgeEvent.AgentTour({ generation: lease.generation, lifetime: lease.lifetime, plan }));

    return answer;
  };

  const pageAgent = agentOn
    ? combineAgents('sidebar', () => Object.fromEntries(SCREENS.map(key => [key, screenAgent(key)])), () => hostReadout(current), agentTour) : null;

  const uninstallPageAgent = pageAgent ? installPageAgent(pageAgent) : () => undefined;
  // Dev builds only: the local relay that serves these tools to an agent outside the page (STATUS.md P1).
  const relay = pageAgent && import.meta.env.DEV ? connectRelay(pageAgent, (() => { try { return localStorage.getItem('sotai:agent-relay'); } catch { return null; } })()) : null;
  relayToolsMayHaveChanged = relay?.toolsMayHaveChanged ?? (() => undefined);
  const uninstallAgent = (): void => { relayToolsMayHaveChanged = () => undefined; relay?.disconnect(); uninstallPageAgent(); };

  // Cmd-Z, Cmd-Shift-Z and Cmd-Alt-Z go to the host, except in a text field, which keeps its own undo.
  const platform = /Mac|iPhone|iPad/.test(navigator.platform) ? 'mac' : 'other';

  const onUndoKey = (event: KeyboardEvent): void => {
    const redo = matchesShortcut(event, 'mod+shift+z', platform);
    const agent = matchesShortcut(event, 'mod+alt+z', platform);

    if (!redo && !agent && !matchesShortcut(event, 'mod+z', platform)) return;
    // SAFETY: a keydown on the document targets an element or nothing; it is only read for its tag and editability.
    const target = event.target as HTMLElement | null;

    if (target?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return;
    const generation = current?.session?.reporter;

    if (generation === undefined) return;
    event.preventDefault();
    bridge.send(BridgeEvent.AgentUndo({ generation, redo, agent }));
  };

  if (agentOn) document.addEventListener('keydown', onUndoKey);
  let disposed: Promise<void> | null = null;

  return { dispose: () => {
    if (disposed) return disposed;
    let generation: number | null = null;
    let logout = false;
    let initializationFailed = false;
    let initializationError: unknown;

    const barrier = rootReleaseBarrier(async retry => {
      if (initializationFailed) throw initializationError;

      const results = await Promise.allSettled([
        retry ? previous.retry() : previous.wait(),
        generation === null ? Promise.resolve() : releaseSession(generation),
      ]);

      const failed = results.find(result => result.status === 'rejected' && !(result.reason instanceof WidgetReleaseFailed))
        ?? results.find(result => result.status === 'rejected');

      if (failed?.status === 'rejected') throw failed.reason;

      if (logout && generation !== null) await signOut(generation).catch(() => undefined);
    }, () => {
      previous.requestLogout();

      if (generation !== null) {
        logout = true;
        sessionResources.requestLogout(generation);
      }
    });

    disposed = barrier.wait();
    previousRootRelease = barrier;
    void disposed.catch(() => undefined);

    try {
      const auth = current?.auth;
      generation = auth?.phase._tag === 'Authenticated' || auth?.phase._tag === 'Retiring' ? auth.generation : null;

      if (generation !== null && !retireSession({ instance, generation })) sessionResources.retireNow(generation);
      logout = generation !== null && (sessionResources.hasLogoutRequest(generation) ||
        (auth?.phase._tag === 'Retiring' && auth.phase.reason === 'Logout'));
      uninstallSession?.();
      uninstallAgent();
      document.removeEventListener('keydown', onUndoKey);
      cancelNavigation();
      handle.dispose();
      bridge.dispose();

      return disposed;
    } catch (error) {
      initializationFailed = true;
      initializationError = error;
      throw error;
    }
  } };
}
