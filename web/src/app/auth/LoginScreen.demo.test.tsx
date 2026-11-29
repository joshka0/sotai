// @vitest-environment jsdom
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import type { AuthState, DemoInfo } from '@shared/contracts';
import { LoginScreen } from './LoginScreen';

beforeEach(async () => {
  await i18next.changeLanguage('en');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const DEMO: DemoInfo = {
  resetHours: 6,
  accounts: [
    { email: 'editor@demo.example', password: 'demo-pass-1', name: 'Dana Editor', role: 'Editor', description: 'Editor in Engineering and Product' },
    { email: 'viewer@demo.example', password: 'demo-pass-2', name: 'Vik Viewer', role: 'Viewer', description: 'Read-only access' },
  ],
};

function stubLogin() {
  const fn = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ redirect: false, token: 'session-token', user: {} }), { status: 200, headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', fn);

  return fn;
}

function renderLogin(props: { demo?: DemoInfo; onDone?: () => void }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <LoginScreen onDone={props.onDone ?? (() => {})} signIn={{ microsoft: false, bootstrap: false }} demo={props.demo} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('LoginScreen: public-demo block', () => {
  it('renders no demo block on an ordinary instance (no `demo`)', () => {
    renderLogin({});
    expect(screen.queryByText(/Public demo/)).toBeNull();
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('renders no block when demo mode lists no accounts', () => {
    renderLogin({ demo: { accounts: [], resetHours: 6 } });
    expect(screen.queryByText(/Public demo/)).toBeNull();
  });

  it('lists the accounts with role, description and the reset note', () => {
    renderLogin({ demo: DEMO });
    expect(screen.getByText('Public demo — sign in as…')).toBeTruthy();
    expect(screen.getByText('Dana Editor')).toBeTruthy();
    expect(screen.getByText('Editor in Engineering and Product')).toBeTruthy();
    expect(screen.getByText('Vik Viewer')).toBeTruthy();
    expect(screen.getByText("Data resets every 6 hours; don't store anything private.")).toBeTruthy();
  });

  it('drops the number when the reset interval is unknown', () => {
    renderLogin({ demo: { ...DEMO, resetHours: null } });
    expect(screen.getByText("Data is reset regularly; don't store anything private.")).toBeTruthy();
  });

  it('a click fills the email and password and signs in with that account', async () => {
    const fetchFn = stubLogin();
    const onDone = vi.fn();
    renderLogin({ demo: DEMO, onDone });

    fireEvent.click(screen.getByRole('button', { name: 'Sign in as Dana Editor' }));

    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('editor@demo.example');
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('demo-pass-1');
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const [url, init] = fetchFn.mock.calls[0] as [string | URL, { body: string }];
    expect(new URL(String(url), window.location.origin).pathname).toBe('/api/auth/sign-in/email');
    expect(JSON.parse(init.body)).toEqual({ email: 'editor@demo.example', password: 'demo-pass-1' });
  });
});
