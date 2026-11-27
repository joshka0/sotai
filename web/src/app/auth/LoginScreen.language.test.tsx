// @vitest-environment jsdom
/**
 * Before any session exists the sign-in screen has no profile to read a language from. Under an instance default of
 * German, with nothing saved on the device and a browser that asks for Russian, it renders in German, from the boot read.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import { initI18n } from '../../i18n';
import { startApplication } from '../fk/root/program';

const applications: Array<{ application: ReturnType<typeof startApplication>; host: HTMLElement }> = [];

afterEach(async () => {
  await Promise.all(applications.splice(0).map(({ application, host }) => application.dispose().finally(() => host.remove())));
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

it('the root renders the sign-in screen in the instance default language when nothing is saved and the browser language differs', async () => {
  localStorage.clear();
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['ru-RU']);
  const state = { user: null, memberships: {}, signIn: { microsoft: false, bootstrap: false }, instanceLanguage: 'de' };
  vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(url === '/api/auth/state' ? state : {}), { status: 200, headers: { 'content-type': 'application/json' } })));

  await initI18n();
  const host = document.createElement('div'); host.id = 'login-language-root'; document.body.append(host);
  window.history.replaceState(null, '', '/');
  applications.push({ application: startApplication(host), host });

  expect(await screen.findByText('Melden Sie sich an, um fortzufahren.')).toBeTruthy();
  expect(screen.queryByText('Sign in to continue.')).toBeNull();
  expect(localStorage.getItem('sotai:lang')).toBeNull();
});
