// @vitest-environment jsdom
// SS-100 to SS-103 (docs/foldkit/screens-failures-2.md): the language picker of the native Settings dialog, in the real root.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import i18next from 'i18next';
import { uiLanguageSchema } from '@shared/uiLanguage';
import { LANG_STORAGE_KEY } from '../../../i18n';
import { installDialogShim } from '../../folder/page/runtime.steps';
import { useWorld } from '../../spaceHome/page/world.steps';
import { downloads, languageNames, languageServer, openSettings, pressed } from './language.steps';
import swedishApp from '../../i18n/sv.json';
import swedishGeneral from '../../i18n/general/sv.json';

const net = vi.hoisted(() => ({ before: async (_language: string): Promise<void> => {} }));

// Only the chunk download is replaced; the bundles that follow it are the shipped ones.
vi.mock('../../../i18n/load', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../i18n/load')>();

  return {
    ...real,
    loadLanguage: async (language: Parameters<typeof real.loadLanguage>[0]) => {
      await net.before(language);

      return real.loadLanguage(language);
    },
  };
});

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const start = useWorld();

let network = downloads();

beforeEach(() => {
  installDialogShim();
  network = downloads();
  net.before = network.before;
});

afterEach(async () => {
  net.before = async () => {};

  await i18next.changeLanguage('en');
});

const boot = (account: Parameters<typeof languageServer>[0] = { isAdmin: false }) => {
  const server = languageServer(account);

  return { server, world: start({ handlers: server.handlers }) };
};

/** An account in Swedish, a language the app downloads on demand; its labels come from the Swedish bundle. */
const swedish = { menu: swedishApp.auth.userMenu.label, item: swedishApp.auth.userMenu.settings, group: swedishApp.settings.language.label };

const toastCount = (text: string) => screen.queryAllByText(text).length;

const choose = (group: HTMLElement, name: string) => fireEvent.click(within(group).getByRole('button', { name }));

test('SS-100 the picker offers every language of the schema by its own name, English first', async () => {
  boot();
  const names = languageNames(await openSettings());
  expect(names[0]).toBe('English');
  expect(names).toHaveLength(uiLanguageSchema.options.length);
  expect([...names].sort()).toEqual(
    ['Deutsch', 'Eesti', 'English', 'Español', 'Français', 'Italiano', 'Português', 'Svenska', 'Русский', '日本語', '中文'].sort(),
  );
});

test('SS-100 the picker marks the language the account uses', async () => {
  boot({ isAdmin: false, lang: 'sv' });
  expect(pressed(await openSettings(swedish))).toEqual(['Svenska']);
});

test('SS-101 a language that is still downloading changes nothing; when it lands the shell draws once, all in German, and the choice is saved', async () => {
  const { server } = boot();
  const group = await openSettings();
  const trigger = document.getElementById('sidebar-user-menu-trigger');
  network.hold('de');
  // Every state the trigger and the language group pass through: no state may mix the two languages.
  const states: string[] = [];

  const watcher = new MutationObserver(() => {
    const label = document.getElementById('sidebar-user-menu-trigger')?.getAttribute('aria-label');
    const groups = [...document.querySelectorAll('[role="group"]')].map((element) => element.getAttribute('aria-label'));
    states.push(`${label}|${groups.includes('Sprache') ? 'Sprache' : groups.includes('Language') ? 'Language' : '-'}`);
  });

  watcher.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-label'] });
  choose(group, 'Deutsch');
  await waitFor(() => expect(network.waiting('de')).toBe(1));
  expect(trigger?.getAttribute('aria-label')).toBe('User menu');
  expect(pressed(group)).toEqual(['English']);
  expect(server.profileWrites).toEqual([]);
  expect(localStorage.getItem(LANG_STORAGE_KEY)).toBeNull();

  await act(async () => {
    network.finish('de');
  });
  await waitFor(() => expect(document.getElementById('sidebar-user-menu-trigger')?.getAttribute('aria-label')).toBe('Benutzermenü'));
  watcher.disconnect();
  expect(await screen.findByRole('group', { name: 'Sprache' })).toBeTruthy();
  expect(pressed(await screen.findByRole('group', { name: 'Sprache' }))).toEqual(['Deutsch']);
  expect(await screen.findByText('Persönliche Einstellungen')).toBeTruthy();
  expect([...new Set(states)]).toEqual(['User menu|Language', 'Benutzermenü|Sprache']);
  await waitFor(() => expect(server.profileWrites).toEqual([{ lang: 'de' }]));
  expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe('de');
});

test('SS-101 a later choice made during a download wins, and the older one saves nothing', async () => {
  const { server } = boot();
  const group = await openSettings();
  network.hold('de');
  choose(group, 'Deutsch');
  await waitFor(() => expect(network.waiting('de')).toBe(1));
  choose(group, 'Français');
  await waitFor(() => expect(document.getElementById('sidebar-user-menu-trigger')?.getAttribute('aria-label')).toBe('Menu utilisateur'));
  await waitFor(() => expect(server.profileWrites).toEqual([{ lang: 'fr' }]));
  await act(async () => {
    network.finish('de');
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(document.getElementById('sidebar-user-menu-trigger')?.getAttribute('aria-label')).toBe('Menu utilisateur');
  expect(i18next.language).toBe('fr');
  expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe('fr');
  expect(server.profileWrites).toEqual([{ lang: 'fr' }]);
});

test('SS-102 a failed download shows the toast once in the old language, saves nothing, and the next click tries again', async () => {
  const { server } = boot({ isAdmin: false, lang: 'sv' });
  const group = await openSettings(swedish);
  await waitFor(() => expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe('sv'));
  network.breakFor('de');
  choose(group, 'Deutsch');
  const failed = swedishGeneral.settings.language.loadFailed;
  expect(await screen.findByText(failed)).toBeTruthy();
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(toastCount(failed)).toBe(1);
  expect(screen.queryByText(/Die Sprache konnte nicht geladen werden|The language did not load/)).toBeNull();
  expect(document.getElementById('sidebar-user-menu-trigger')?.getAttribute('aria-label')).toBe(swedish.menu);
  expect(pressed(group)).toEqual(['Svenska']);
  expect(i18next.language).toBe('sv');
  expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe('sv');
  expect(server.profileWrites).toEqual([]);

  network.mend('de');
  choose(group, 'Deutsch');
  await waitFor(() => expect(document.getElementById('sidebar-user-menu-trigger')?.getAttribute('aria-label')).toBe('Benutzermenü'));
  await waitFor(() => expect(server.profileWrites).toEqual([{ lang: 'de' }]));
});

test('SS-103 a session read that started before the choice cannot undo it when it answers late', async () => {
  const { server, world } = boot();
  const group = await openSettings();
  server.holdNextRead();
  const before = server.reads();
  window.dispatchEvent(new Event('focus'));
  await waitFor(() => expect(server.reads()).toBe(before + 1));
  choose(group, 'Deutsch');
  await waitFor(() => expect(server.profileWrites).toEqual([{ lang: 'de' }]));
  await waitFor(() => expect(document.getElementById('sidebar-user-menu-trigger')?.getAttribute('aria-label')).toBe('Benutzermenü'));
  // The late read still names the account without a language. Its new display name shows that the shell took it in.
  await act(async () => {
    server.answerHeld('Casey Late');
  });
  expect(await screen.findByText('Casey Late')).toBeTruthy();
  expect(document.getElementById('sidebar-user-menu-trigger')?.getAttribute('aria-label')).toBe('Benutzermenü');
  expect(i18next.language).toBe('de');
  expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe('de');
  expect(world.count('GET /api/auth/state')).toBeGreaterThan(1);
});
