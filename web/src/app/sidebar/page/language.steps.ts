import { fireEvent, screen, within } from '@testing-library/react';
import type { AuthState } from '@shared/contracts';
import { signedInFixture } from '../../fk/root/acceptance.steps';
import { jsonResponse } from '../../fk/network.steps';
import type { Handler } from '../../spaceHome/page/world.steps';

/** What the fake server knows about the signed-in person and the instance. `lang` is the account's saved choice. */
export interface Account {
  isAdmin: boolean;
  lang?: string;
  instanceLanguage?: string;
  assistantAnalytics?: boolean;
}

/** The server side of language settings: the session state, the profile write and the default-language write. */
export function languageServer(account: Account) {
  const profileWrites: Array<{ lang?: string }> = [];
  const defaultWrites: Array<{ lang: string | null }> = [];

  const user = () => ({
    ...signedInFixture.user,
    name: 'Casey Admin',
    isAdmin: account.isAdmin,
    ...(account.lang ? { lang: account.lang } : { lang: undefined }),
  });

  const state = (): AuthState =>
    ({
      ...signedInFixture,
      user: user(),
      memberships: { eng: 'editor' },
      ...(account.instanceLanguage ? { instanceLanguage: account.instanceLanguage } : {}),
    }) as AuthState;

  let reads = 0;
  let hold = false;
  let answerHeld: (overrides: { name: string }) => void = () => {};

  const handlers: Record<string, Handler> = {
    'GET /api/auth/state': () => {
      reads++;

      if (!hold) return jsonResponse(state());
      hold = false;
      // A read that waits answers with what the server knew when it started.
      const known = state();

      return new Promise<Response>((resolve) => {
        answerHeld = ({ name }) => resolve(jsonResponse({ ...known, user: { ...known.user, name } }));
      });
    },
    'PATCH /api/me/preferences': (_url, init) => {
      const body = JSON.parse(String(init?.body)) as { lang?: string };
      profileWrites.push(body);

      if (body.lang) account.lang = body.lang;

      return jsonResponse(user());
    },
    'PUT /api/admin/instance-language': (_url, init) => {
      const body = JSON.parse(String(init?.body)) as { lang: string | null };
      defaultWrites.push(body);

      if (body.lang) account.instanceLanguage = body.lang;
      else delete account.instanceLanguage;

      return jsonResponse(body);
    },
    ...(account.assistantAnalytics ? { 'GET /api/admin/assistant/access': () => jsonResponse({ scope: 'spaces', spaces: ['eng'] }) } : {}),
  };

  return {
    handlers,
    profileWrites,
    defaultWrites,
    reads: () => reads,
    /** The next session read waits. `answerHeld` lets it go with the state it saw at its start, under a new display name. */
    holdNextRead: () => {
      hold = true;
    },
    answerHeld: (name: string) => answerHeld({ name }),
  };
}

export const userMenuTrigger = (name = 'User menu') => screen.findByRole('button', { name });

/** Opens the user menu and returns the labels of its items, top to bottom. */
export async function openUserMenu(name = 'User menu'): Promise<string[]> {
  fireEvent.click(await userMenuTrigger(name));
  const menu = await screen.findByRole('menu', { name });

  return within(menu)
    .getAllByRole('menuitem')
    .map((item) => item.textContent ?? '');
}

/** Opens Settings from the user menu and returns its language group. */
export async function openSettings(labels = { menu: 'User menu', item: 'Settings', group: 'Language' }) {
  await openUserMenu(labels.menu);
  fireEvent.click(await screen.findByRole('menuitem', { name: labels.item }));

  return screen.findByRole('group', { name: labels.group });
}

/** The names of the language buttons, in the order they are drawn. */
export const languageNames = (group: HTMLElement): string[] =>
  within(group)
    .getAllByRole('button')
    .map((button) => button.textContent ?? '');

export const pressed = (group: HTMLElement): string[] =>
  within(group)
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-pressed') === 'true')
    .map((button) => button.textContent ?? '');

/**
 * The language download as the network behaves: it finishes at once, waits until `finish`, or fails. It stands in for
 * the chunk request that `loadLanguage` makes; the bundles themselves are the real ones.
 */
export function downloads() {
  const held = new Map<string, Array<() => void>>();
  const holding = new Set<string>();
  const broken = new Set<string>();

  return {
    before: (language: string): Promise<void> => {
      if (broken.has(language)) return Promise.reject(new Error(`the ${language} chunk is lost`));

      if (!holding.has(language)) return Promise.resolve();

      return new Promise<void>((go) => held.set(language, [...(held.get(language) ?? []), go]));
    },
    hold: (language: string) => {
      holding.add(language);
    },
    finish: (language: string) => {
      holding.delete(language);

      for (const go of held.get(language) ?? []) go();
      held.delete(language);
    },
    breakFor: (language: string) => {
      broken.add(language);
    },
    mend: (language: string) => {
      broken.delete(language);
    },
    waiting: (language: string) => held.get(language)?.length ?? 0,
  };
}
