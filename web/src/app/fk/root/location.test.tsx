// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { Router } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import { useSsoError } from '../../auth/ssoError';
import { readLocation, writeNavigation, NavigationRequest } from './location';
import { routeFor } from './routes';

const SIGNATURE = 'sig-9d41c0ffee-private';

const signed = `client_id=mcp-client-7f3a&scope=read&state=abc&sig=${SIGNATURE}`;

const at = (url: string) => window.history.replaceState(null, '', url);

afterEach(() => {
  cleanup();
  at('/');
});

test.each([
  ['/oauth/consent', signed],
  ['/trash', 'space=eng&sig=keep-me'],
  ['/s/eng/p/welcome', 'row=a&sig=keep-me'],
  ['/oauth/consent-extra', 'x=1&sig=keep-me'],
  ['/login', 'next=%2F&sig=keep-me'],
])('SC-50 %s keeps its query', (pathname, query) => {
  at(`${pathname}?${query}`);
  expect(readLocation()).toMatchObject({ pathname, search: `?${query}` });
});

test('SC-50 a navigation to the consent address keeps the full address in the bar', () => {
  writeNavigation(NavigationRequest.Push({ url: `/oauth/consent?${signed}`, state: null }));
  expect(window.location.search).toBe(`?${signed}`);
});

test('SC-50 a sign-in error on the consent address shows, and removing it keeps the signed query', () => {
  at(`/oauth/consent?${signed}&error=access_denied`);
  navigator.replace.mockClear();
  render(
    <Router location={readLocation()} navigator={navigator}>
      <Probe />
    </Router>,
  );
  expect(screen.getByText('error:access_denied')).toBeTruthy();
  expect(navigator.replace.mock.calls[0]?.[0]).toMatchObject({ pathname: '/oauth/consent', search: `?${signed}` });
});

const Probe = () => {
  const error = useSsoError();

  return <p>{error ? `error:${error.code}` : 'no error'}</p>;
};

const navigator = { createHref: () => '', go: () => {}, push: () => {}, replace: vi.fn() };

test('SC-50 a sign-in error on another address reaches the React sign-in screen', () => {
  at('/trash?error=access_denied');
  render(
    <Router location={readLocation()} navigator={navigator}>
      <Probe />
    </Router>,
  );
  expect(screen.getByText('error:access_denied')).toBeTruthy();
});
