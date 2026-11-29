// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { startApplication } from './program';
import { backgroundApiFixtures, signedInFixture } from './acceptance.steps';
import { makeImportJobFixture } from '../../onboarding/importReport/acceptance.steps';
import { deferredResponse, jsonResponse } from '../network.steps';

test('merged job errors and warnings leave the shipped root before a new principal report can arrive', async () => {
  await i18next.changeLanguage('en');
  window.history.replaceState(null, '', '/import/job-a');
  let next = false;
  let reads = 0;
  const held = deferredResponse();
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      const path = new URL(String(input), location.origin).pathname;

      if (path === '/api/auth/state')
        return Promise.resolve(jsonResponse({ ...signedInFixture, user: { ...signedInFixture.user, id: next ? 'other' : 'owner' } }));

      if (path === '/api/import/jobs/job-a') {
        reads++;

        return reads === 1
          ? Promise.resolve(jsonResponse(makeImportJobFixture({ status: 'error', error: 'Old private error', warnings: ['Old private warning'] })))
          : held.response;
      }

      return Promise.resolve(jsonResponse(backgroundApiFixtures[path] ?? {}));
    }),
  );
  const wrapper = document.createElement('div');
  const root = document.createElement('div');
  root.id = 'merge-report-root';
  wrapper.append(root);
  document.body.append(wrapper);
  const app = startApplication(root);

  try {
    await screen.findByText('The import stopped: Old private error');
    await screen.findByText('Old private warning');
    next = true;
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(reads).toBe(2));
    expect(screen.queryByText('The import stopped: Old private error')).toBeNull();
    expect(screen.queryByText('Old private warning')).toBeNull();
    held.release(jsonResponse(makeImportJobFixture({ warnings: ['Current warning'] })));
    await screen.findByText('Current warning');
    expect(screen.queryByText('Old private warning')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  } finally {
    await app.dispose();
    wrapper.remove();
    vi.unstubAllGlobals();
    window.history.replaceState(null, '', '/');
  }
});
