// @vitest-environment jsdom
// The Shared links screen in the shipped root on a fake server: the route, the way in from the user menu and the personal
// settings, the document title, the back arrow and the revoke and copy flows as a person sees them.
import { afterEach, expect, test, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { productName } from '../../../theme';
import { deferredResponse, jsonResponse } from '../../fk/network.steps';
import { installDialogShim } from '../../folder/page/runtime.steps';
import { openUserMenu } from '../../sidebar/page/language.steps';
import { useWorld } from '../../spaceHome/page/world.steps';
import { handbookLink, roadmapLink } from './acceptance.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const LIST = 'GET /api/me/share-links';

const start = useWorld();

afterEach(() => { Reflect.deleteProperty(navigator, 'clipboard'); });

const rows = () => screen.getAllByRole('listitem');

const rowOf = (title: string) => within(screen.getByRole('link', { name: title }).closest('li') as HTMLElement);

const heading = () => screen.findByRole('heading', { name: 'Shared links', level: 1 });

const answering = (...links: object[]) => ({ [LIST]: () => jsonResponse({ shares: links }) });

test('SL-40 /shared-links lists the links, titles the document and the back arrow leaves for /', async () => {
  start({ at: '/shared-links', handlers: answering(roadmapLink, handbookLink) });
  await heading();
  expect(document.title).toBe(`Shared links · ${productName()}`);
  expect(rows().map(row => within(row).getByRole('link').textContent)).toEqual(['Quarterly roadmap', 'Team handbook']);
  const back = screen.getByRole('link', { name: 'Back' });
  expect(back.getAttribute('href')).toBe('/');
  const pushed = vi.spyOn(window.history, 'pushState');
  fireEvent.click(back);
  await waitFor(() => { expect(screen.queryByRole('heading', { name: 'Shared links' })).toBeNull(); });
  expect(pushed.mock.calls.map(call => String(call[2]))).toEqual(['/']);
  pushed.mockRestore();
});

test('SL-41 the user menu has Shared links right after Settings, and it opens /shared-links', async () => {
  start({ at: '/s/eng', handlers: answering(roadmapLink) });
  const items = await openUserMenu();
  expect(items.indexOf('Shared links')).toBe(items.indexOf('Settings') + 1);
  expect(items.indexOf('Settings')).toBeGreaterThanOrEqual(0);
  fireEvent.click(screen.getByRole('menuitem', { name: 'Shared links' }));
  await heading();
  expect(location.pathname).toBe('/shared-links');
  expect(await screen.findByRole('link', { name: 'Quarterly roadmap' })).toBeTruthy();
  expect(screen.queryByRole('menu')).toBeNull();
});

test('SL-42 the Shared links row of the personal settings closes the dialog and opens the screen', async () => {
  installDialogShim();
  start({ at: '/s/eng', handlers: answering(handbookLink) });
  await openUserMenu();
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Settings' }));
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Shared links' }));
  await heading();
  expect(location.pathname).toBe('/shared-links');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(await screen.findByRole('link', { name: 'Team handbook' })).toBeTruthy();
});

test.each([403, 500])('SL-43 a %i answer shows the load-failed text and no rows', async status => {
  start({ at: '/shared-links', handlers: { [LIST]: () => jsonResponse({ error: 'refused by the server' }, status) } });
  expect(await screen.findByText('Could not load the shared links.')).toBeTruthy();
  expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  expect(screen.queryByText('No shared links')).toBeNull();
});

test('SL-44 loading shows its text until the answer lands, and an empty answer shows the empty text', async () => {
  const held = deferredResponse();
  start({ at: '/shared-links', handlers: { [LIST]: () => held.response } });
  expect(await screen.findByText('Loading…')).toBeTruthy();
  held.release(jsonResponse({ shares: [] }));
  expect(await screen.findByText('No shared links')).toBeTruthy();
  expect(screen.queryByText('Loading…')).toBeNull();
});

test('SL-45 Copy puts the plain address on the clipboard and shows Link copied; a missing clipboard shows the failure toast', async () => {
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  start({ at: '/shared-links', handlers: answering(roadmapLink, handbookLink) });
  await screen.findByRole('link', { name: 'Team handbook' });
  fireEvent.click(rowOf('Team handbook').getByRole('button', { name: 'Copy link' }));
  expect(await screen.findByText('Link copied')).toBeTruthy();
  expect(writeText).toHaveBeenCalledExactlyOnceWith(handbookLink.url);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
  fireEvent.click(rowOf('Quarterly roadmap').getByRole('button', { name: 'Copy link' }));
  expect(await screen.findByText('Could not copy — copy the link manually')).toBeTruthy();
});

test('SL-46 a link that no longer works shows Not working beside working ones, and still offers Copy and Revoke', async () => {
  start({ at: '/shared-links', handlers: answering(roadmapLink, handbookLink) });
  await screen.findByRole('link', { name: 'Team handbook' });
  expect(screen.getAllByText('Not working')).toHaveLength(1);
  expect(rowOf('Team handbook').getByText('Not working')).toBeTruthy();
  expect(rowOf('Quarterly roadmap').queryByText('Not working')).toBeNull();

  for (const title of ['Team handbook', 'Quarterly roadmap']) {
    expect(rowOf(title).getByRole('button', { name: 'Copy link' }).hasAttribute('disabled')).toBe(false);
    expect(rowOf(title).getByRole('button', { name: 'Revoke link' }).hasAttribute('disabled')).toBe(false);
  }
});

test('SL-47 asking to revoke puts keyboard focus on Cancel of the inline question', async () => {
  start({ at: '/shared-links', handlers: answering(roadmapLink, handbookLink) });
  await screen.findByRole('link', { name: 'Quarterly roadmap' });
  fireEvent.click(rowOf('Quarterly roadmap').getByRole('button', { name: 'Revoke link' }));
  const question = await screen.findByRole('alertdialog', { name: 'Revoke this link?' });
  await waitFor(() => { expect(document.activeElement).toBe(within(question).getByRole('button', { name: 'Cancel' })); }, { timeout: 3000 });
});

test('SL-47 Cancel sends nothing, Confirm sends one DELETE and locks the buttons until the row is gone', async () => {
  const held = deferredResponse();
  const world = start({ at: '/shared-links', handlers: { ...answering(roadmapLink, handbookLink), [`DELETE /api/share-links/${roadmapLink.id}`]: () => held.response } });
  await screen.findByRole('link', { name: 'Quarterly roadmap' });
  fireEvent.click(rowOf('Quarterly roadmap').getByRole('button', { name: 'Revoke link' }));
  fireEvent.click(within(await screen.findByRole('alertdialog', { name: 'Revoke this link?' })).getByRole('button', { name: 'Cancel' }));
  await waitFor(() => { expect(screen.queryByRole('alertdialog')).toBeNull(); });
  expect(world.log.filter(entry => entry.startsWith('DELETE'))).toEqual([]);

  fireEvent.click(rowOf('Quarterly roadmap').getByRole('button', { name: 'Revoke link' }));
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Revoke' }));
  await waitFor(() => { expect(world.count(`DELETE /api/share-links/${roadmapLink.id}`)).toBe(1); });
  const open = within(screen.getByRole('alertdialog'));
  await waitFor(() => { expect(open.getByRole('button', { name: 'Cancel' }).hasAttribute('disabled')).toBe(true); });
  expect(open.getByRole('button', { name: 'Revoke' }).hasAttribute('disabled')).toBe(true);
  expect(screen.getAllByRole('button', { name: 'Revoke link' }).every(button => button.hasAttribute('disabled'))).toBe(true);
  held.release(jsonResponse({ ok: true }));
  await waitFor(() => { expect(screen.queryByRole('link', { name: 'Quarterly roadmap' })).toBeNull(); });
  expect(screen.getByRole('link', { name: 'Team handbook' })).toBeTruthy();
  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(world.count(`DELETE /api/share-links/${roadmapLink.id}`)).toBe(1);
});

test('SL-48 a refused revoke shows a toast and keeps the row and the question; the retry works and the last row ends in the empty state', async () => {
  let attempts = 0;

  const world = start({ at: '/shared-links', handlers: { ...answering(roadmapLink), [`DELETE /api/share-links/${roadmapLink.id}`]: () => jsonResponse(
    attempts++ === 0 ? { error: 'only the link creator or a space admin can revoke' } : { ok: true }, attempts === 1 ? 403 : 200) } });

  await screen.findByRole('link', { name: 'Quarterly roadmap' });
  fireEvent.click(screen.getByRole('button', { name: 'Revoke link' }));
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Revoke' }));
  await waitFor(() => { expect(world.count(`DELETE /api/share-links/${roadmapLink.id}`)).toBe(1); });
  await waitFor(() => { expect(screen.getByRole('alertdialog')).toBeTruthy(); expect(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }).hasAttribute('disabled')).toBe(false); });
  expect(screen.getByRole('link', { name: 'Quarterly roadmap' })).toBeTruthy();
  expect(screen.queryByText('No shared links')).toBeNull();
  expect((await screen.findAllByText('Only its creator or a space admin can change or revoke this.')).length).toBeGreaterThan(0);
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Revoke' }));
  expect(await screen.findByText('No shared links')).toBeTruthy();
  expect(world.count(`DELETE /api/share-links/${roadmapLink.id}`)).toBe(2);
});
