// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import type { TreeNode } from '@shared/contracts';
import { ago, answerOf, blockOf, factsOf, findPanel, folder, HOME, MINUTE, page, refocus, rootOf, useWorld } from './world.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const start = useWorld();

const TREE = 'GET /api/spaces/eng/tree';

const recentLinks = () => within(blockOf('Recently updated')).queryAllByRole('link');

test('SH-14 the panel waits for the tree, and a tree that fails or is only partly shaped never becomes a panel', async () => {
  let release: (response: Response) => void = () => undefined;
  start({ handlers: { [TREE]: () => new Promise<Response>(resolve => { release = resolve; }) } });
  await screen.findByTestId('page-content');
  expect(screen.queryByRole('region', { name: 'About this space' })).toBeNull();
  release(answerOf({ tree: rootOf([HOME(), page('a', 'a.md', 'Alpha', ago(3))]) }));
  expect(await findPanel()).toBeTruthy();
});

test.each([
  ['a server error', { status: 500 }],
  ['a tree of the wrong shape', { tree: [{ id: 'x', title: 'Half a node' }] }],
])('SH-14 %s shows the page and no panel, and none of the panel data is asked', async (_name, body) => {
  const world = start({ handlers: { [TREE]: () => 'status' in body ? answerOf({ error: 'down' }, 500) : answerOf(body) } });
  await screen.findByTestId('page-content');
  await waitFor(() => expect(world.count(TREE)).toBeGreaterThan(0));
  await new Promise(resolve => setTimeout(resolve, 300));
  expect(screen.queryByRole('region', { name: 'About this space' })).toBeNull();
  expect(world.count('GET /api/pages/home/history')).toBe(0);
  expect(screen.queryByText('Half a node')).toBeNull();
});

test('SH-14 a page made elsewhere shows in the facts and the recent list when the tree is read again, with no reload', async () => {
  let current = rootOf([HOME(), page('a', 'a.md', 'Alpha', ago(30))]);
  const world = start({ handlers: { [TREE]: () => answerOf({ tree: current }) } });
  const panel = await findPanel();
  expect(factsOf(panel)).toMatch(/^2 pages · /);
  const asked = world.count(TREE);
  current = rootOf([HOME(), page('a', 'a.md', 'Alpha', ago(30)), page('n', 'n.md', 'Brand new', ago(0))]);
  refocus();
  await waitFor(() => expect(factsOf(panel)).toMatch(/^3 pages · /));
  expect(recentLinks().map(link => link.getAttribute('href'))).toEqual(['/s/eng/p/n', '/s/eng/p/a']);
  expect(world.count(TREE)).toBe(asked + 1);
});

test('SH-15 the facts count the home and every page, no folder, no root templates and no root .agent entry, and date the newest change', async () => {
  start({ tree: rootOf([
    HOME(ago(7)), page('alpha', 'alpha.md', 'Alpha', ago(300), [page('beta', 'alpha/beta.md', 'Beta', ago(400))]),
    folder('docs', 'Docs', [page('x', 'docs/x.md', 'Xylophone', ago(500))], ago(2)),
    folder('_templates', 'Templates', [page('t1', '_templates/meeting.md', 'Meeting notes', ago(1))], ago(1)),
    folder('.agent', 'Agent', [page('ag', '.agent/rules.md', 'Rules', ago(1))], ago(1)),
  ]) });
  expect(factsOf(await findPanel())).toBe('4 pages · Last updated 7 minutes ago');
});

test('SH-15 a space that holds only its home says "1 page" and shows both empty texts', async () => {
  start({});
  const panel = await findPanel();
  expect(factsOf(panel)).toMatch(/^1 page · /);
  expect(within(blockOf('Sections')).getByText('Pages and folders you add to this space appear here.')).toBeTruthy();
  expect(within(blockOf('Recently updated')).getByText('No other pages yet.')).toBeTruthy();
  expect(within(panel).queryByRole('tree')).toBeNull();
});

test.each([
  ['an invalid date', [page('home', 'index.md', 'Engineering', ''), page('a', 'a.md', 'Alpha', 'not a date')], '2 pages'],
  ['a date in the future', [HOME(new Date(Date.now() + 5 * MINUTE).toISOString())], '1 page · Last updated just now'],
  ['a change 29 days ago', [HOME(ago(29 * 24 * 60))], '1 page · Last updated 29 days ago'],
])('SH-15 %s never reads as Invalid Date, NaN or a negative time', async (_name, children, line) => {
  start({ tree: rootOf(children) });
  expect(factsOf(await findPanel())).toBe(line);
  expect(document.body.textContent).not.toMatch(/Invalid Date|NaN/);
});

test('SH-15 a change older than 30 days is a date, not "N days ago"', async () => {
  start({ tree: rootOf([HOME(ago(45 * 24 * 60))]) });
  const line = factsOf(await findPanel());
  expect(line).toMatch(/^1 page · Last updated .*\d{4}/); expect(line).not.toMatch(/ago/);
});

test('SH-15/16 a very large and deeply nested space is counted whole and the recent list stays at 8', async () => {
  let deep: TreeNode = page('deep-30', 'l/l/l/p.md', 'Deepest', ago(30));

  for (let level = 29; level >= 1; level--) deep = page(`deep-${level}`, `l/p${level}.md`, `Level ${level}`, ago(level), [deep]);
  const wide = folder('wide', 'Wide', Array.from({ length: 1000 }, (_, n) => page(`w${n}`, `wide/w${n}.md`, `Wide ${n}`, ago(n + 40))));
  const flat = Array.from({ length: 4000 }, (_, n) => page(`f${n}`, `f${n}.md`, `Flat ${n}`, ago(n + 2000)));
  start({ tree: rootOf([HOME(), deep, wide, ...flat]) });
  expect(factsOf(await findPanel())).toMatch(/^5031 pages · /);
  expect(recentLinks()).toHaveLength(8);
}, 90_000);

test('SH-16 the recent list is the 8 newest pages, newest first, ties by title, with the nearest folder and a time element', async () => {
  const stamp = ago(50);
  start({ tree: rootOf([
    HOME(ago(1)), page('p1', 'p1.md', 'Page 1', ago(10)), page('p2', 'p2.md', 'Page 2', ago(20)),
    folder('docs', 'Docs', [page('p3', 'docs/p3.md', 'Page 3', ago(30)), page('p4', 'docs/p4.md', 'Page 4', ago(40)),
      folder('deep', 'Deep', [page('p5', 'docs/deep/p5.md', 'Page 5', stamp), page('p6b', 'docs/deep/b.md', 'Page B', ago(60)), page('p6a', 'docs/deep/a.md', 'Page A', ago(60))])], ago(2)),
    page('p9', 'p9.md', 'Page 9', ago(90)), page('p10', 'p10.md', 'Page 10', ago(100)), page('p11', 'p11.md', 'Page 11', ago(110)),
    page('old', 'old.md', 'Too old', ago(500)), page('nodate', 'nodate.md', 'No date', 'garbage'),
  ]) });
  await findPanel();
  expect(recentLinks().map(link => link.getAttribute('href'))).toEqual(
    ['p1', 'p2', 'p3', 'p4', 'p5', 'p6a', 'p6b', 'p9'].map(id => `/s/eng/p/${id}`));
  const rows = recentLinks().map(link => link.textContent);
  expect(rows[0]).toMatch(/^Page 1(?! ·)/); expect(rows[2]).toMatch(/^Page 3Docs · /); expect(rows[4]).toMatch(/^Page 5Deep · /);
  expect(recentLinks()[4].querySelector('time')?.getAttribute('datetime')).toBe(stamp);
  expect(within(blockOf('Recently updated')).queryByText('Docs')).toBeNull();
  expect(within(blockOf('Recently updated')).queryByText('Engineering')).toBeNull();
});

test('SH-16 a root README is left out of the recent list as the home is, and a title is text, never markup, listed once', async () => {
  start({ resolve: { status: 404 }, tree: rootOf([
    page('readme', 'README.md', 'Readme title', ago(1)), page('x', 'x.md', '<img src=x onerror=alert(1)>', ago(3)), page('y', 'y.md', 'Fish & Chips', ago(4), [page('z', 'y/z.md', 'Fish & Chips', ago(5))]),
  ]) });
  await findPanel();
  const recent = blockOf('Recently updated');
  expect(within(recent).queryByText('Readme title')).toBeNull();
  expect(within(recent).getByText('<img src=x onerror=alert(1)>')).toBeTruthy();
  expect(recent.querySelector('img')).toBeNull();
  expect(within(recent).getAllByText('Fish & Chips')).toHaveLength(2);
});

test('SH-16 a click on a recent row opens the page without a document load', async () => {
  start({ tree: rootOf([HOME(), page('a', 'a.md', 'Alpha', ago(3))]) });
  await findPanel();
  recentLinks()[0].click();
  await waitFor(() => expect(location.pathname).toBe('/s/eng/p/a'));
});
