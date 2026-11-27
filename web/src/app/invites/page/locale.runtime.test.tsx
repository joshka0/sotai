// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { answer, GUEST, person, startInvite, TOKEN } from './invite.world.steps';
import { loadLanguage } from '../../../i18n/load';

afterEach(async () => { await i18next.changeLanguage('en'); });

// IN-09: a language change redraws the screen in place, with no reload and no new request.
test('IN-09 a language change redraws the form in the new language, keeps what was typed, and asks the server for nothing', async () => {
  const world = startInvite();
  const name = await screen.findByLabelText('Name') as HTMLInputElement;
  await userEvent.setup().type(name, 'Ann');
  await loadLanguage('de');
  await i18next.changeLanguage('de');
  const de = (key: string, values?: Record<string, unknown>) => String(i18next.getFixedT('de', 'app')(key, values));
  expect(await screen.findByRole('heading', { level: 1, name: de('invites.accept.title', { name: 'Admin' }) })).toBeTruthy();
  expect(screen.getByRole('button', { name: de('invites.accept.submit') })).toBeTruthy();
  expect((screen.getByLabelText(de('auth.name')) as HTMLInputElement).value).toBe('Ann');
  expect(world.count(`GET /api/invite/${TOKEN}`)).toBe(1);
});

// IN-02, IN-44: while the sign out runs the screen says so and shows nothing else.
test('IN-02 while Sign out runs the screen shows only the signing out text', async () => {
  let release: (response: Response) => void = () => undefined;
  startInvite({
    'GET /api/auth/state': () => answer({ ...GUEST, user: person('Casey'), memberships: {} }),
    'POST /api/auth/sign-out': () => new Promise<Response>(resolve => { release = resolve; }),
  });
  await userEvent.setup().click(await screen.findByRole('button', { name: 'Sign out' }));
  expect(await screen.findByText('Signing out…')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  expect(screen.queryByLabelText('Name')).toBeNull();
  release(answer({ ok: true }));
  await waitFor(() => { expect(screen.queryByText('Signing out…')).toBeNull(); });
});

test('IN-01 a signed-out visitor gets no accept request while the session is still being checked', async () => {
  let release: (response: Response) => void = () => undefined;
  const world = startInvite({ 'GET /api/auth/state': () => new Promise<Response>(resolve => { release = resolve; }) });
  expect(await screen.findByText('Loading…')).toBeTruthy();
  expect(screen.queryByLabelText('Name')).toBeNull();
  release(answer(GUEST));
  expect(await screen.findByLabelText('Name')).toBeTruthy();
  expect(world.count(`POST /api/invite/${TOKEN}/accept`)).toBe(0);
});
