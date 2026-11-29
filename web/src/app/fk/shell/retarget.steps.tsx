import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Effect, Layer, Schema } from 'effect';
import { Mount, Port, Runtime, Subscription } from 'foldkit';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ImportJobs } from '../../onboarding/importReport/importJobs';
import { useToast } from '../../ui/Toast';
import { AuthProvider } from '../../auth/AuthProvider';
import { SessionProjectionProvider } from '../session/projection';
import { SessionApi } from '../api/session';
import { TrashApi } from '../api/trash';
import { EventEffects } from '../events/command';
import { SessionObservers, SessionRetirement } from '../session/command';
import { TrashEffects } from '../uiEffects';
import { IslandBridge, BridgeEvent, type ShellSlot } from '../root/bridge';
import { headerSubmodels } from '../root/headerSubmodels';
import type { HtmlBuilder } from 'foldkit/html';
import { authenticatedAuth, islandInputs, rootAt, signedInFixture } from '../root/acceptance.steps';
import { Message } from '../root/message';
import { Model, type Model as RootModel } from '../root/model';
import { RootBridge } from '../root/services';
import { update } from '../root/update';
import { HeaderProjection } from './HeaderProjection';
import { ReactIslands } from './ReactIslands';
import { headerView } from './headerView';
import { mountPresence } from './presenceMount';
import { presencePanel, presenceTrigger } from './presenceView';
import { Message as ShellMessage, type HeaderInfo, type Model as ShellModel } from './model';

export function headerModel(space = 'demo', header: HeaderInfo | null = null): RootModel {
  const model = rootAt(`/s/${space}/p/${header?.pageId ?? 'page-1'}`);
  return { ...model, routeLifetime: 2, auth: authenticatedAuth(),
    session: { branch: 1, reporter: 1, subject: 'owner', isAdmin: false },
    shell: { ...model.shell, lifetime: 2, header } };
}

let runtimeId = 0;
// Executes the shipped root update, commands, header views and bridge. Only
// session observation and unrelated feature transports are outside this fixture.
export function mountHeaderSurface(container: HTMLElement, initial: RootModel, options: {
  presenceOnly?: boolean; location?: (url: string) => void; toast?: (text: string) => void;
} = {}) {
  const bridge = new IslandBridge(); const previousUrl = window.location.href;
  window.history.replaceState(null, '', initial.location.pathname);
  if (!container.id) container.id = `native-header-retarget-${++runtimeId}`;
  const inbound = Port.inbound(Message); const ports = { inbound: { message: inbound } };
  const resources = Layer.mergeAll(Layer.succeed(RootBridge, bridge), ImportJobs.layer, TrashApi.layer, SessionApi.layer,
    Layer.succeed(SessionObservers, { observe: () => {} }),
    Layer.succeed(SessionRetirement, { release: () => Effect.void, retryPrevious: () => Effect.void }),
    Layer.succeed(EventEffects, { apply: () => {} }),
    Layer.succeed(TrashEffects, { toast: () => Effect.void, invalidate: () => Effect.void }));
  bridge.registerEffects({ toast: notice => options.toast?.(notice.text), invalidate: () => {}, invalidatePage: () => {} });
  const Slot = Mount.define('RetargetHeaderFeatureSlot', {
    args: { slot: Schema.Literals(['assistant', 'properties', 'content', 'history']) },
    messages: [Message.EffectFinished],
    execute: ({ element, slot }) => Effect.gen(function* () {
      if (element instanceof HTMLElement) yield* Effect.acquireRelease(
        Effect.sync(() => bridge.attachShellSlot(slot, element, 1, 2, null)), release => Effect.sync(release));
      return Message.EffectFinished();
    }),
  });
  const Presence = Mount.define('RetargetPresenceSurface', { messages: [Message.EffectFinished], execute: ({ element }) => Effect.gen(function* () {
    if (element instanceof HTMLElement) yield* Effect.acquireRelease(
      Effect.sync(() => mountPresence(element, bridge, 1, 2)), release => Effect.sync(release));
    return Message.EffectFinished();
  }) });
  const slotView = (h: HtmlBuilder<Message>) => (slot: ShellSlot, className?: string) => h.div([h.Key(slot), h.Class(className ?? ''), h.OnMount(Slot({ slot }))], []);
  bridge.observe(initial); bridge.publish(islandInputs(initial));
  const handle = Runtime.embed(Runtime.makeElement({
    Model, init: () => ({ model: initial }),
    update: (model, message) => {
      const result = update(model, message); bridge.observe(result.model);
      if (result.model.location.pathname !== model.location.pathname) options.location?.(result.model.location.pathname);
      return result;
    },
    view: (model, h) => options.presenceOnly ? h.div([], [presenceTrigger(model, 1, h), presencePanel(model, 1, h, h.OnMount(Presence()))])
      : h.div([], [headerView(model, initial.route._tag === 'Page' ? initial.route.space : 'demo', 1, h, slotView(h), h.Class(''), headerSubmodels(model, h, 1, model.shell.lifetime, slotView(h))),
        h.div([h.OnMount(Slot({ slot: 'content' }))], [])]),
    subscriptions: Subscription.make<RootModel, Message>()(() => ({ input: Port.subscriptionEntry(inbound, message => message) })),
    resources, ports, container,
  }));
  bridge.bind(event => handle.ports.message.send(Message.Bridge({ event })));
  return { bridge, send: (message: ShellMessage) => bridge.send(BridgeEvent.Shell({ generation: 1, routeLifetime: 2, message })),
    dispose: () => { handle.dispose(); bridge.dispose(); window.history.replaceState(null, '', previousUrl); } };
}

export function HeaderIslandsRetarget({ children, space }: { children: ReactNode; space: string }) {
  const target = useRef<HTMLDivElement>(null);
  const surface = useRef<ReturnType<typeof mountHeaderSurface> | null>(null);
  const initial = useRef(headerModel(space));
  const bridge = useRef(new IslandBridge());
  const client = useQueryClient(); const navigate = useNavigate(); const toast = useToast();
  useLayoutEffect(() => {
    if (!target.current) return;
    const mounted = mountHeaderSurface(target.current, initial.current, { location: url => navigate(url), toast });
    surface.current = mounted; bridge.current = mounted.bridge;
    // The subscription below must see the bridge replacement.
    setBridge(mounted.bridge);
    return () => { surface.current = null; mounted.dispose(); };
  }, []);
  const [activeBridge, setBridge] = useState(bridge.current);
  const snapshot = useSyncExternalStore(activeBridge.subscribe, activeBridge.getSnapshot);
  const send = useCallback((message: ShellMessage) => surface.current?.send(message), []);
  useEffect(() => () => { void client.cancelQueries(); }, [client]);
  return <><div ref={target} />{snapshot.inputs && <ReactIslands space={space} shell={snapshot.inputs.shell}
    targets={snapshot.shellTargets} routeCurrent={true} onShellMessage={send}>{children}</ReactIslands>}</>;
}

export function BreadcrumbsRetarget({ space, header, canRename = true }: { space: string; header: HeaderInfo; canRename?: boolean }) {
  const target = useRef<HTMLDivElement>(null); const navigate = useNavigate(); const toast = useToast();
  const surface = useRef<ReturnType<typeof mountHeaderSurface> | null>(null);
  const [shell, setShell] = useState<ShellModel>(() => ({ ...headerModel(space, header).shell }));
  const send = useCallback((message: ShellMessage) => surface.current?.send(message), []);
  useLayoutEffect(() => {
    if (!target.current) return;
    const mounted = mountHeaderSurface(target.current, headerModel(space, header), { location: url => navigate(url), toast }); surface.current = mounted;
    const unsubscribe = mounted.bridge.subscribe(() => { const value = mounted.bridge.getSnapshot().inputs; if (value) setShell(value.shell); });
    return () => { unsubscribe(); surface.current = null; mounted.dispose(); };
  }, []);
  return <><div ref={target} /><SessionProjectionProvider value={{
    model: { generation: 1, sequence: 1, pending: false, phase: { _tag: 'Authenticated', state: {
      ...signedInFixture, memberships: { [space]: canRename ? 'editor' : 'viewer' },
    } } }, refresh: () => {}, logout: () => {}, acceptInvite: () => false, confirmUser: () => {}, isCurrent: () => true,
  }}><AuthProvider><HeaderProjection space={space} header={shell.header} onMessage={send} /></AuthProvider></SessionProjectionProvider></>;
}

export function PresenceRetarget({ people }: { people: ShellModel['presence'] }) {
  const target = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!target.current) return;
    const initial = headerModel();
    const surface = mountHeaderSurface(target.current, { ...initial, shell: { ...initial.shell, presence: people } }, { presenceOnly: true });
    return () => surface.dispose();
  }, [people]);
  return <div ref={target} />;
}
