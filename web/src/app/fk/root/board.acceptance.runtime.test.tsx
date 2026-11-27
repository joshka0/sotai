// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { installSession } from '../session/unauthorized';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import i18next from 'i18next';
import { startApplication } from './program';
import { backgroundApiFixtures, signedInFixture } from './acceptance.steps';
import { deferredResponse, jsonResponse } from '../network.steps';
import { browserEnvironment, clearRooms, openFixtureRoom, pointer, rooms, seedRoom } from '../../../diagrams/native/acceptance.steps';
import { element, rectangle } from '../../../diagrams/board.acceptance.steps';
import { captureSession, signalUnauthorized } from '../session/unauthorized';
import { createLocalPage, localPageMeta, resetLocalPagesForTests } from '../../offline/localPages';
import { emitLocalPageSynced } from '../../offline/events';
import { requestNavigation } from './navigation';
import { NavigationRequest } from './location';

vi.mock('../../../diagrams/boardRoom', async () => ({ openBoardRoom: (await import('../../../diagrams/native/acceptance.steps')).openFixtureRoom }));

vi.mock('@excalidraw/element', async (original) => ({ ...(await original<typeof import('@excalidraw/element')>()), renderElement: vi.fn() }));

vi.mock('roughjs/bin/rough', () => ({ default: { canvas: () => ({}) } }));

beforeAll(async () => {
  await Promise.all([import('../shell/ReactIslands'), import('../../auth/AuthProvider'), import('../../assistant/AssistantHost')]);
}, 30000);

beforeEach(() => {
  installSession({ instance: 'browser-fixture', generation: 1 }, () => {}, 'owner');
});

beforeEach(async () => {
  browserEnvironment();
  localStorage.clear();
  await i18next.changeLanguage('en');
  resetLocalPagesForTests({ getAll: async () => [], put: async () => {}, delete: async () => {} });
  window.history.replaceState(null, '', '/s/eng/p/board-a/native-board');
});

afterEach(() => {
  clearRooms();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetLocalPagesForTests();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

function mount(role: () => Promise<Response> = async () => jsonResponse({ role: 'editor' })) {
  let guest = false;
  let authReads = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      const path = new URL(input instanceof Request ? input.url : String(input), location.origin).pathname;

      if (path === '/api/auth/state') {
        authReads++;

        return Promise.resolve(jsonResponse({ ...signedInFixture, user: guest ? null : signedInFixture.user, memberships: guest ? {} : { eng: 'editor' } }));
      }

      if (path === '/api/pages/board-a/my-role') return role();

      if (path === '/api/pages/board-a')
        return Promise.resolve(
          jsonResponse({
            id: 'board-a',
            space: 'eng',
            title: 'Acceptance board',
            kind: 'board',
            path: 'acceptance.excalidraw.svg',
            status: 'draft',
            order: 1,
            updatedAt: '2026-10-01T10:00:00.000Z',
          }),
        );

      if (path === '/api/me/stars') return Promise.resolve(jsonResponse({ spaces: [], pages: [] }));

      if (path === '/api/spaces') return Promise.resolve(jsonResponse({ spaces: [{ slug: 'eng', name: 'Engineering', pageCount: 1, myRole: 'editor' }] }));

      if (path.endsWith('/tree')) return Promise.resolve(jsonResponse({ tree: [] }));

      if (path.endsWith('/templates')) return Promise.resolve(jsonResponse({ templates: [] }));

      if (path.startsWith('/api/public/')) return Promise.resolve(jsonResponse({ error: 'Not published' }, 404));

      return Promise.resolve(jsonResponse(backgroundApiFixtures[path] ?? {}));
    }),
  );
  const container = document.createElement('div');
  container.id = 'native-board-root-acceptance';
  document.body.append(container);
  const app = startApplication(container);

  return {
    container,
    expire: () => {
      guest = true;
      signalUnauthorized(captureSession());
    },
    reads: () => authReads,
    dispose: async () => {
      guest = true;
      await app.dispose();
      container.remove();
    },
  };
}

async function edit() {
  fireEvent.click(await screen.findByRole('button', { name: 'Edit' }, { timeout: 5000 }));
  await screen.findByRole('toolbar', { name: 'Board tools' });
  const canvas = screen.getByLabelText('Board preview');

  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('canvas prerequisite');

  return canvas;
}

test('BRD-163/164/264 real Foldkit root and Mount create, undo and redo a pointer-drawn shape', async () => {
  const app = mount();

  try {
    const canvas = await edit();
    fireEvent.click(screen.getByRole('button', { name: 'Diamond' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Diamond' }).getAttribute('aria-pressed')).toBe('true'));
    pointer(canvas, 'pointerdown', 60, 70);
    pointer(canvas, 'pointermove', 160, 170);
    pointer(canvas, 'pointerup', 160, 170);
    await waitFor(() => expect(rooms[0].session.elements.size).toBe(1));
    expect([...rooms[0].session.elements.values()]).toEqual([expect.objectContaining({ type: 'diamond', x: 60, y: 70, width: 100, height: 100 })]);
    fireEvent.click(within(screen.getByRole('toolbar', { name: 'Board tools' })).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect([...rooms[0].session.elements.values()]).toEqual([expect.objectContaining({ isDeleted: true })]));
    fireEvent.click(within(screen.getByRole('toolbar', { name: 'Board tools' })).getByRole('button', { name: 'Redo' }));
    await waitFor(() => expect([...rooms[0].session.elements.values()]).toEqual([expect.objectContaining({ isDeleted: false, type: 'diamond' })]));
    expect(app.container.querySelector('.excalidraw')).toBeNull();
    expect(rooms).toHaveLength(1);
  } finally {
    await app.dispose();
  }
});

test('BRD-247 actual root command reports a conflicting undo as a live localized notice', async () => {
  seedRoom([rectangle('a')]);
  const app = mount();

  try {
    const canvas = await edit();
    const room = rooms[0].session;
    // Fit centers this 100x100 element at (350,250); hit its stroke.
    pointer(canvas, 'pointerdown', 350, 275);
    pointer(canvas, 'pointerup', 400, 300);
    await waitFor(() => expect(element(room.elements, 'a').x).toBe(50));
    room.doc.transact(() => room.elements.set('a', { ...element(room.elements, 'a'), x: 160, version: 100 }), 'peer wire');
    fireEvent.click(within(screen.getByRole('toolbar', { name: 'Board tools' })).getByRole('button', { name: 'Undo' }));
    const notice = await screen.findByText('Some elements were not restored because someone else changed them.');
    expect(notice.getAttribute('aria-live')).toBe('polite');
    expect(notice.getAttribute('role')).toBe('status');
    expect(element(room.elements, 'a').x).toBe(160);
  } finally {
    await app.dispose();
  }
});

test('BRD-258 real root withholds editing and the room while a page role request is held', async () => {
  const held = deferredResponse();
  const app = mount(() => held.response);

  try {
    await waitFor(() => expect(app.reads()).toBe(1));
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(rooms).toHaveLength(0);
    held.release(jsonResponse({ role: 'viewer' }));
    await screen.findByLabelText('Board preview');
    await waitFor(() => expect(rooms).toHaveLength(1));
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  } finally {
    held.release(jsonResponse({ role: 'viewer' }));
    await app.dispose();
  }
});

test('BRD-236 real root 401 withdraws the Mount, capture and Yjs editor before late pointer up', async () => {
  const app = mount();

  try {
    const canvas = await edit();
    fireEvent.click(screen.getByRole('button', { name: 'Rectangle' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Rectangle' }).getAttribute('aria-pressed')).toBe('true'));
    pointer(canvas, 'pointerdown', 10, 10);
    app.expire();
    expect(rooms[0].close).toHaveBeenCalledOnce();
    expect(canvas.hasPointerCapture(1)).toBe(false);
    pointer(canvas, 'pointerup', 100, 100);
    expect(rooms[0].session.elements.size).toBe(0);
    await screen.findByRole('button', { name: 'Sign in' }, { timeout: 5000 });
    expect(screen.queryByLabelText('Board preview')).toBeNull();
  } finally {
    await app.dispose();
  }
});

test('BRD-236 route exit during a gesture closes the old Mount and cannot create on the next route', async () => {
  const app = mount();

  try {
    const canvas = await edit();
    fireEvent.click(screen.getByRole('button', { name: 'Ellipse' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ellipse' }).getAttribute('aria-pressed')).toBe('true'));
    pointer(canvas, 'pointerdown', 10, 10);
    await requestNavigation(NavigationRequest.Push({ url: '/s/eng', state: null }));
    await waitFor(() => expect(rooms[0].close).toHaveBeenCalledOnce());
    pointer(canvas, 'pointerup', 100, 100);
    expect(rooms[0].session.elements.size).toBe(0);
    expect(screen.queryByLabelText('Board preview')).toBeNull();
  } finally {
    await app.dispose();
  }
});

test('BRD-059/261 real root handoff cancels capture, waits for the role and requires Edit again', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  const local = await createLocalPage({ space: 'eng', parentPath: '', title: 'Local handoff board', kind: 'board' });
  window.history.replaceState(null, '', `/s/eng/p/${local.id}/native-board`);
  const role = deferredResponse();
  const app = mount(() => role.response);

  try {
    const canvas = await edit();
    fireEvent.click(screen.getByRole('button', { name: 'Rectangle' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Rectangle' }).getAttribute('aria-pressed')).toBe('true'));
    pointer(canvas, 'pointerdown', 30, 30);
    expect(canvas.hasPointerCapture(1)).toBe(true);
    await emitLocalPageSynced({ ...localPageMeta(local), id: 'board-a' }, local.id);
    await waitFor(() => expect(screen.queryByRole('toolbar', { name: 'Board tools' })).toBeNull());
    expect(canvas.hasPointerCapture(1)).toBe(false);
    pointer(canvas, 'pointerup', 160, 160);
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(rooms).toHaveLength(1);
    expect(rooms[0].session.elements.size).toBe(0);
    role.release(jsonResponse({ role: 'editor' }));
    await screen.findByRole('button', { name: 'Edit' });
    expect(screen.queryByRole('toolbar', { name: 'Board tools' })).toBeNull();
    expect(rooms[0].session.elements.size).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    await screen.findByRole('toolbar', { name: 'Board tools' });
    pointer(canvas, 'pointerdown', 30, 30);
    pointer(canvas, 'pointerup', 160, 160);
    await waitFor(() => expect(rooms[0].session.elements.size).toBe(1));
  } finally {
    role.release(jsonResponse({ role: 'viewer' }));
    await app.dispose();
  }
});
