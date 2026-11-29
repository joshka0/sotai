// Browser-only independent acceptance driver. No application entrypoint imports this file.
import * as Y from 'yjs';
import { QueryClient } from '@tanstack/react-query';
import {
  captureSession,
  currentSessionPrincipal,
  isCurrentSession,
  retireSession,
  sessionSignal,
  subscribeSession,
  type SessionStamp,
} from './session/unauthorized';
import { captureUserId, principalForWrite } from '../expectedPrincipal';
import { principalFetch } from '../principalFetch';
import { PrincipalWebsocketProvider } from '../PrincipalWebsocketProvider';
import { subscribeNotifications } from '../notifications/socket';
import { makeSignOut } from './api/session';
import * as pages from '../offline/localPages';
import { retainedOfflineWork } from '../offline/retainedWork';
import { retainOfflineSessionWork } from '../collabOffline';
import { retryLocalPage } from '../offline/syncEngine';

export type { Input } from './expectedPrincipal.browser.support';

import { check, equal, latch, until, stamp, install, errorOf, type Input } from './expectedPrincipal.browser.support';

export * from './expectedPrincipal.browser.offline.fixture';

export function installOwner(input: Input): void {
  install(input.a);
}

export function identity(): { id: string | undefined; stamp: SessionStamp | null } {
  return { id: currentSessionPrincipal(), stamp: captureSession() };
}

export function retainedCounts() {
  return retainedOfflineWork();
}

export async function boot(input: Input): Promise<void> {
  if (location.pathname === '/test-shell') history.replaceState(null, '', `/s/${input.space}`);
  await import('../../styles.css');
  const { initI18n } = await import('../../i18n');
  await initI18n();
  const { startApplication } = await import('./root/program');
  const host = document.createElement('div');
  host.id = 'acceptance-root';
  document.body.append(host);
  startApplication(host);
  await until(() => captureSession() !== null, 'Foldkit root did not install an authenticated generation');
}

export async function F01(input: Input): Promise<void> {
  await boot(input);
  equal(currentSessionPrincipal(), input.a, 'Root identity');
  equal(captureUserId(), input.a, 'Principal helper must read the installed root');
  const old = captureSession();
  check(old, 'Missing root generation');

  if (!old) return;
  retireSession(old);
  equal(await errorOf(principalFetch('/api/spaces', { method: 'POST', body: '{}' })), 'ExpectedPrincipalError', 'Retired root cannot send');
  check(!captureSession(), 'Principal helper reopened a retired root');
}

export async function F02(input: Input): Promise<void> {
  install(input.a);
  equal(
    await errorOf(
      principalFetch('/api/pages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ space: input.space, parentPath: '', title: 'Captured before cookie change', kind: 'doc' }),
      }),
    ),
    'ExpectedPrincipalError',
    'Cookie B must not replace declared A',
  );
}

export async function F03(input: Input): Promise<void> {
  for (const status of [401, 409]) {
    for (const nextOwner of [input.a, input.b]) {
      install(input.a, 1);
      const realFetch = window.fetch;
      const gate = latch();
      const arrived = latch();
      window.fetch = async () => {
        arrived.release();
        await gate.promise;

        return new Response(status === 409 ? JSON.stringify({ code: 'EXPECTED_PRINCIPAL_MISMATCH', reason: 'mismatch', error: 'refused' }) : '{}', { status });
      };

      const request = errorOf(principalFetch('/api/late', { method: 'POST' }));
      await arrived.promise;
      install(nextOwner, 2);
      gate.release();

      try {
        await request;
        check(isCurrentSession(stamp(2)), `Late ${status} retired replacement ${nextOwner === input.a ? 'same' : 'different'} user`);
      } finally {
        window.fetch = realFetch;
      }
    }
  }
}

export async function F04(input: Input): Promise<void> {
  install(input.a);
  const local = await pages.createLocalPage({ space: input.space, parentPath: '', title: 'Retained on retirement', kind: 'doc' });
  const observed: boolean[] = [];
  const signal = sessionSignal(stamp(1));

  const stop = subscribeSession(() => {
    observed.push(captureSession() === null);

    try {
      principalForWrite();
      observed.push(false);
    } catch {
      observed.push(true);
    }
  });

  retireSession(stamp(1));
  stop();
  equal(observed, [true, true], 'Observers must see closed admission');
  check(signal.aborted, 'Retirement must abort old work');
  equal(await errorOf(principalFetch('/api/pages', { method: 'POST' })), 'ExpectedPrincipalError', 'Late old write must refuse');
  equal(await errorOf(retryLocalPage(local.id, new QueryClient())), 'ExpectedPrincipalError', 'Retry cannot start from retired generation');
  equal(await errorOf(pages.discardLocalPage(local.id)), 'ExpectedPrincipalError', 'Discard cannot start from retired generation');
  check(pages.getLocalPage(local.id), 'Retired actions erased the retained copy');
}

let provider: PrincipalWebsocketProvider | undefined;

export async function openProvider(input: Input): Promise<void> {
  install(input.a);
  provider = new PrincipalWebsocketProvider(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/collab`, input.page, new Y.Doc(), {
    maxBackoffTime: 100,
  });
  const closes: number[] = [];
  provider.on('connection-close', (event) => {
    if (event) closes.push(event.code);
  });

  try {
    await until(() => provider?.wsconnected === true, 'Real collab connection did not open');
  } catch {
    throw new Error(`Real collab connection did not open; close codes=${closes.join(',')}`);
  }
}

export function reconnectProvider(): void {
  if (!provider) throw new Error('Provider missing');
  provider.ws?.close();
}

export function providerState() {
  return { current: captureSession(), expected: provider?.params.expectedPrincipal, connected: provider?.wsconnected, shouldConnect: provider?.shouldConnect };
}

export function replaceProviderOwner(input: Input): void {
  install(input.b, 2);
}

export function lateProviderRefusal(): void {
  if (!provider) throw new Error('Provider missing');
  provider.emit('connection-close', [new CloseEvent('close', { code: 4409, reason: 'EXPECTED_PRINCIPAL_MISMATCH' }), provider]);
  check(isCurrentSession(stamp(2)), 'Old provider close retired replacement');
  provider.connect();
  check(!provider.shouldConnect, 'An old-generation reconnect started after replacement');
}

let bcProvider: PrincipalWebsocketProvider | undefined;

let bcDoc: Y.Doc | undefined;

export function openDisconnectedPeer(input: Input): void {
  install(input.a);
  bcDoc = new Y.Doc();
  bcProvider = new PrincipalWebsocketProvider('ws://127.0.0.1:1/collab', input.page, bcDoc, { connect: false });
  bcProvider.connectBc();
}

export function editPeer(): void {
  bcDoc?.getText('content').insert(0, 'must stay in this disconnected tab');
  bcProvider?.awareness.setLocalState({ private: 'offline awareness' });
}

export function peerState() {
  return { text: bcDoc?.getText('content').toString(), peers: bcProvider?.awareness.getStates().size, bcconnected: bcProvider?.bcconnected };
}

let eventsController: AbortController | undefined;

let eventSockets: WebSocket[] = [];

let eventsDone: Promise<void> | undefined;

export async function openEvents(input: Input): Promise<void> {
  install(input.a);
  eventsController = new AbortController();
  const NativeSocket = window.WebSocket;
  window.WebSocket = class extends NativeSocket {
    constructor(url: string | URL, protocols?: string | string[]) {
      super(url, protocols);
      eventSockets.push(this);
    }
  };
  eventsDone = subscribeNotifications({ signal: eventsController.signal, onEvent: () => {} });
  await until(() => eventSockets[0]?.readyState === WebSocket.OPEN, 'Events connection did not open');
}

export function reconnectEvents(): void {
  eventSockets.at(-1)?.close();
}

export function eventState() {
  return { urls: eventSockets.map((socket) => socket.url), closed: eventSockets.map((socket) => socket.readyState), stamp: captureSession() };
}

export async function closeEvents(): Promise<void> {
  eventsController?.abort();
  await eventsDone;
}

export function lateEventsRefusal(): void {
  eventSockets[0]?.dispatchEvent(new CloseEvent('close', { code: 4409, reason: 'EXPECTED_PRINCIPAL_MISMATCH' }));
  check(isCurrentSession(stamp(2)), 'Late events refusal retired replacement B');
}

let releaseHeld = () => {};

let failHeld = (_: Error) => {};

let retainedRelease = false;

export function holdRelease(): void {
  const held = new Promise<void>((resolve, reject) => {
    releaseHeld = resolve;
    failHeld = reject;
  });

  retainOfflineSessionWork(
    () => (retainedRelease ? Promise.resolve() : held),
    () => {},
  );
}

export function settleRelease(_input: Input, fail: boolean): void {
  retainedRelease = true;

  if (fail) failHeld(new Error('Independent retained-work failure'));
  else releaseHeld();
}

export function retireRoot(): void {
  const current = captureSession();

  if (!current) throw new Error('No root to retire');
  retireSession(current);
  window.dispatchEvent(new CustomEvent('sotai:unauthorized', { detail: current }));
}

export async function F18(input: Input): Promise<void> {
  const { Schema } = await import('effect');
  const { SessionState } = await import('./api/session');
  const { init, update } = await import('./session/update');
  const { Message } = await import('./session/message');
  const state = Schema.decodeUnknownSync(SessionState)(await (await fetch('/api/auth/state')).json());
  check(state.user?.id === input.a, 'Focus fixture must start as A');

  if (!state.user) throw new Error('Focus fixture requires an authenticated user');
  const initial = init(false);
  const admitted = update(initial.model, Message.Read({ sequence: initial.model.sequence, state }));
  const refreshing = update(admitted.model, Message.Refresh({ generation: admitted.model.generation }));
  const changed = update(refreshing.model, Message.Read({ sequence: refreshing.model.sequence, state: { ...state, user: { ...state.user, id: input.b } } }));
  equal(changed.model.phase._tag, 'Retiring', 'Focus identity change must enter retirement');
  equal(
    changed.commands?.map((command) => command.name),
    ['ReleaseSession'],
    'Focus identity change must release the old generation',
  );
}

export async function F09(input: Input): Promise<string> {
  install(input.a);
  const signOut = makeSignOut();
  retireSession(stamp(1));

  return errorOf(signOut(1));
}
