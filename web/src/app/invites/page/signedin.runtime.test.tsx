// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { answer, GUEST, INVITE, person, startInvite, TOKEN } from './invite.world.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const READ = `GET /api/invite/${TOKEN}`;

const casey = (memberships: Record<string, string> = {}) => ({ ...GUEST, user: person('Casey'), memberships });

const withSpaces = (...slugs: string[]) => answer({ ...INVITE, spaces: slugs.map((space) => ({ space, name: space.toUpperCase(), role: 'editor' })) });

const quiet = () => new Promise((resolve) => setTimeout(resolve, 300));

afterEach(() => {
  localStorage.clear();
});

// IN-40
test('IN-40 a signed-in visitor sees who they are signed in as, that the invite is for a new account, a Sign out, no form and no Continue', async () => {
  startInvite({ 'GET /api/auth/state': () => answer(casey()), [READ]: () => withSpaces('team') });
  expect(await screen.findByText("You're already signed in as Casey.")).toBeTruthy();
  expect(screen.getByText('This invite is for a new account. Sign out to accept it.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  expect(screen.queryByLabelText('Name')).toBeNull();
  expect(screen.queryByLabelText(/^Password/)).toBeNull();
});

// IN-44: Sign out asks the session, not the invite.
test('IN-44 Sign out asks the session to log out once and sends no accept request', async () => {
  let loggedOut = false;

  const world = startInvite({
    'GET /api/auth/state': () => answer(loggedOut ? GUEST : casey()),
    [READ]: () => withSpaces('team'),
    'POST /api/auth/sign-out': () => {
      loggedOut = true;

      return answer({ ok: true });
    },
  });

  await userEvent.setup().click(await screen.findByRole('button', { name: 'Sign out' }));
  expect(await screen.findByLabelText('Name')).toBeTruthy();
  expect(world.count('POST /api/auth/sign-out')).toBe(1);
  expect(world.count(`POST /api/invite/${TOKEN}/accept-existing`)).toBe(0);
  expect(world.count(`POST /api/invite/${TOKEN}/accept`)).toBe(0);
});

// IN-45: the view follows the session, and keeps what was typed.
test('IN-45 a sign in elsewhere while the form is open redraws to the signed-in view', async () => {
  let signedIn = false;
  startInvite({ 'GET /api/auth/state': () => answer(signedIn ? casey() : GUEST) });
  const name = (await screen.findByLabelText('Name')) as HTMLInputElement;
  await userEvent.setup().type(name, 'Ann');
  signedIn = true;
  window.dispatchEvent(new Event('focus'));
  document.dispatchEvent(new Event('visibilitychange'));
  expect(await screen.findByRole('button', { name: 'Sign out' }, { timeout: 8000 })).toBeTruthy();
  expect(screen.queryByLabelText('Name')).toBeNull();
}, 15000);
