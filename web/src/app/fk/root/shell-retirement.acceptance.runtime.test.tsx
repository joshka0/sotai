// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { useContext, useEffect } from 'react';
import i18next from 'i18next';
import type { AuthState } from '@shared/contracts';
import { startApplication } from './program';
import { requestNavigation } from './navigation';
import { NavigationRequest } from './location';
import { backgroundApiFixtures, signedInFixture } from './acceptance.steps';
import { deferredResponse, jsonResponse } from '../network.steps';
import { captureSession, signalUnauthorized } from '../session/unauthorized';
import { useSessionProjection } from '../session/projection';
import { SetHeaderInfoContext, useSetHeaderInfo } from '../shell/pageMetadata';
import { MetadataContext, useRouteTitle } from './metadata';
import { BridgeEvent } from './bridge';
import { SetPagePresenceContext } from '../../presence';
import { useAuth } from '../../auth/AuthProvider';

const saved = vi.hoisted(() => {
  const gate = () => {
    let release = () => {};

    const promise = new Promise<void>((resolve) => {
      release = resolve;
    });

    return { promise, release };
  };

  return { oldPublish: () => {}, oldLogout: () => {}, graph: gate(), graphLoads: 0, lateMounts: 0 };
});

vi.mock('../../graph/GraphPage', async () => {
  saved.graphLoads++;
  await saved.graph.promise;

  return {
    GraphPage: () => {
      saved.lateMounts++;

      return <p>Late graph island</p>;
    },
  };
});

// Only the page data is a fixture. Root, session, React lease, shell frame,
// header, presence, metadata publishers and their retirement use product code.
vi.mock('../../routes/PageView', () => ({
  PageView: () => {
    const { user } = useAuth();
    const session = useSessionProjection();
    const setHeader = useContext(SetHeaderInfoContext);
    const setPeople = useContext(SetPagePresenceContext);
    const metadata = useContext(MetadataContext);
    const name = user.id === 'owner' ? 'Former' : 'Replacement';
    useSetHeaderInfo({ pageId: 'private-page', pagePath: 'private-page.md', title: `${name} private title` });
    useRouteTitle(`${name} private document`);
    useEffect(() => {
      const people = [
        { key: `id:${user.id}`, name: `${name} person`, color: '#145abc', isSelf: true },
        { key: 'id:peer', name: `${name} peer`, color: '#234abc', isSelf: false },
      ];

      setPeople(people);

      if (user.id === 'owner') {
        saved.oldLogout = session.logout;
        saved.oldPublish = () => {
          setHeader({ pageId: 'private-page', pagePath: 'private-page.md', title: 'Late former title' });
          setPeople(people);
          metadata?.bridge.send(BridgeEvent.TitleChanged({ routeLifetime: metadata.lifetime, title: 'Late former document' }));
        };
      }

      return () => setPeople(null);
    }, [user.id, name, setHeader, setPeople]);

    return (
      <>
        <p>{name} private body</p>
        <button onClick={session.logout}>Fixture log out</button>
        <button onClick={session.refresh}>Fixture refresh</button>
      </>
    );
  },
}));

// Transform the required private-route providers before a timed body starts.
// Unrelated route modules remain deferred and are observed by their factories.
beforeAll(async () => {
  await Promise.all([import('../shell/ReactIslands'), import('../../auth/AuthProvider'), import('../../assistant/AssistantHost')]);
}, 30000);

beforeEach(async () => {
  await i18next.changeLanguage('en');
  localStorage.clear();
  window.history.replaceState(null, '', '/s/eng/p/private-page');
  // jsdom has no viewport media API. This is environment setup only.
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string): MediaQueryList => ({
      matches: false,
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => true,
    })),
  );
  vi.stubGlobal('WebSocket', undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

const owner: AuthState = { ...signedInFixture, memberships: { eng: 'editor' } };

const replacement: AuthState = { ...owner, user: { ...signedInFixture.user, id: 'next', name: 'Taylor', email: 'taylor@example.com' } };

const guest: AuthState = { ...owner, user: null, memberships: {} };

function mount(read: (count: number) => Promise<Response>, signOut: () => Promise<Response> = async () => jsonResponse({ success: true })) {
  let reads = 0;
  let signOuts = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      const path = new URL(input instanceof Request ? input.url : String(input), location.origin).pathname;

      if (path === '/api/auth/state') return read(++reads);

      if (path === '/api/auth/sign-out') {
        signOuts++;

        return signOut();
      }

      if (path === '/api/me/stars') return Promise.resolve(jsonResponse({ spaces: [], pages: [] }));

      if (path === '/api/spaces')
        return Promise.resolve(jsonResponse({ spaces: [{ slug: 'eng', name: 'Private workspace', pageCount: 1, myRole: 'editor' }] }));

      if (path.endsWith('/tree')) return Promise.resolve(jsonResponse({ tree: [] }));

      if (path.endsWith('/templates')) return Promise.resolve(jsonResponse({ templates: [] }));

      if (path.startsWith('/api/public/')) return Promise.resolve(jsonResponse({ error: 'Not published' }, 404));

      return Promise.resolve(jsonResponse(backgroundApiFixtures[path] ?? {}));
    }),
  );
  const wrapper = document.createElement('div');
  const container = document.createElement('div');
  container.id = 'root-shell-retirement';
  wrapper.append(container);
  document.body.append(wrapper);
  const app = startApplication(container);

  return {
    wrapper,
    reads: () => reads,
    signOuts: () => signOuts,
    dispose: async () => {
      await app.dispose();
      wrapper.remove();
    },
  };
}

async function ready(name = 'Former') {
  const title = await screen.findByRole('button', { name: `${name} private title` }, { timeout: 5000 });
  const presence = await screen.findByRole('button', { name: new RegExp(`2 people here now: ${name} person`) });
  fireEvent.click(presence);
  await screen.findByText(`${name} peer`);
  await waitFor(() => expect(document.title).toBe(`${name} private document`));

  return { title, presence, frame: title.closest('[data-sotai-shell]') };
}

function withdrawn(title: HTMLElement, presence: HTMLElement) {
  expect(
    title.isConnected && title.closest('[hidden]') === null && getComputedStyle(title).visibility !== 'hidden',
    'the private native breadcrumb must be withdrawn with the identity, before the next model message',
  ).toBe(false);
  expect(presence.isConnected && presence.closest('[hidden]') === null).toBe(false);
  expect(document.title).not.toContain('Former private');
}

test('S3B-09/91/102 real root 401 hides private native text and title before the next session read settles', async () => {
  const held = deferredResponse();
  const app = mount((count) => (count === 1 ? Promise.resolve(jsonResponse(owner)) : held.response));

  try {
    const { title, presence } = await ready();
    const stamp = captureSession();
    expect(stamp).not.toBeNull();
    signalUnauthorized(stamp);
    withdrawn(title, presence);
    await waitFor(() => expect(app.reads()).toBe(2));
    expect(screen.queryByText('Former private body')).toBeNull();
    held.release(jsonResponse(guest));
    await screen.findByRole('button', { name: 'Sign in' });
    expect(screen.queryByText('Former private title')).toBeNull();
    expect(screen.queryByText('Former peer')).toBeNull();
  } finally {
    held.release(jsonResponse(guest));
    await app.dispose();
  }
});

test('S3B-09/91/102 real root logout hides the native frame before sign-out and stays private while it waits', async () => {
  const held = deferredResponse();
  let leaving = false;

  const app = mount(
    async () => jsonResponse(leaving ? guest : owner),
    () => held.response,
  );

  try {
    const { title, presence } = await ready();
    leaving = true;
    screen.getByRole('button', { name: 'Fixture log out' }).click();
    withdrawn(title, presence);
    await waitFor(() => expect(app.signOuts()).toBe(1));
    expect(screen.queryByText('Former private body')).toBeNull();
    expect(app.reads()).toBe(1);
    held.release(jsonResponse({ success: true }));
    await screen.findByRole('button', { name: 'Sign in' });
    expect(screen.queryByText('Former private title')).toBeNull();
  } finally {
    leaving = true;
    held.release(jsonResponse({ success: true }));
    await app.dispose();
  }
});

test('S3B-08/09/42/68/86/91/102 real root replacement rejects the former publishers, logout and 401', async () => {
  const changed = deferredResponse();
  const confirmed = deferredResponse();
  const app = mount((count) => (count === 1 ? Promise.resolve(jsonResponse(owner)) : count === 2 ? changed.response : confirmed.response));

  try {
    const { title, presence, frame } = await ready();
    const oldStamp = captureSession();
    const oldPublish = saved.oldPublish;
    const oldLogout = saved.oldLogout;
    fireEvent.click(screen.getByRole('button', { name: 'Fixture refresh' }));
    await waitFor(() => expect(app.reads()).toBe(2));
    changed.release(jsonResponse(replacement));
    await waitFor(() => expect(app.reads()).toBe(3));
    withdrawn(title, presence);
    expect(screen.queryByText('Former private body')).toBeNull();
    confirmed.release(jsonResponse(replacement));
    const next = await ready('Replacement');
    expect(next.frame).not.toBe(frame);
    expect(next.frame?.hasAttribute('hidden')).toBe(false);
    oldPublish();
    oldLogout();
    signalUnauthorized(oldStamp);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Replacement private title' })).toBe(next.title));
    expect(next.frame?.hasAttribute('hidden')).toBe(false);
    expect(document.title).toBe('Replacement private document');
    expect(screen.queryByText('Former peer')).toBeNull();
    expect(screen.queryByText('Late former title')).toBeNull();
    expect(app.signOuts()).toBe(0);
    expect(app.reads()).toBe(3);
    expect(captureSession()?.generation).not.toBe(oldStamp?.generation);
  } finally {
    changed.release(jsonResponse(replacement));
    confirmed.release(jsonResponse(replacement));
    await app.dispose();
  }
});

test('S3B-103/104 root defers unrelated islands, shows localized loading, and fences route and identity withdrawal', async () => {
  let guestMode = false;
  const app = mount(async () => jsonResponse(guestMode ? guest : owner));

  try {
    await ready();
    expect(saved.graphLoads).toBe(0);
    await requestNavigation(NavigationRequest.Push({ url: '/s/eng/graph', state: null }));
    await waitFor(() => expect(saved.graphLoads).toBe(1));
    await screen.findByText(String(i18next.t('ui.loading', { ns: 'app' })));
    await requestNavigation(NavigationRequest.Push({ url: '/s/eng/p/private-page', state: null }));
    await ready();
    await act(async () => {
      saved.graph.release();
      await saved.graph.promise;
    });
    guestMode = true;
    signalUnauthorized(captureSession());
    await screen.findByRole('button', { name: 'Sign in' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign in' })).toBeDefined());
    expect(saved.lateMounts).toBe(0);
    expect(screen.queryByText('Late graph island')).toBeNull();
    expect(app.wrapper.querySelector('[data-sotai-shell]')).toBeNull();
  } finally {
    guestMode = true;
    saved.graph.release();
    await app.dispose();
  }
});
