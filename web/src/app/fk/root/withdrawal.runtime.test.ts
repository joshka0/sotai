// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { captureSession, signalUnauthorized } from '../session/unauthorized';
import { makeImportJobFixture } from '../../onboarding/importReport/acceptance.steps';
import { makeTrashListFixture } from '../../trash/page/acceptance.steps';
import { deferredResponse, jsonResponse } from '../network.steps';
import { backgroundApiFixtures, signedInFixture } from './acceptance.steps';
import { NavigationRequest } from './location';
import { requestNavigation } from './navigation';
import { startApplication } from './program';

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

test.each(['report', 'trash'] as const)('S3A1-34/39/56/61 auth withdrawal aborts an in-flight %s without crashing or accepting late data', async (feature) => {
  await i18next.changeLanguage('en');
  window.history.replaceState(null, '', feature === 'report' ? '/import/job-a' : '/trash');
  const held = deferredResponse();
  let guest = false;
  let signal: AbortSignal | null | undefined;
  let privateCalls = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input), window.location.origin).pathname;

      if (path === '/api/auth/state') return Promise.resolve(jsonResponse({ ...signedInFixture, user: guest ? null : signedInFixture.user }));

      if (path === '/api/import/jobs/job-a' || path === '/api/trash') {
        privateCalls++;
        signal = init?.signal;

        return held.response;
      }

      return Promise.resolve(jsonResponse(backgroundApiFixtures[path] ?? {}));
    }),
  );
  const wrapper = document.createElement('div');
  const container = document.createElement('div');
  container.id = `withdraw-${feature}`;
  wrapper.append(container);
  document.body.append(wrapper);
  const application = startApplication(container);

  try {
    await waitFor(() => {
      expect(privateCalls).toBe(1);
    });
    guest = true;
    signalUnauthorized(captureSession());
    await screen.findByRole('button', { name: 'Sign in' });
    await waitFor(() => {
      expect(signal?.aborted).toBe(true);
    });
    expect(screen.queryByRole('heading', { name: 'Application Crash' })).toBeNull();
    held.release(jsonResponse(feature === 'report' ? makeImportJobFixture() : makeTrashListFixture()));
    await requestNavigation(NavigationRequest.Push({ url: '/import/job-new', state: null }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
    });
    expect(privateCalls).toBe(1);
    expect(screen.queryByRole('link', { name: 'Welcome' })).toBeNull();
    expect(screen.queryByText('Work plan')).toBeNull();
    await application.dispose();
    await waitFor(() => {
      expect(container.childElementCount).toBe(0);
    });
  } finally {
    await application.dispose();
    wrapper.remove();
  }
});
