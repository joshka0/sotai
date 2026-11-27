// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { answer, GUEST, INVITE, person, startInvite, TOKEN } from './invite.world.steps';

const READ = `GET /api/invite/${TOKEN}`;

const quiet = () => new Promise((resolve) => setTimeout(resolve, 300));

const formShown = () => screen.queryByLabelText('Name') !== null;

// IN-03: the read is made once, without a session, for the token in the route as the browser wrote it.
test('IN-03 the invite is read once per visit for the URL-encoded token of the route, with no credentials', async () => {
  const reads: Array<{ url: string; init?: RequestInit }> = [];

  const world = startInvite(
    {
      'GET /api/invite/a%20b%2Bc': (url, init) => {
        reads.push({ url: url.pathname, init });

        return answer(INVITE);
      },
    },
    'a b+c',
  );

  expect(await screen.findByRole('heading', { level: 1, name: 'Admin invited you' })).toBeTruthy();
  await quiet();
  expect(reads.map((read) => read.url)).toEqual(['/api/invite/a%20b%2Bc']);
  expect(world.count('GET /api/invite/a%20b%2Bc')).toBe(1);
  const headers = new Headers(reads[0]!.init?.headers);
  expect(headers.get('authorization')).toBeNull();
});

// IN-04, IN-05, IN-06: every way the read can fail is the load failed text, never a form, a not found screen or a sign out.
test.each([
  ['a server error', () => answer({ error: 'database down' }, 500)],
  ['a 404', () => answer({ error: 'No such invite' }, 404)],
  ['a 403', () => answer({ error: 'Forbidden' }, 403)],
  ['a 401', () => answer({ error: 'Sign in' }, 401)],
  ['an answer that is not an invite', () => answer({ ok: true })],
  ['an answer with the wrong shape of spaces', () => answer({ valid: true, email: null, invitedBy: 'Admin', spaces: 'all' })],
])('IN-04 %s shows the load failed text with no form and no Continue, and the visitor is not signed out', async (_name, reply) => {
  const world = startInvite({ [READ]: reply });
  expect(await screen.findByText('Could not load the invite.')).toBeTruthy();
  await quiet();
  expect(formShown()).toBe(false);
  expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  expect(screen.queryByText('404')).toBeNull();
  expect(screen.queryByText('Signing out…')).toBeNull();
  expect(world.count(READ)).toBe(1);
  expect(world.count('GET /api/auth/state')).toBe(1);
});

// IN-07: the reason of an invalid invite is its text; a missing or unknown reason reads as not found.
test.each([
  ['expired', 'This invite link has expired.'],
  ['revoked', 'This invite link was revoked.'],
  ['exhausted', 'This invite link has already been used.'],
  ['not_found', "This invite wasn't found."],
  ['something_new', "This invite wasn't found."],
  [undefined, "This invite wasn't found."],
  [null, "This invite wasn't found."],
])('IN-07 an invalid invite with the reason %s shows its text and no form', async (reason, text) => {
  startInvite({ [READ]: () => answer({ valid: false, ...(reason === undefined ? {} : { reason }) }) });
  expect(await screen.findByText(text)).toBeTruthy();
  expect(formShown()).toBe(false);
});

// IN-46: an invalid invite never offers Continue, even to a signed-in visitor.
test('IN-46 an expired invite shows only its reason to a signed-in visitor: no Continue, no Sign out', async () => {
  startInvite({
    'GET /api/auth/state': () => answer({ ...GUEST, user: person('Casey'), memberships: {} }),
    [READ]: () => answer({ valid: false, reason: 'expired' }),
  });
  expect(await screen.findByText('This invite link has expired.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
  expect(screen.queryByText(/already signed in/)).toBeNull();
});

// IN-01: nothing but loading text while the invite is on its way, and no accept request.
test('IN-01 the screen shows the loading text and no form while the invite loads', async () => {
  let release: (response: Response) => void = () => undefined;

  const world = startInvite({
    [READ]: () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      }),
  });

  expect(await screen.findByText('Loading…')).toBeTruthy();
  expect(formShown()).toBe(false);
  expect(world.count(`POST /api/invite/${TOKEN}/accept`)).toBe(0);
  release(answer(INVITE));
  expect(await screen.findByLabelText('Name')).toBeTruthy();
  expect(screen.queryByText('Loading…')).toBeNull();
  await waitFor(() => {
    expect(world.count(READ)).toBe(1);
  });
});
