// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { SessionTestOwner } from '../app/fk/session/acceptance.steps';

vi.mock('y-websocket', () => ({
  WebsocketProvider: class {
    awareness = { setLocalStateField() {}, getStates: () => new Map(), on() {}, off() {} };
    wsconnected = false;
    wsconnecting = false;
    synced = false;
    on() {}
    off() {}
    connect() {}
    destroy() {}
  },
}));

const { useBoardCollabSession } = await import('./boardCollab');

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

it('opens a mounted shared board after Foldkit auth resolves and retains the room across a rerender', async () => {
  let resolveAuth!: (response: Response) => void;
  const pendingAuth = new Promise<Response>(resolve => { resolveAuth = resolve; });
  vi.stubGlobal('fetch', vi.fn(() => pendingAuth));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  function wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}><SessionTestOwner>{children}</SessionTestOwner></QueryClientProvider>;
  }

  const { result, rerender } = renderHook(() => useBoardCollabSession('shared-board', 'ws://x/collab', { share: 'token' }), { wrapper });
  expect(result.current).toBeNull();
  await act(async () => resolveAuth(new Response(JSON.stringify({
    user: { id: 'u1', name: 'Casey', email: 'casey@example.com', isAdmin: false, createdAt: '2026-01-01T00:00:00Z' },
    memberships: {}, signIn: { microsoft: false, bootstrap: false },
  }), { status: 200, headers: { 'content-type': 'application/json' } })));
  await waitFor(() => expect(result.current).not.toBeNull());
  const opened = result.current!;
  act(() => opened.elements.set('kept-edit', { text: 'retained' }));
  rerender();
  expect(result.current).toBe(opened);
  expect(result.current!.elements.get('kept-edit')).toEqual({ text: 'retained' });
});
