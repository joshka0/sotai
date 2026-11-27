// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { ago, findPanel, folder, page, rootOf, shellMain, useWorld } from './world.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const start = useWorld();

test('SH-11 the root listing is titled with the space name and lists the top-level entries in the tree order, with the panel under it', async () => {
  start({ resolve: { status: 404 }, tree: rootOf([
    page('c', 'c.md', 'Charlie', ago(5)), folder('docs', 'Docs', [page('x', 'docs/x.md', 'Xylophone', ago(3))]), page('a', 'a.md', 'Alpha', ago(9)),
    page('e', 'e.md', 'Echo', ago(8)),
  ]) });
  const ui = await shellMain();
  expect(await ui.findByRole('heading', { level: 1, name: 'Engineering' })).toBeTruthy();
  const main = document.querySelector('[data-sotai-main]') as HTMLElement;
  const panel = await findPanel();
  const labels = within(main).getAllByRole('button').map(button => button.textContent).filter(text => ['Charlie', 'Docs', 'Alpha', 'Echo'].some(name => text?.includes(name ?? '')));
  expect(labels.map(text => ['Charlie', 'Docs', 'Alpha', 'Echo'].find(name => text?.includes(name)))).toEqual(['Charlie', 'Docs', 'Alpha', 'Echo']);
  expect(screen.getByRole('heading', { level: 1, name: 'Engineering' }).compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(main).queryByRole('button', { name: 'Xylophone' })).toBeNull();
});

test('SH-13 a failed space list leaves the listing in place under the slug', async () => {
  start({ spaces: { status: 500 }, resolve: { status: 404 }, tree: rootOf([page('a', 'a.md', 'Alpha', ago(3))]) });
  const ui = await shellMain();
  expect(await ui.findByRole('heading', { level: 1, name: 'eng' })).toBeTruthy();
  expect(await ui.findByRole('button', { name: 'Alpha' })).toBeTruthy();
  expect(await findPanel()).toBeTruthy();
  expect(ui.queryByRole('link', { name: 'Import report' })).toBeNull();
});

test('SH-12 a listing with an import job shows its report link above the listing', async () => {
  start({ resolve: { status: 404 }, importJobId: 'job-5', tree: rootOf([page('a', 'a.md', 'Alpha', ago(3))]) });
  const link = await screen.findByRole('link', { name: 'Import report' });
  expect(link.getAttribute('href')).toBe('/import/job-5');
  expect(link.compareDocumentPosition(await screen.findByRole('heading', { level: 1, name: 'Engineering' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
