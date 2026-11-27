// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { captureSession, signalUnauthorized } from '../session/unauthorized';
import { deferredResponse, jsonResponse } from '../network.steps';
import { makeImportJobFixture } from '../../onboarding/importReport/acceptance.steps';
import { makeTrashListFixture } from '../../trash/page/acceptance.steps';
import { startApplication } from './program';
import { signedInFixture, backgroundApiFixtures } from './acceptance.steps';
import { requestNavigation } from './navigation';
import { NavigationRequest } from './location';

test('S3A1-33/37/41/43/44/46/56/61 shipped root waits for auth, retires reads across routes and removes private work on withdrawal', async () => {
  await i18next.changeLanguage('en');
  window.history.replaceState(null, '', '/import/job-a?keep=1#heading');
  const auth = deferredResponse();
  const oldJob = deferredResponse();
  const oldTrash = deferredResponse();
  let authCalls = 0;
  let reportCalls = 0;
  let trashCalls = 0;
  let guest = false;
  const reportSignals: (AbortSignal | null | undefined)[] = [];
  const trashSignals: (AbortSignal | null | undefined)[] = [];
  const signedIn = signedInFixture;
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input), window.location.origin).pathname;

      if (path === '/api/auth/state') {
        authCalls++;

        return authCalls === 1 ? auth.response : Promise.resolve(jsonResponse({ ...signedIn, user: guest ? null : signedIn.user }));
      }

      if (path === '/api/import/jobs/job-a') {
        reportSignals.push(init?.signal);
        reportCalls++;

        return reportCalls === 1 ? oldJob.response : Promise.resolve(jsonResponse(makeImportJobFixture()));
      }

      if (path === '/api/trash') {
        trashSignals.push(init?.signal);
        trashCalls++;

        return trashCalls === 1 ? Promise.resolve(jsonResponse(makeTrashListFixture())) : oldTrash.response;
      }

      return Promise.resolve(jsonResponse(backgroundApiFixtures[path] ?? {}));
    }),
  );
  const wrapper = document.createElement('div');
  const container = document.createElement('div');
  container.id = 'root-program-acceptance';
  wrapper.append(container);
  document.body.append(wrapper);
  const application = startApplication(container);

  try {
    await waitFor(() => {
      expect(authCalls).toBe(1);
    });
    expect(reportCalls).toBe(0);
    expect(screen.queryByTestId('import-pages')).toBeNull();
    auth.release(jsonResponse(signedIn));
    await waitFor(() => {
      expect(reportCalls).toBe(1);
    });
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/import/job-a?keep=1#heading');
    await requestNavigation(NavigationRequest.Push({ url: '/trash?space=eng', state: null }));
    await screen.findByText('Work plan');
    await waitFor(() => {
      expect(reportSignals[0]?.aborted).toBe(true);
    });
    oldJob.release(
      jsonResponse(
        makeImportJobFixture({
          report: {
            counts: { imported: 1, skipped: 0, failed: 0, attachments: 0, bytes: 0 },
            imported: [{ id: 'old', title: 'Retired private row', url: '/s/eng/p/old' }],
            failed: [],
            skipped: [],
          },
        }),
      ),
    );
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => {
      expect(trashCalls).toBe(2);
    });
    await requestNavigation(NavigationRequest.Push({ url: '/import/job-a', state: null }));
    await screen.findByRole('link', { name: 'Welcome' });
    await waitFor(() => {
      expect(trashSignals[1]?.aborted).toBe(true);
    });
    expect(screen.queryByText('Retired private row')).toBeNull();
    expect(screen.queryByText('Work plan')).toBeNull();
    const focusCalls = trashCalls;
    window.dispatchEvent(new Event('focus'));
    guest = true;
    signalUnauthorized(captureSession());
    await screen.findByRole('button', { name: 'Sign in' });
    await waitFor(() => {
      expect(screen.queryByTestId('import-pages')).toBeNull();
    });
    oldTrash.release(jsonResponse(makeTrashListFixture()));
    expect(trashCalls).toBe(focusCalls);
    expect(screen.queryByText('Work plan')).toBeNull();
    await application.dispose();
    await waitFor(() => {
      expect(container.childElementCount).toBe(0);
    });
    expect(screen.queryByRole('main')).toBeNull();
  } finally {
    await application.dispose();
    wrapper.remove();
    vi.unstubAllGlobals();
    window.history.replaceState(null, '', '/');
  }
});
