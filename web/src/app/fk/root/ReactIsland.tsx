import { QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Option, Schema } from 'effect';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { createPath, Router, type Navigator, type To } from 'react-router';
import { useInstanceTheme } from '../../../theme';
import { ReportProblemHost } from '../../feedback/reportProblem';
import { BoardRetirementNotice } from './BoardRetirementNotice';
import { PageCrashed } from '../../routes/PageCrashed';
import { SettingsProvider } from '../../settings';
import { ErrorBoundary } from '../../ui/ErrorBoundary';
import { NewVersionNotice } from '../../ui/NewVersionNotice';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { ToastProvider, useToast } from '../../ui/Toast';
import { discardVolatilePages, discardVolatileRetiringWork, volatilePageIds } from '../../offline/retirementRecovery';
import { Message as SessionMessage } from '../session/message';
import { SessionProjectionProvider, type SessionProjection } from '../session/projection';
import { observeRetirement, type SessionResources } from '../session/resources';
import { requestSessionLogout } from '../session/logout';
import type { Message as ShellMessage } from '../shell/model';
import { BridgeEvent, type IslandBridge, type IslandInputs, type ShellTargets } from './bridge';
import { IslandRoute } from './islandRoute';
import { HistoryState, NavigationRequest } from './location';
import { RouteContext } from './RouteContext';
import { isPrivate } from './update';
import { MetadataContext } from './metadata';

const AuthProvider = lazy(() => import('../../auth/AuthProvider').then(m => ({ default: m.AuthProvider })));
const AssistantHost = lazy(() => import('../../assistant/AssistantHost').then(m => ({ default: m.AssistantHost })));

const href = (to: To): string => typeof to === 'string' ? to : createPath(to);
const historyState = (state: unknown) => Option.getOrNull(Schema.decodeUnknownOption(HistoryState)(state));

const navigatorFor = (bridge: IslandBridge, generation: number, phase: string, lifetime: number): Navigator => {
  const send = (request: NavigationRequest) => {
    if (bridge.isRouteCurrent(generation, phase, lifetime)) bridge.send(BridgeEvent.Navigation({ request, lifetime }));
  };
  return {
    createHref: href,
    go: delta => send(NavigationRequest.Go({ delta })),
    push: (to, state) => send(NavigationRequest.Push({ url: href(to), state: historyState(state) })),
    replace: (to, state) => send(NavigationRequest.Replace({ url: href(to), state: historyState(state), preserveState: false })),
  };
};

function Effects({ bridge }: { bridge: IslandBridge }) {
  const toast = useToast();
  const client = useQueryClient();
  useLayoutEffect(() => bridge.registerEffects({
    toast: notice => toast(notice.text, notice.tone, notice.href && notice.label ? { href: notice.href, label: notice.label }
      : notice.onAction && notice.label ? { label: notice.label, onClick: notice.onAction } : undefined),
    invalidate: ({ space, spaces }) => {
      void client.invalidateQueries({ queryKey: ['trash'] });
      if (space) void client.invalidateQueries({ queryKey: ['tree', space] });
      if (spaces) void client.invalidateQueries({ queryKey: ['spaces'] });
    },
    invalidatePage: (pageId, space) => {
      void client.invalidateQueries({ queryKey: ['page', pageId] });
      void client.invalidateQueries({ queryKey: ['tree', space] });
    },
  }), [bridge, client, toast]);
  return null;
}

function LocaleReporter({ bridge }: { bridge: IslandBridge }) {
  const { i18n } = useTranslation('app');
  const locale = i18n.resolvedLanguage ?? i18n.language;
  useLayoutEffect(() => { bridge.send(BridgeEvent.LocaleChanged({ locale, language: i18n.language })); }, [bridge, i18n.language, locale]);
  return null;
}

function ThemeReporter({ bridge }: { bridge: IslandBridge }) {
  const { name, logo, darkLogo } = useInstanceTheme();
  useLayoutEffect(() => { bridge.send(BridgeEvent.ThemeChanged({ name, logo, darkLogo: darkLogo ?? null })); }, [bridge, name, logo, darkLogo]);
  return null;
}

function Portal({ bridge, inputs, target, shellTargets }: { bridge: IslandBridge; inputs: IslandInputs; target: HTMLElement; shellTargets: ShellTargets }) {
  const { t } = useTranslation('app');
  const generation = inputs.auth.generation;
  const lifetime = inputs.routeLifetime;
  const onShellMessage = useCallback((message: ShellMessage) => {
    if (bridge.isRouteCurrent(generation, 'Authenticated', lifetime)) {
      bridge.send(BridgeEvent.Shell({ generation, routeLifetime: lifetime, message }));
    }
  }, [bridge, generation, lifetime]);
  const route = <IslandRoute route={inputs.route} home={inputs.home} shell={inputs.shell} shellTargets={shellTargets}
    routeCurrent={bridge.isRouteCurrent(generation, 'Authenticated', lifetime)} onShellMessage={onShellMessage} />;
  const page = isPrivate(inputs.route)
    ? <Suspense fallback={<div className="p-8 text-sm text-muted">{t('ui.loading')}</div>}><AuthProvider><AssistantHost>{route}</AssistantHost></AuthProvider></Suspense>
    : route;
  return createPortal(<MetadataContext.Provider value={{ bridge, lifetime: inputs.routeLifetime }}><RouteContext.Provider value={inputs.route}>{page}</RouteContext.Provider></MetadataContext.Provider>, target);
}

function RetirementFailed({ recovery, recover, discard }: {
  recovery: 'retry' | 'volatile' | 'uncertain' | 'reload'; recover: () => Promise<void>; discard: (keys: ReadonlySet<string>) => Promise<void> | void;
}) {
  const { t } = useTranslation('app');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<Set<string> | null>(null);
  const message = recovery === 'reload' ? 'auth.retirementReload' : recovery === 'volatile' ? 'auth.retirementVolatile'
    : recovery === 'uncertain' ? 'auth.retirementUncertain' : 'auth.retirementFailed';
  return <>
    <div className="flex h-full items-center justify-center bg-surface p-4 text-center text-sm text-muted dark:bg-background dark:text-muted" role="alert">
      <span>{t(message)}{' '}<button type="button" disabled={busy} onClick={() => {
        setBusy(true);
        void recover().then(() => setBusy(false), () => setBusy(false));
      }} className="underline underline-offset-2">{t(recovery === 'reload' ? 'newVersion.reload' : 'auth.retry')}</button>
      {recovery === 'volatile' && volatilePageIds().size > 0 && <>{' '}<button type="button" disabled={busy} onClick={() => setConfirming(volatilePageIds())} className="underline underline-offset-2">{t('auth.retirementDiscard')}</button></>}</span>
    </div>
    {confirming && <ConfirmDialog title={t('auth.retirementDiscard')} destructive confirmLabel={t('auth.retirementDiscard')}
      onCancel={() => setConfirming(null)} onConfirm={() => {
        const current = volatilePageIds();
        if (current.size !== confirming.size || [...current].some(id => !confirming.has(id))) { setConfirming(current); return; }
        setConfirming(null);
        const closing = discard(current);
        if (closing) {
          setBusy(true);
          void closing.then(() => setBusy(false), () => setBusy(false));
        }
      }}>{t('auth.retirementDiscardConfirm', { count: confirming.size })}</ConfirmDialog>}
  </>;
}

function RetirementWaiting() {
  const { t } = useTranslation('app');
  return <div className="flex h-full items-center justify-center bg-surface p-4 text-center text-sm text-muted dark:bg-background dark:text-muted">{t('auth.loading')}</div>;
}

function SessionLease({ resources, generation, children }: { resources: SessionResources; generation: number; children: ReactNode }) {
  useEffect(() => resources.attachIsland(generation), [resources, generation]);
  return children;
}

function ActiveIsland({ bridge, resources, instance, inputs, target, shellTargets, retiredGeneration }: {
  bridge: IslandBridge; resources: SessionResources; instance: string; inputs: IslandInputs;
  target: HTMLElement | null; shellTargets: ShellTargets; retiredGeneration: number | null;
}) {
  const auth = inputs.auth;
  const retired = auth.phase._tag === 'Authenticated' && retiredGeneration === auth.generation;
  const model = retired ? { ...auth, phase: { _tag: 'Retiring' as const, generation: auth.generation,
    reason: 'Unauthorized' as const, released: false, failed: false, recovery: 'retry' as const } } : auth;
  const generation = model.generation;
  const phase = model.phase._tag;
  const recovery = model.phase._tag === 'Retiring' || model.phase._tag === 'PreviousReleaseFailed' ? model.phase.recovery : 'retry';
  const navigator = useMemo(() => navigatorFor(bridge, generation, phase, inputs.routeLifetime),
    [bridge, generation, phase, inputs.routeLifetime]);
  const projection: SessionProjection = {
    model,
    isCurrent: () => bridge.isSessionCurrent(generation, phase),
    refresh: () => {
      if (bridge.isSessionCurrent(generation, phase)) bridge.send(BridgeEvent.Session({ message: SessionMessage.Refresh({ generation }) }));
    },
    logout: () => {
      if (phase !== 'Authenticated' || !bridge.isSessionCurrent(generation, phase)) return;
      requestSessionLogout(resources, instance, generation, () => bridge.send(BridgeEvent.Session({ message: SessionMessage.Logout({ generation }) })));
    },
    acceptInvite: (url, userId) => {
      const origin = { generation, phase, lifetime: inputs.routeLifetime, userId };
      if (bridge.inviteGeneration(origin) === null) return false;
      bridge.send(BridgeEvent.InviteAccepted({ origin, url }));
      return true;
    },
    confirmUser: user => {
      if (bridge.isSessionCurrent(generation, phase)) bridge.send(BridgeEvent.Session({ message: SessionMessage.UserConfirmed({ generation, user }) }));
    },
  };
  const client = phase === 'Authenticated' ? resources.client(generation) : resources.publicClient;
  const content = <SessionProjectionProvider value={projection}>
    <SettingsProvider>
      <ToastProvider>
        <Router location={inputs.location} navigator={navigator}>
          <ReportProblemHost />
          <BoardRetirementNotice bridge={bridge} generation={generation} phase={phase} />
          <NewVersionNotice />
          <Effects bridge={bridge} />
          <LocaleReporter bridge={bridge} />
          <ThemeReporter bridge={bridge} />
          <ErrorBoundary fallback={(error, reset, eventId) => <PageCrashed onRetry={reset} eventId={eventId} error={error} />}>
            {target && ((model.phase._tag === 'Retiring' && model.phase.failed) || model.phase._tag === 'PreviousReleaseFailed'
              ? createPortal(<RetirementFailed recovery={recovery} discard={keys => {
                if (!bridge.isRecoveryCurrent(generation, phase, 'volatile') || !keys.size) return;
                const finish = () => {
                  if (!bridge.isRecoveryCurrent(generation, phase, 'volatile')) return;
                  discardVolatilePages(keys);
                  if (phase === 'PreviousReleaseFailed') {
                    resources.requestPreviousLogout();
                    bridge.send(BridgeEvent.Session({ message: SessionMessage.RetryPreviousRelease() }));
                  } else {
                    resources.requestLogout(generation);
                    bridge.send(BridgeEvent.Session({ message: SessionMessage.DiscardRelease({ generation }) }));
                  }
                };
                const closing = discardVolatileRetiringWork(keys);
                if (closing) return closing.then(finish);
                finish();
              }} recover={async () => {
                if (!bridge.isRecoveryCurrent(generation, phase, recovery)) return;
                if (recovery === 'reload') {
                  try {
                    await observeRetirement(resources.confirmRetention());
                    if (bridge.isRecoveryCurrent(generation, phase, 'reload')) window.location.reload();
                  } catch {
                    if (bridge.isRecoveryCurrent(generation, phase, 'reload')) bridge.send(BridgeEvent.Session({ message: SessionMessage.ReloadBlocked({
                      generation, recovery: 'retry',
                    }) }));
                  }
                  return;
                }
                const message = phase === 'PreviousReleaseFailed' ? SessionMessage.RetryPreviousRelease() : SessionMessage.RetryRelease({ generation });
                bridge.send(BridgeEvent.Session({ message }));
              }} />, target)
              : model.phase._tag === 'AwaitingPrevious' || model.phase._tag === 'RetryingPrevious'
                ? createPortal(<RetirementWaiting />, target)
                : <Portal bridge={bridge} inputs={inputs} target={target} shellTargets={shellTargets} />)}
          </ErrorBoundary>
        </Router>
      </ToastProvider>
    </SettingsProvider>
  </SessionProjectionProvider>;
  return <QueryClientProvider key={phase === 'Authenticated' ? `session-${generation}` : 'public'} client={client}>
    {phase === 'Authenticated' ? <SessionLease resources={resources} generation={generation}>{content}</SessionLease> : content}
  </QueryClientProvider>;
}

// STOPGAP: removed at Foldkit shell takeover (ADR 0018 stage 3)
export function ReactIsland({ bridge, resources, instance }: { bridge: IslandBridge; resources: SessionResources; instance: string }) {
  const { inputs, target, shellTargets, retiredGeneration } = useSyncExternalStore(bridge.subscribe, bridge.getSnapshot);
  return inputs ? <ActiveIsland bridge={bridge} resources={resources} instance={instance} inputs={inputs}
    target={target} shellTargets={shellTargets} retiredGeneration={retiredGeneration} /> : null;
}
