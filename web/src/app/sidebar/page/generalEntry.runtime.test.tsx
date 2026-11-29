// @vitest-environment jsdom
// SS-104 and SS-105 (docs/foldkit/screens-failures-2.md): the General entry of the native user menu and the page it opens.
import { afterEach, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { LANG_STORAGE_KEY } from '../../../i18n';
import { useWorld } from '../../spaceHome/page/world.steps';
import { languageServer, openUserMenu, userMenuTrigger, type Account } from './language.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const start = useWorld();

afterEach(async () => { await i18next.changeLanguage('en'); });

const boot = (account: Account, at = '/s/eng') => {
  const server = languageServer(account);

  return { server, world: start({ handlers: server.handlers, at }) };
};

const picker = () => screen.findByLabelText('Default language for people who have not chosen one') as Promise<HTMLSelectElement>;

test('SS-104 an instance admin sees General right after Activity, and it opens /admin/general', async () => {
  boot({ isAdmin: true });
  const items = await openUserMenu();
  expect(items.indexOf('General')).toBe(items.indexOf(String(i18next.t('activity.title', { ns: 'app' }))) + 1);
  expect(items.indexOf('General')).toBeGreaterThan(items.indexOf('Spaces'));
  fireEvent.click(screen.getByRole('menuitem', { name: 'General' }));
  await waitFor(() => expect(location.pathname).toBe('/admin/general'));
  expect((await picker()).tagName).toBe('SELECT');
  expect(screen.queryByRole('menu')).toBeNull();
});

test('SS-104 a person who is not an admin never sees General, even with access to the analytics', async () => {
  boot({ isAdmin: false, assistantAnalytics: true });
  await userMenuTrigger();
  fireEvent.click(await screen.findByRole('button', { name: 'User menu' }));
  // The analytics item proves that the menu had its late entries when it was read.
  await waitFor(() => expect(screen.getByRole('menu').textContent).toContain('Assistant analytics'));
  expect(screen.queryByRole('menuitem', { name: 'General' })).toBeNull();
  expect(screen.queryByRole('menuitem', { name: 'Allgemein' })).toBeNull();
});

test('SS-104 a person who is not an admin at /admin/general sees the no-access text and no setting', async () => {
  boot({ isAdmin: false }, '/admin/general');
  expect(await screen.findByText("You don't have access to this page.")).toBeTruthy();
  expect(screen.queryByLabelText(/Default language/)).toBeNull();
});

test('SS-105 saving the default reads the session again; a person with no saved language follows it', async () => {
  const { server } = boot({ isAdmin: true }, '/admin/general');
  const select = await picker();
  await waitFor(() => expect(select.disabled).toBe(false));
  const before = server.reads();
  fireEvent.change(select, { target: { value: 'de' } });
  await waitFor(() => expect(server.defaultWrites).toEqual([{ lang: 'de' }]));
  await waitFor(() => expect(server.reads()).toBeGreaterThan(before));
  expect(await screen.findByRole('heading', { name: 'Allgemein' })).toBeTruthy();
  await waitFor(() => expect(document.title).toContain('Allgemein'));
  expect(i18next.language).toBe('de');
  // The default is not stored as the person's own choice, so a later change of it still reaches them.
  expect(localStorage.getItem(LANG_STORAGE_KEY)).toBeNull();
  expect(server.profileWrites).toEqual([]);
});

test('SS-105 a person with a saved language keeps it when the default changes', async () => {
  const { server } = boot({ isAdmin: true, lang: 'en' }, '/admin/general');
  const select = await picker();
  await waitFor(() => expect(select.disabled).toBe(false));
  fireEvent.change(select, { target: { value: 'de' } });
  await waitFor(() => expect(server.defaultWrites).toEqual([{ lang: 'de' }]));
  // The state with the new default has been read when the select shows it.
  await waitFor(() => expect((screen.getByLabelText('Default language for people who have not chosen one') as HTMLSelectElement).value).toBe('de'));
  expect(screen.getByRole('heading', { name: 'General' })).toBeTruthy();
  await waitFor(() => expect(document.title).toContain('General'));
  expect(i18next.language).toBe('en');
});
