// @vitest-environment jsdom
/** The General admin page (/admin/general): the signed-in user is mocked as in AccessAdmin.test.tsx, the session state is read from the stubbed `fetch`. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCallback, useEffect, useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import i18next from 'i18next';
import { SettingsProvider } from '../../settings';
import { ToastProvider } from '../../ui/Toast';
import { inToasts } from '../../ui/toastQueries';
import { SessionProjectionProvider, type SessionProjection } from '../../fk/session/projection';
import type { Model as SessionModel } from '../../fk/session/model';
import { GeneralAdmin } from './GeneralAdmin';
import '../../i18n/register';

let currentUser = { id: 'u1', email: 'ann@sotai.local', name: 'Anna Lee', isAdmin: true, createdAt: '2024-01-01T00:00:00.000Z', username: 'ann' };

vi.mock('../../auth/AuthProvider', () => ({
  useAuth: () => ({ user: currentUser, memberships: {}, logout: () => {}, loggingOut: false }),
}));

// The administrator has chosen English on this device, so a default that is set never changes the page's own language.
beforeEach(async () => {
  localStorage.setItem('sotai:lang', 'en');
  await i18next.changeLanguage('en');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const json = (body: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) });

interface Server { isAdmin: boolean; instanceLanguage?: string; putStatus?: number; hold?: Promise<void> }

function stubServer(server: Server) {
  const user = { ...currentUser, isAdmin: server.isAdmin };
  currentUser = user;
  const puts: unknown[] = [];

  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/auth/state') {
      return json({ signIn: { microsoft: false, bootstrap: false }, user, memberships: {}, ...(server.instanceLanguage ? { instanceLanguage: server.instanceLanguage } : {}) });
    }

    if (url === '/api/me/stars') return json({ spaces: [], pages: [], emojis: [] });

    if (url === '/api/assistant/access') return json({ allowed: false });

    if (url === '/api/admin/instance-language' && init?.method === 'PUT') {
      const body = JSON.parse(String(init.body)) as { lang: string | null };
      puts.push(body);
      await server.hold;

      if (server.putStatus && server.putStatus >= 400) return json({ error: 'nope' }, server.putStatus);

      if (body.lang) server.instanceLanguage = body.lang;
      else delete server.instanceLanguage;

      return json(body);
    }

    return json({ error: `unexpected ${url}` }, 500);
  });

  vi.stubGlobal('fetch', fetchMock);

  return { puts };
}

/** The root's session projection: `refresh` reads GET /api/auth/state again, as the root program does. */
function SessionHarness({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<unknown>(null);
  const refresh = useCallback(() => { void fetch('/api/auth/state').then((response) => response.json()).then(setState); }, []);
  useEffect(refresh, [refresh]);
  const model = { phase: state ? { _tag: 'Authenticated', state } : { _tag: 'Checking' } } as unknown as SessionModel;
  const value: SessionProjection = { model, refresh, logout: () => {}, acceptInvite: () => false, confirmUser: () => {}, isCurrent: () => true };

  return <SessionProjectionProvider value={value}>{children}</SessionProjectionProvider>;
}

function renderPage(ui: React.ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <SettingsProvider>
          <ToastProvider>
            <SessionHarness>{ui}</SessionHarness>
          </ToastProvider>
        </SettingsProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const picker = () => screen.findByLabelText(/Default language for people who have not chosen one/) as Promise<HTMLSelectElement>;

describe('/admin/general', () => {
  it('a person who is not an administrator sees the no-access message and no setting', async () => {
    stubServer({ isAdmin: false, instanceLanguage: 'de' });
    renderPage(<GeneralAdmin />);
    expect(await screen.findByText("You don't have access to this page.")).toBeTruthy();
    expect(screen.queryByLabelText(/Default language/)).toBeNull();
  });

  it('an administrator sees Browser language and the eleven languages by their own names, English first, set from the state', async () => {
    stubServer({ isAdmin: true, instanceLanguage: 'fr' });
    renderPage(<GeneralAdmin />);
    const select = await picker();
    await waitFor(() => expect(select.value).toBe('fr'));
    const options = [...select.options].map((option) => [option.value, option.textContent]);
    expect(options).toEqual([
      ['', 'Browser language'],
      ['en', 'English'], ['de', 'Deutsch'], ['es', 'Español'], ['et', 'Eesti'], ['fr', 'Français'],
      ['it', 'Italiano'], ['ja', '日本語'], ['pt', 'Português'], ['ru', 'Русский'], ['sv', 'Svenska'], ['zh', '中文'],
    ]);
  });

  it('with no default set the select shows Browser language', async () => {
    stubServer({ isAdmin: true });
    renderPage(<GeneralAdmin />);
    const select = await picker();
    await waitFor(() => expect(select.disabled).toBe(false));
    expect(select.value).toBe('');
  });

  it('picking a language sends the PUT and the select shows it; Browser language sends null', async () => {
    const { puts } = stubServer({ isAdmin: true });
    renderPage(<GeneralAdmin />);
    const select = await picker();
    await waitFor(() => expect(select.disabled).toBe(false));

    fireEvent.change(select, { target: { value: 'ru' } });
    await waitFor(() => expect(puts).toEqual([{ lang: 'ru' }]));
    await waitFor(() => expect(select.value).toBe('ru'));

    fireEvent.change(select, { target: { value: '' } });
    await waitFor(() => expect(puts).toEqual([{ lang: 'ru' }, { lang: null }]));
    await waitFor(() => expect(select.value).toBe(''));
  });

  it('choosing a default does not change the administrator\'s own language or saved choice', async () => {
    stubServer({ isAdmin: true });
    renderPage(<GeneralAdmin />);
    const select = await picker();
    await waitFor(() => expect(select.disabled).toBe(false));
    fireEvent.change(select, { target: { value: 'de' } });
    await waitFor(() => expect(select.value).toBe('de'));
    expect(localStorage.getItem('sotai:lang')).toBe('en');
    expect(i18next.language).toBe('en');
  });

  it('the select is disabled while the save runs', async () => {
    let release!: () => void;
    const hold = new Promise<void>((resolve) => { release = resolve; });
    stubServer({ isAdmin: true, hold });
    renderPage(<GeneralAdmin />);
    const select = await picker();
    await waitFor(() => expect(select.disabled).toBe(false));
    fireEvent.change(select, { target: { value: 'sv' } });
    await waitFor(() => expect(select.disabled).toBe(true));
    release();
    await waitFor(() => expect(select.disabled).toBe(false));
  });

  it('a failed save shows the error toast and keeps the old value', async () => {
    stubServer({ isAdmin: true, instanceLanguage: 'fr', putStatus: 500 });
    renderPage(<GeneralAdmin />);
    const select = await picker();
    await waitFor(() => expect(select.value).toBe('fr'));
    fireEvent.change(select, { target: { value: 'ja' } });
    await waitFor(() => expect(inToasts("Couldn't save the default language")).toBeTruthy());
    await waitFor(() => expect(select.disabled).toBe(false));
    expect(select.value).toBe('fr');
  });
});
