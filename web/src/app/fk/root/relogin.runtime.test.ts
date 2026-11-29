// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { principalFetch } from '../../principalFetch';
import { captureSession, signalUnauthorized } from '../session/unauthorized';
import { jsonResponse } from '../network.steps';
import { signedInFixture, backgroundApiFixtures } from './acceptance.steps';
import { startApplication } from './program';

test.each(['owner', 'replacement'])('released Foldkit generation can sign in as %s in the same document', async (id) => {
  await i18next.changeLanguage('en');
  window.history.replaceState(null, '', '/trash');
  let user: typeof signedInFixture.user | null = signedInFixture.user;
  const loginHeaders: Headers[] = [];
  const writeHeaders: Headers[] = [];
  vi.stubGlobal('WebSocket', undefined);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input), location.origin).pathname;

      if (path === '/api/auth/state') return jsonResponse({ ...signedInFixture, user });

      if (path === '/api/auth/sign-in/email') {
        loginHeaders.push(new Headers(init?.headers));
        user = { ...signedInFixture.user, id };

        return jsonResponse({ user, token: 'fixture-session' });
      }

      if (path === '/api/regression-write') {
        writeHeaders.push(new Headers(init?.headers));

        return jsonResponse({ ok: true });
      }

      if (path === '/api/trash') return jsonResponse({ items: [], total: 0, spaces: [] });

      if (path === '/api/trash/settings') return jsonResponse({ retentionDays: 30 });

      return jsonResponse(backgroundApiFixtures[path] ?? {});
    }),
  );
  const container = document.createElement('div');
  container.id = 'relogin-regression-root';
  document.body.append(container);
  const application = startApplication(container);

  try {
    await screen.findByRole('heading', { name: 'Trash' });
    await waitFor(() => expect(captureSession()).not.toBeNull());
    const old = captureSession();
    user = null;
    signalUnauthorized(old);
    await expect(principalFetch('/api/regression-write', { method: 'POST' })).rejects.toMatchObject({ name: 'ExpectedPrincipalError' });
    expect(writeHeaders).toHaveLength(0);
    await screen.findByRole('button', { name: 'Sign in' });
    await expect(principalFetch('/api/regression-write', { method: 'POST' })).rejects.toMatchObject({ name: 'ExpectedPrincipalError' });
    fireEvent.change(screen.getByRole('textbox', { name: /email/i }), { target: { value: 'fixture@example.com' } });
    fireEvent.change(screen.getByLabelText(/password/i, { selector: 'input' }), { target: { value: 'fixture-password' } });
    const form = screen.getByRole('button', { name: 'Sign in' }).closest('form');

    if (!form) throw new Error('The login submit button has no form');
    fireEvent.submit(form);
    await waitFor(() => expect(loginHeaders).toHaveLength(1));
    expect(loginHeaders[0].get('x-sotai-expected-principal')).toBe('anonymous');
    await waitFor(() => {
      expect(captureSession()).not.toBeNull();
      expect(captureSession()).not.toEqual(old);
    });
    await principalFetch('/api/regression-write', { method: 'POST' });
    expect(writeHeaders).toHaveLength(1);
    expect(writeHeaders[0].get('x-sotai-expected-principal')).toBe(`user:${id}`);
  } finally {
    await application.dispose();
    container.remove();
    vi.unstubAllGlobals();
    window.history.replaceState(null, '', '/');
  }
});
