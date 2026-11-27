// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { answer, bodyOf, fillForm, GUEST, INVITE, person, settle, startInvite, submitButton, TOKEN } from './invite.world.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const ACCEPT = `POST /api/invite/${TOKEN}/accept`;

const signedIn = (memberships: Record<string, string>) => ({ ...GUEST, user: person('Ann Lee'), memberships });

const quiet = () => new Promise((resolve) => setTimeout(resolve, 300));

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

// IN-30, IN-24, IN-35, IN-36: one request with the cleaned values; then the new person lands on their first space.
test('IN-30 a submit sends one accept with trimmed name and email, the normalized username and the password, then lands on the first space', async () => {
  let accepted = false;
  const sent: Array<Record<string, unknown>> = [];
  localStorage.setItem('sotai:theme', JSON.stringify('dark'));

  const world = startInvite({
    'GET /api/auth/state': () => answer(accepted ? signedIn({ eng: 'editor', ops: 'viewer' }) : GUEST),
    [ACCEPT]: (_url, init) => {
      sent.push(bodyOf(init));
      accepted = true;

      return answer(signedIn({ eng: 'editor', ops: 'viewer' }));
    },
  });

  const user = await fillForm({ name: '  Ann Lee  ', username: '@Ann.Lee', email: ' ann@example.com ', password: 'correct horse battery' });
  const pushed = vi.spyOn(window.history, 'pushState');
  const replaced = vi.spyOn(window.history, 'replaceState');
  await user.keyboard('{Enter}');
  await waitFor(() => {
    expect(window.location.pathname).toBe('/s/eng');
  });
  expect(sent).toEqual([{ name: 'Ann Lee', email: 'ann@example.com', password: 'correct horse battery', username: 'ann.lee' }]);
  expect(world.count(ACCEPT)).toBe(1);
  // IN-35: a replace, so Back does not land on the invite again.
  expect(replaced.mock.calls.some((call) => String(call[2]).startsWith('/s/eng'))).toBe(true);
  expect(pushed.mock.calls.some((call) => String(call[2]).startsWith('/s/eng'))).toBe(false);
  // IN-36: a new account starts on the system theme.
  expect(JSON.parse(localStorage.getItem('sotai:theme') ?? 'null')).toBe('system');
});

test('IN-35 an answer with no memberships lands on the home page', async () => {
  let accepted = false;
  startInvite({
    'GET /api/auth/state': () => answer(accepted ? signedIn({}) : GUEST),
    'GET /api/spaces': () => answer({ spaces: [], firstRun: false }),
    [ACCEPT]: () => {
      accepted = true;

      return answer(signedIn({}));
    },
  });
  await fillForm();
  fireEvent.submit(document.querySelector('form')!);
  await waitFor(() => {
    expect(window.location.pathname).toBe('/');
  });
});

// IN-30: nothing is sent while a value is invalid.
test('IN-30 Enter in a field sends nothing while the password is too short', async () => {
  const world = startInvite({ [ACCEPT]: () => answer(signedIn({})) });
  const user = await fillForm({ password: 'short' });
  await user.keyboard('{Enter}');
  fireEvent.submit(document.querySelector('form')!);
  await quiet();
  expect(world.count(ACCEPT)).toBe(0);
  expect(window.location.pathname).toBe(`/invite/${TOKEN}`);
});

// IN-31: one request while one is pending.
test('IN-31 a second submit while one is pending sends nothing, and the button shows the accepting text and is off', async () => {
  let release: (response: Response) => void = () => undefined;

  const world = startInvite({
    [ACCEPT]: () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      }),
  });

  const user = await fillForm();
  await user.click(submitButton());
  expect(await screen.findByRole('button', { name: 'Accepting…' })).toBeTruthy();
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Accepting…' }).disabled).toBe(true);
  await user.keyboard('{Enter}');
  fireEvent.submit(document.querySelector('form')!);
  await user.click(screen.getByRole('button', { name: 'Accepting…' }));
  await quiet();
  expect(world.count(ACCEPT)).toBe(1);
  release(answer({ error: 'No' }, 409));
  await screen.findByRole('alert');
});

// IN-32, IN-33: a refusal keeps the form as it was, says why, and a retry sends a new request.
test.each([
  [409, 'a user with this email already exists', 'A user with this email already exists.'],
  [400, 'password is too easy to guess', 'The server rejected the request: password is too easy to guess'],
  [403, 'forbidden', null],
  [422, 'unprocessable', null],
  [500, 'boom', null],
])('IN-32 a %s answer shows an alert, keeps every typed value including the password, and the next submit sends again', async (status, error, text) => {
  let reply = answer({ error }, status);
  const sent: Array<Record<string, unknown>> = [];

  const world = startInvite({
    [ACCEPT]: (_url, init) => {
      sent.push(bodyOf(init));

      return reply;
    },
  });

  const user = await fillForm({ name: 'Ann Lee', username: 'ann.lee', email: 'ann@example.com', password: 'correct horse battery' });
  await user.click(submitButton());
  const alert = await screen.findByRole('alert');

  if (text) expect(alert.textContent).toBe(text);
  expect(alert.textContent).not.toBe('');
  expect(window.location.pathname).toBe(`/invite/${TOKEN}`);
  expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('Ann Lee');
  expect(screen.getByLabelText<HTMLInputElement>(/^Username/).value).toBe('ann.lee');
  expect(screen.getByLabelText<HTMLInputElement>('Email').value).toBe('ann@example.com');
  expect(screen.getByLabelText<HTMLInputElement>(/^Password/).value).toBe('correct horse battery');
  await waitFor(() => {
    expect(submitButton().disabled).toBe(false);
  });
  expect(submitButton().textContent).toBe('Accept and sign in');
  reply = answer({ error }, status);
  await user.click(submitButton());
  await waitFor(() => {
    expect(world.count(ACCEPT)).toBe(2);
  });
  expect(sent[1]).toEqual(sent[0]);
});

// IN-34: an answer that names no valid user is not a sign up.
test('IN-34 an answer with no valid user navigates nowhere, leaves the theme alone and keeps the form', async () => {
  localStorage.setItem('sotai:theme', JSON.stringify('dark'));
  const world = startInvite({ [ACCEPT]: () => answer({ ...GUEST, user: { id: 7 } }) });
  const user = await fillForm();
  await user.click(submitButton());
  await waitFor(() => {
    expect(world.count(ACCEPT)).toBe(1);
  });
  await quiet();
  expect(window.location.pathname).toBe(`/invite/${TOKEN}`);
  expect(JSON.parse(localStorage.getItem('sotai:theme') ?? 'null')).toBe('dark');
  expect(screen.getByLabelText('Name')).toBeTruthy();
  expect(screen.getByLabelText<HTMLInputElement>(/^Password/).value).toBe('correct horse battery');
});

// IN-36 and IN-52: a result that arrives after the person left is dropped, error or success.
test('IN-36 a success that arrives after the person left the invite changes neither the address nor the theme', async () => {
  let release: (response: Response) => void = () => undefined;
  localStorage.setItem('sotai:theme', JSON.stringify('dark'));

  const world = startInvite({
    [ACCEPT]: () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      }),
  });

  const user = await fillForm();
  await user.click(submitButton());
  await waitFor(() => {
    expect(world.count(ACCEPT)).toBe(1);
  });
  world.go('/s/eng');
  await waitFor(() => {
    expect(window.location.pathname).toBe('/s/eng');
  });
  release(answer(signedIn({ ops: 'viewer' })));
  await quiet();
  expect(window.location.pathname).toBe('/s/eng');
  expect(JSON.parse(localStorage.getItem('sotai:theme') ?? 'null')).toBe('dark');
});

test('IN-52 an error that arrives after the person left the invite shows nowhere', async () => {
  let release: (response: Response) => void = () => undefined;

  const world = startInvite({
    [ACCEPT]: () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      }),
  });

  const user = await fillForm();
  await user.click(submitButton());
  await waitFor(() => {
    expect(world.count(ACCEPT)).toBe(1);
  });
  world.go('/s/eng');
  await waitFor(() => {
    expect(window.location.pathname).toBe('/s/eng');
  });
  release(answer({ error: 'No' }, 409));
  await quiet();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(window.location.pathname).toBe('/s/eng');
});

// IN-08: a second invite link replaces the first one's answer.
test('IN-08 the invite of the first link, answering late, does not replace the second link', async () => {
  let releaseFirst: (response: Response) => void = () => undefined;

  const world = startInvite(
    {
      'GET /api/invite/first': () =>
        new Promise<Response>((resolve) => {
          releaseFirst = resolve;
        }),
      'GET /api/invite/second': () => answer({ ...INVITE, invitedBy: 'Second admin' }),
    },
    'first',
  );

  await screen.findByText('Loading…');
  world.go('/invite/second');
  expect(await screen.findByRole('heading', { level: 1, name: 'Second admin invited you' })).toBeTruthy();
  releaseFirst(answer({ ...INVITE, invitedBy: 'First admin' }));
  await quiet();
  expect(screen.getByRole('heading', { level: 1, name: 'Second admin invited you' })).toBeTruthy();
  expect(screen.queryByText('First admin invited you')).toBeNull();
});

// A typed value survives a redraw: the input is not rebuilt by a later message.
test('IN-27 the typed password stays in its input while other fields change and the screen redraws', async () => {
  startInvite();
  const user = userEvent.setup();
  const password = (await screen.findByLabelText<HTMLInputElement>(/^Password/));
  await user.type(password, 'correct horse battery');
  await user.type(screen.getByLabelText('Name'), 'Ann');
  await user.type(screen.getByLabelText(/^Username/), '@Ann');
  await settle();
  expect(screen.getByLabelText<HTMLInputElement>(/^Password/).value).toBe('correct horse battery');
  expect(screen.getByLabelText(/^Password/)).toBe(password);
});
