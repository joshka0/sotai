// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { answer, expectOff, expectOn, field, fillForm, INVITE, settle, startInvite, submitButton, TOKEN } from './invite.world.steps';

const READ = `GET /api/invite/${TOKEN}`;

// IN-20: who invited, and where to, in the invite's own order.
test('IN-20 the heading names the person who invited, and the intro lists each space with its role in order', async () => {
  startInvite({
    [READ]: () =>
      answer({
        ...INVITE,
        invitedBy: 'Sergii',
        spaces: [
          { space: 'team', name: 'Team', role: 'editor' },
          { space: 'docs', name: 'Public docs', role: 'viewer' },
          { space: 'ops', name: 'Ops', role: 'admin' },
        ],
      }),
  });
  expect(await screen.findByRole('heading', { level: 1, name: 'Sergii invited you' })).toBeTruthy();
  expect(screen.getByText('to: «Team» (Editor), «Public docs» (Viewer), «Ops» (Admin)')).toBeTruthy();
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
});

test('IN-20 an invite with no spaces shows no intro line', async () => {
  startInvite();
  await screen.findByRole('heading', { level: 1 });
  expect(screen.queryByText(/^to:/)).toBeNull();
});

// IN-21: the button follows the four rules.
test('IN-21 the button stays off until name, email, an 8 character password and a valid username are all present', async () => {
  startInvite();
  const user = userEvent.setup();
  await user.type(await field('Name'), 'Ann Lee');
  await user.type(screen.getByLabelText('Email'), 'ann@example.com');
  await user.type(screen.getByLabelText(/^Username/), 'ann.lee');
  await user.type(screen.getByLabelText(/^Password/), 'seven77');
  await expectOff();
  await user.type(screen.getByLabelText(/^Password/), '8');
  await expectOn();
  await user.clear(screen.getByLabelText('Name'));
  await user.type(screen.getByLabelText('Name'), '   ');
  await expectOff();
  await user.clear(screen.getByLabelText('Name'));
  await user.type(screen.getByLabelText('Name'), 'Ann');
  await expectOn();
  await user.clear(screen.getByLabelText('Email'));
  await user.type(screen.getByLabelText('Email'), '   ');
  await expectOff();
  await user.clear(screen.getByLabelText('Email'));
  await user.type(screen.getByLabelText('Email'), 'ann@example.com');
  await user.clear(screen.getByLabelText(/^Username/));
  await user.type(screen.getByLabelText(/^Username/), 'a');
  await expectOff();
  await user.clear(screen.getByLabelText(/^Password/));
  await user.type(screen.getByLabelText(/^Username/), 'nn');
  await expectOff();
});

// IN-22 and IN-23, as the React test pinned them.
test('IN-22 a leading "@" is valid when the rest is, a bare "@" and one letter are not, and "@ab" is', async () => {
  startInvite();
  await fillForm({ username: 'x' });
  const username = screen.getByLabelText(/^Username/);
  await expectOff();
  fireEvent.input(username, { target: { value: '@' } });
  await expectOff();
  fireEvent.input(username, { target: { value: 'a' } });
  await expectOff();
  fireEvent.input(username, { target: { value: '@ab' } });
  await expectOn();
  fireEvent.input(username, { target: { value: '@@Ivan.K' } });
  await expectOn();
});

test('IN-23 the will be saved as hint shows only when the normalized username differs from what was typed', async () => {
  startInvite();
  await field('Name');
  const username = screen.getByLabelText(/^Username/);
  fireEvent.input(username, { target: { value: 'ivan.k' } });
  await settle();
  expect(screen.queryByText(/Will be saved as/)).toBeNull();
  fireEvent.input(username, { target: { value: '@Ivan.K' } });
  expect(await screen.findByText('Will be saved as @ivan.k')).toBeTruthy();
  fireEvent.input(username, { target: { value: 'ivan.k' } });
  await waitFor(() => {
    expect(screen.queryByText(/Will be saved as/)).toBeNull();
  });
});

// IN-24, IN-28: the field limits and the browser hints that password managers read.
test('IN-24 and IN-28 the fields carry their length limit, input types and autocomplete hints', async () => {
  startInvite();
  const name = await field('Name');
  expect(name.getAttribute('autocomplete')).toBe('name');
  expect(screen.getByLabelText(/^Username/).getAttribute('maxlength')).toBe('40');
  const email = screen.getByLabelText('Email');
  expect(email.getAttribute('type')).toBe('email');
  expect(email.getAttribute('autocomplete')).toBe('email');
  const password = screen.getByLabelText(/^Password/);
  expect(password.getAttribute('type')).toBe('password');
  expect(password.getAttribute('autocomplete')).toBe('new-password');
});

// IN-25: a pinned address is shown, not editable, and is what the server gets.
test('IN-25 an invite that pins an email shows it in a field that is off, with the hint, and sends it', async () => {
  let sent: Record<string, unknown> = {};
  startInvite({
    [READ]: () => answer({ ...INVITE, email: 'pinned@example.com' }),
    [`POST /api/invite/${TOKEN}/accept`]: (_url, init) => {
      sent = JSON.parse(String(init?.body)) as Record<string, unknown>;

      return answer({ error: 'stop here' }, 400);
    },
  });
  const email = await field('Email');
  expect(email.value).toBe('pinned@example.com');
  expect(email.disabled).toBe(true);
  expect(email.getAttribute('title')).toBe('This email is pinned to the invite');
  await fillForm();
  userEvent.setup();
  fireEvent.click(submitButton());
  await screen.findByRole('alert');
  expect(sent.email).toBe('pinned@example.com');
});

test('IN-25 an invite with no pinned email lets the person type one', async () => {
  startInvite();
  const email = await field('Email');
  expect(email.disabled).toBe(false);
  expect(email.value).toBe('');
});

// IN-26: the name field has the focus when the form appears.
test('IN-26 the name field takes the focus when the form appears', async () => {
  startInvite();
  const name = await field('Name');
  await screen.findByRole('button', { name: 'Accept and sign in' });
  expect(document.activeElement).toBe(name);
});
