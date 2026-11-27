import { screen, waitFor } from '@testing-library/react';
import { expect } from 'vitest';
import userEvent from '@testing-library/user-event';
import { jsonResponse } from '../../fk/network.steps';
import { useWorld, type World } from '../../spaceHome/page/world.steps';

/** The invite screen on the shipped root application and a fake server. Only `fetch` is stubbed. */
export const start = useWorld();

export const TOKEN = 'tok123';

export const GUEST = { user: null, memberships: {}, signIn: { microsoft: false, bootstrap: false } };

export const person = (name: string) => ({ id: 'u-1', name, email: 'ann@example.com', isAdmin: false, lang: 'en', createdAt: '2026-08-20T10:00:00.000Z' });

export const INVITE = { valid: true, email: null, spaces: [], invitedBy: 'Admin' };

export const answer = (body: unknown, status = 200) => jsonResponse(body, status);

type Handlers = NonNullable<World['handlers']>;

/** A guest on `/invite/<token>`. `handlers` replace the default answers. */
export function startInvite(handlers: Handlers = {}, token = TOKEN) {
  return start({ at: `/invite/${encodeURIComponent(token)}`, handlers: {
    'GET /api/auth/state': () => answer(GUEST),
    [`GET /api/invite/${encodeURIComponent(token)}`]: () => answer(INVITE),
    ...handlers,
  } });
}

export const field = (label: RegExp | string) => screen.findByLabelText(label) as Promise<HTMLInputElement>;

export const submitButton = () => screen.getByRole('button', { name: /^(Accept and sign in|Accepting…)$/ }) as HTMLButtonElement;

/** Types every required value; `password` stays in its input. */
export async function fillForm(values: { name?: string; username?: string; email?: string; password?: string } = {}) {
  const user = userEvent.setup();
  const name = await field('Name');
  await user.type(name, values.name ?? 'Ann Lee');
  await user.type(screen.getByLabelText(/^Username/), values.username ?? 'ann.lee');
  const email = screen.getByLabelText('Email') as HTMLInputElement;

  if (!email.disabled) await user.type(email, values.email ?? 'ann@example.com');
  await user.type(screen.getByLabelText(/^Password/), values.password ?? 'correct horse battery');

  return user;
}

/** The JSON of every request a handler saw: `fetch` bodies, parsed. */
export const bodyOf = (init?: RequestInit): Record<string, unknown> => JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;

/** Lets the screen draw what the last input caused: the runtime redraws after the message, not inside the event. */
export const settle = () => new Promise<void>(resolve => { setTimeout(resolve, 80); });

export const expectOff = async () => { await settle(); expect(submitButton().disabled).toBe(true); };

export const expectOn = () => waitFor(() => { expect(submitButton().disabled).toBe(false); });
