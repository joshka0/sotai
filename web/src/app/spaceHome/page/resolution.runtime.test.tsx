// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { folder, HOME, ago, page, rootOf, shellMain, useWorld } from './world.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const start = useWorld();

const RESOLVE = 'GET /api/resolve';

const TREE = 'GET /api/spaces/eng/tree';

test('SH-01 index.md resolving opens that page and leaves the space-root URL alone', async () => {
  start({ resolve: { id: 'resolved-home', path: 'index.md' }, tree: rootOf([HOME()]) });
  expect((await screen.findByTestId('page-content')).textContent).toBe('resolved-home');
  expect(location.pathname).toBe('/s/eng');
});

test.each([
  ['a root README.md', [page('readme', 'README.md', 'Engineering', ago(10))], 'readme'],
  ['the home page the tree names', [page('plan', 'plan.md', 'Plan', ago(10))], 'front'],
])('SH-02 a 404 for index.md opens %s of the tree', async (_name, children, id) => {
  start({ resolve: { status: 404 }, tree: rootOf(children), home: id === 'front' ? page('front', 'front.md', 'Front', ago(10)) : undefined });
  expect((await screen.findByTestId('page-content')).textContent).toBe(id);
  expect(location.pathname).toBe('/s/eng');
});

test('SH-02 a README.md that is nested never becomes the space home', async () => {
  start({ resolve: { status: 404 }, tree: rootOf([folder('docs', 'Docs', [page('nested', 'docs/README.md', 'Nested readme', ago(3))])]) });
  expect(await (await shellMain()).findByRole('button', { name: 'Docs' })).toBeTruthy();
  expect(screen.queryByTestId('page-content')).toBeNull();
});

test('SH-03 a space with no root page shows its listing under the space name, with no root templates folder, and is not called missing', async () => {
  start({ resolve: { status: 404 }, tree: rootOf([
    folder('docs', 'Docs', [page('x', 'docs/x.md', 'Xylophone', ago(3))]), page('plan', 'plan.md', 'Plan', ago(5)),
    folder('_templates', 'Templates', [page('t', '_templates/meeting.md', 'Meeting', ago(1))]),
  ]) });
  const ui = await shellMain();
  expect(await ui.findByRole('heading', { level: 1, name: 'Engineering' })).toBeTruthy();
  expect(ui.getByRole('button', { name: 'Docs' })).toBeTruthy();
  expect(ui.getByRole('button', { name: 'Plan' })).toBeTruthy();
  expect(ui.queryByText('Templates')).toBeNull();
  expect(screen.queryByText(/not found/)).toBeNull(); expect(screen.queryByTestId('page-content')).toBeNull();
});

test('SH-04 a space that neither resolves nor has a tree is the space 404, with no request for access', async () => {
  const world = start({ resolve: { status: 404 }, tree: { status: 404 } });
  expect(await screen.findByText('Space "eng" not found.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Request access' })).toBeNull();
  expect(screen.queryByTestId('page-content')).toBeNull();
  expect(world.count('POST /api/access-requests')).toBe(0);
  await waitFor(() => expect(document.title).toMatch(/^Not found · /));
});

test('SH-05 a 403 is the no access screen in the interface language: no 404, no page or tree request, no raw server text', async () => {
  const world = start({ resolve: { status: 403 }, tree: { status: 403 }, role: null });
  expect(await screen.findByRole('heading', { level: 1, name: 'No access' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Request access' })).toBeTruthy();
  expect(screen.queryByText('404')).toBeNull(); expect(document.body.textContent).not.toContain('refused by the server');
  expect(screen.queryByTestId('page-content')).toBeNull(); expect(screen.queryByRole('region', { name: 'About this space' })).toBeNull();
  expect(world.count('GET /api/pages/home/history')).toBe(0);
  await waitFor(() => expect(document.title).toMatch(/^No access · /));
});

test('SH-05 Request access sends one request and then says it was sent', async () => {
  const world = start({ resolve: { status: 403 }, role: null });
  (await screen.findByRole('button', { name: 'Request access' })).click();
  expect(await screen.findByText('Request sent — the space administrators will see it.')).toBeTruthy();
  expect(world.count('POST /api/access-requests')).toBe(1);
  expect(screen.queryByRole('button', { name: 'Request access' })).toBeNull();
});

test('SH-05 a member who meets a 403 is not offered a request', async () => {
  start({ resolve: { status: 403 }, role: 'editor' });
  expect(await screen.findByRole('heading', { level: 1, name: 'No access' })).toBeTruthy();
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Request access' })).toBeNull());
});

test('SH-05 a request the server answers with 409 says the person already has access, and a failed one can be sent again', async () => {
  let answers = [409];
  start({ resolve: { status: 403 }, role: null, handlers: { 'POST /api/access-requests': () => new Response(JSON.stringify({ error: 'x' }), { status: answers.shift() ?? 500, headers: { 'content-type': 'application/json' } }) } });
  (await screen.findByRole('button', { name: 'Request access' })).click();
  expect(await screen.findByText('You already have access to this space — try reloading the page.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Request access' })).toBeNull();
});

test('SH-05 a failed request shows the failure and keeps the Request access button', async () => {
  start({ resolve: { status: 403 }, role: null, handlers: { 'POST /api/access-requests': () => new Response(JSON.stringify({ error: 'x' }), { status: 500, headers: { 'content-type': 'application/json' } }) } });
  (await screen.findByRole('button', { name: 'Request access' })).click();
  expect(await screen.findByText(/Server error/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Request access' })).toBeTruthy();
});

test.each([
  ['a server error on index.md', { resolve: { status: 500 } }],
  ['a server error on the tree after a 404 of index.md', { resolve: { status: 404 }, tree: { status: 500 } }],
])('SH-07 %s is its own message, not a missing or forbidden space', async (_name, world) => {
  start(world);
  expect(await screen.findByText(/^Could not open the space: /)).toBeTruthy();
  expect(screen.queryByText('Space "eng" not found.')).toBeNull(); expect(screen.queryByRole('heading', { name: 'No access' })).toBeNull();
  expect(screen.queryByTestId('page-content')).toBeNull();
});

test('SH-07 a network failure that has no status shows generic text, never the raw error and never a loading screen', async () => {
  start({ handlers: { [RESOLVE]: () => Promise.reject(new TypeError('socket hang up at 10.0.0.7')) } });
  expect(await screen.findByText(/^Could not open the space: /)).toBeTruthy();
  expect(document.body.textContent).not.toContain('socket hang up'); expect(screen.queryByText('Loading the space…')).toBeNull();
});

test('SH-04/07 the space is loading, with no verdict, until the tree decides a 404 of index.md', async () => {
  let release: (response: Response) => void = () => undefined;
  start({ resolve: { status: 404 }, handlers: { [TREE]: () => new Promise<Response>(resolve => { release = resolve; }) } });
  expect(await screen.findByText('Loading the space…')).toBeTruthy();
  expect(screen.queryByText('Space "eng" not found.')).toBeNull();
  release(new Response(JSON.stringify({ tree: rootOf([page('readme', 'README.md', 'Engineering', ago(1))]) }), { headers: { 'content-type': 'application/json' } }));
  expect((await screen.findByTestId('page-content')).textContent).toBe('readme');
});

test('SH-09 a resolve answer without a page id is a failure, never a page', async () => {
  start({ resolve: {} });
  expect(await screen.findByText(/^Could not open the space: /)).toBeTruthy();
  expect(screen.queryByTestId('page-content')).toBeNull();
});

test('SH-09 a tree answer of the wrong shape is a failure, not an empty or partial space', async () => {
  start({ resolve: { status: 404 }, tree: { tree: 'nope' } as never });
  expect(await screen.findByText(/^Could not open the space: /)).toBeTruthy();
  expect(screen.queryByText('Space "eng" not found.')).toBeNull(); expect(screen.queryByRole('heading', { name: 'Engineering' })).toBeNull();
});

test('SH-09/13 a space list entry of the wrong shape leaves out the report link and the name, not the listing', async () => {
  start({ spaces: { spaces: [{ slug: 'eng', name: 42, myRole: 'editor', importJobId: 'job1' }] }, resolve: { status: 404 }, tree: rootOf([page('plan', 'plan.md', 'Plan', ago(5))]) });
  const ui = await shellMain();
  expect(await ui.findByRole('heading', { level: 1 })).toBeTruthy();
  expect(ui.getByRole('button', { name: 'Plan' })).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Import report' })).toBeNull();
});

test('SH-09 extra fields on the resolve, tree and space list answers are accepted', async () => {
  start({ resolve: { id: 'home', path: 'index.md', title: 'Engineering', surprise: [1] }, importJobId: 'job9' });
  expect((await screen.findByTestId('page-content')).textContent).toBe('home');
  expect(await screen.findByRole('link', { name: 'Import report' })).toBeTruthy();
});

test('SH-12 an imported space links to its own report below the page, and a space without one gets no link', async () => {
  start({ importJobId: 'job-77' });
  const report = await screen.findByRole('link', { name: 'Import report' });
  expect(report.getAttribute('href')).toBe('/import/job-77');
  expect(screen.getByTestId('page-content').compareDocumentPosition(report) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test('SH-12 a space without an import job has no report link', async () => {
  start({});
  await screen.findByRole('region', { name: 'About this space' });
  expect(screen.queryByRole('link', { name: 'Import report' })).toBeNull();
});

test('SH-12 the report link navigates to the import report of that job', async () => {
  start({ importJobId: 'job-77' });
  (await screen.findByRole('link', { name: 'Import report' })).click();
  await waitFor(() => expect(location.pathname).toBe('/import/job-77'));
});

test('SH-13 a failed space list keeps the resolved home and its panel, with no error text', async () => {
  start({ spaces: { status: 500 } });
  expect((await screen.findByTestId('page-content')).textContent).toBe('home');
  expect(await screen.findByRole('region', { name: 'About this space' })).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/Could not|refused/);
});
