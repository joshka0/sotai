// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ago, answerOf, folder, HOME, page, refocus, rootOf, useWorld } from './world.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const start = useWorld();

const TREE = 'GET /api/spaces/eng/tree';

const sample = () => rootOf([
  HOME(),
  page('alpha', 'alpha.md', 'Alpha', ago(30), [page('beta', 'alpha/beta.md', 'Beta', ago(31))], { icon: '📘' }),
  folder('docs', 'Docs', [page('x', 'docs/x.md', 'Xylophone', ago(32))]),
  folder('_templates', 'Templates', [page('t1', '_templates/meeting.md', 'Meeting notes', ago(33))]),
  folder('.agent', 'Agent', [page('ag', '.agent/rules.md', 'Rules', ago(34))]),
]);

const sections = async () => screen.findByRole('tree', { name: 'Sections of this space' });

const rowNames = () => within(screen.getByRole('tree')).getAllByRole('treeitem').map(row => row.textContent);

const row = (name: string) => screen.getByRole('treeitem', { name });

/** The steps and the folder actions come first in the panel: one Tab from the last of them must reach the tree. */
/** The focus follows a key one frame later, as the browser draws the row: wait for it before the next key. */
const focused = (name: string) => waitFor(() => { expect(document.activeElement).toBe(row(name)); });

const expanded = (name: string, value: boolean) => waitFor(() => { expect(row(name).getAttribute('aria-expanded')).toBe(String(value)); });

const iconOf = (name: string) => [...row(name).querySelectorAll('[aria-hidden="true"]')].find(element => element.textContent !== '');

const tabIntoTree = async () => { (await screen.findByRole('button', { name: 'Plan work on a board' })).focus(); await userEvent.tab(); };

test('SH-17 the tree is named, lists the top-level entries without the home, templates and .agent, and hides icons from a screen reader', async () => {
  start({ tree: sample() });
  await sections();
  expect(rowNames()).toEqual(['📘Alpha', 'Docs']);
  expect(row('Alpha').getAttribute('aria-level')).toBe('1'); expect(row('Alpha').getAttribute('aria-expanded')).toBe('false');
  expect(iconOf('Alpha')?.textContent).toBe('📘');
  expect(row('Docs').getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByTestId('empty-state')).toBeNull();
});

test('SH-17 an emoji replaces the kind icon of a folder too', async () => {
  start({ tree: rootOf([HOME(), { ...folder('docs', 'Docs', [page('x', 'docs/x.md', 'X', ago(3))]), icon: '🗂️' }]) });
  await sections();
  expect(iconOf('Docs')?.textContent).toBe('🗂️');
  expect(row('Docs').querySelectorAll('svg')).toHaveLength(1);
});

test('SH-17 a click opens a page at its id and a folder at its path, and a chevron opens a branch without opening the row', async () => {
  start({ tree: sample() });
  await sections();
  await userEvent.click(row('Alpha').querySelector('button') as HTMLElement);
  expect(await screen.findByRole('treeitem', { name: 'Beta' })).toBeTruthy();
  expect(row('Alpha').getAttribute('aria-expanded')).toBe('true'); expect(location.pathname).toBe('/s/eng');
  expect(screen.getByRole('treeitem', { name: 'Beta' }).getAttribute('aria-level')).toBe('2');
  await userEvent.click(within(screen.getByRole('treeitem', { name: 'Beta' })).getByText('Beta'));
  await waitFor(() => expect(location.pathname).toBe('/s/eng/p/beta'));
});

test('SH-17 a folder row opens the folder at /s/:space/d/:path', async () => {
  start({ tree: sample() });
  await sections();
  await userEvent.click(within(row('Docs')).getByText('Docs'));
  await waitFor(() => expect(location.pathname).toBe('/s/eng/d/docs'));
});

test('SH-17 the tree is one Tab stop and the next Tab leaves it', async () => {
  start({ tree: sample() });
  await sections();
  expect([...screen.getByRole('tree').querySelectorAll('[tabindex="0"]')]).toHaveLength(1);
  await tabIntoTree();
  expect(screen.getByRole('tree').contains(document.activeElement)).toBe(true);
  await focused('Alpha');
  await userEvent.tab();
  expect(screen.getByRole('tree').contains(document.activeElement)).toBe(false);
});

test('SH-17 Down and Up move, Right opens a branch and then enters it, Left closes it and then leaves it', async () => {
  start({ tree: sample() });
  await sections(); await tabIntoTree();
  await userEvent.keyboard('{ArrowDown}'); await focused('Docs');
  await userEvent.keyboard('{ArrowUp}'); await focused('Alpha');
  await userEvent.keyboard('{ArrowRight}');
  await expanded('Alpha', true); await focused('Alpha');
  await userEvent.keyboard('{ArrowRight}'); await focused('Beta');
  await userEvent.keyboard('{ArrowLeft}'); await focused('Alpha');
  await expanded('Alpha', true);
  await userEvent.keyboard('{ArrowLeft}');
  await expanded('Alpha', false); expect(screen.queryByRole('treeitem', { name: 'Beta' })).toBeNull();
});

test('SH-17 Home and End jump to the first and last visible row, and a key that does nothing leaves the focus', async () => {
  start({ tree: sample() });
  await sections(); await tabIntoTree();
  await userEvent.keyboard('{End}'); await focused('Docs');
  await userEvent.keyboard('{ArrowDown}'); await focused('Docs');
  await userEvent.keyboard('{Home}'); await focused('Alpha');
  await userEvent.keyboard('{ArrowLeft}'); await focused('Alpha');
  await userEvent.keyboard('{ArrowRight}'); await expanded('Alpha', true);
  await userEvent.keyboard('{End}'); await focused('Docs');
});

test.each([['Enter', '{Enter}'], ['Space', ' ']])('SH-17 %s opens the focused page row', async (_name, key) => {
  start({ tree: sample() });
  await sections(); await tabIntoTree();
  await userEvent.keyboard('{ArrowRight}'); await expanded('Alpha', true);
  await userEvent.keyboard('{ArrowRight}'); await focused('Beta');
  await userEvent.keyboard(key);
  await waitFor(() => expect(location.pathname).toBe('/s/eng/p/beta'));
});

test.each([['Enter', '{Enter}'], ['Space', ' ']])('SH-17 %s opens the focused folder row', async (_name, key) => {
  start({ tree: sample() });
  await sections(); await tabIntoTree();
  await userEvent.keyboard('{ArrowDown}'); await focused('Docs'); await userEvent.keyboard(key);
  await waitFor(() => expect(location.pathname).toBe('/s/eng/d/docs'));
});

test('SH-17 a tree read again keeps its open branch and the focus on its row', async () => {
  let current = sample();
  start({ handlers: { [TREE]: () => answerOf({ tree: current }) } });
  await sections(); await tabIntoTree();
  await userEvent.keyboard('{ArrowRight}'); await expanded('Alpha', true);
  await userEvent.keyboard('{ArrowRight}'); await focused('Beta');
  current = sample().map(root => ({ ...root, children: [...root.children, page('n', 'n.md', 'Newcomer', ago(1))] }));
  refocus();
  await screen.findByRole('treeitem', { name: 'Newcomer' });
  expect(row('Alpha').getAttribute('aria-expanded')).toBe('true');
  await focused('Beta');
  expect([...screen.getByRole('tree').querySelectorAll('[tabindex="0"]')]).toEqual([row('Beta')]);
});

test('SH-17 when a tree read again drops the focused row, the tree still has exactly one Tab stop, on a row that exists', async () => {
  let current = sample();
  start({ handlers: { [TREE]: () => answerOf({ tree: current }) } });
  await sections(); await tabIntoTree();
  await userEvent.keyboard('{ArrowRight}'); await expanded('Alpha', true);
  await userEvent.keyboard('{ArrowRight}'); await focused('Beta');
  current = rootOf([HOME(), page('alpha', 'alpha.md', 'Alpha', ago(30)), folder('docs', 'Docs', [page('x', 'docs/x.md', 'Xylophone', ago(32))])]);
  refocus();
  await waitFor(() => expect(screen.queryByRole('treeitem', { name: 'Beta' })).toBeNull());
  const stops = [...screen.getByRole('tree').querySelectorAll('[tabindex="0"]')];
  expect(stops).toHaveLength(1); expect(stops[0].isConnected).toBe(true);
  expect(screen.getAllByRole('treeitem')).toContain(stops[0]);
  await tabIntoTree();
  expect(document.activeElement).toBe(stops[0]);
  await userEvent.keyboard('{ArrowDown}');
  expect(screen.getAllByRole('treeitem')).toContain(document.activeElement);
});

test('SH-17 sibling pages of one title are told apart by file name, and an empty title shows the file name', async () => {
  start({ tree: rootOf([HOME(), page('n1', 'team-notes.md', 'Notes', ago(5)), page('n2', 'my-notes.md', 'Notes', ago(6)), page('e1', 'minutes/meeting-minutes.md', '', ago(7))]) });
  await sections();
  expect(rowNames().sort()).toEqual(['meeting-minutes', 'my-notes', 'team-notes']);
});

test('SH-17 a space without a root page lists its rows once, in the listing, and has no section tree', async () => {
  start({ resolve: { status: 404 }, tree: rootOf([folder('docs', 'Docs', [page('x', 'docs/x.md', 'Xylophone', ago(3))])]) });
  await screen.findByRole('region', { name: 'About this space' });
  expect(screen.queryByRole('tree')).toBeNull(); expect(screen.queryByRole('heading', { name: 'Sections' })).toBeNull();
  expect(within(document.querySelector('[data-sotai-main]') as HTMLElement).getAllByText('Docs')).toHaveLength(1);
});
