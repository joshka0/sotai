// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { captureSession, signalUnauthorized } from '../../fk/session/unauthorized';
import { ago, answerOf, findPanel, HOME, page, rootOf, useWorld } from './world.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const start = useWorld();

const TREE = 'GET /api/spaces/eng/tree';

const ready = (body: unknown) => answerOf(body);

const quiet = () => new Promise((resolve) => setTimeout(resolve, 500));

test('SH-06 a 401 from the lookup tells the session owner, which reads the session again and shows the sign-in screen', async () => {
  let guest = false;
  let reads = 0;
  start({
    handlers: {
      'GET /api/auth/state': () => {
        reads++;

        return answerOf({
          user: guest ? null : { id: 'owner', name: 'Casey', email: 'casey@example.com', isAdmin: false, lang: 'en', createdAt: ago(100) },
          memberships: guest ? {} : { eng: 'editor' },
          signIn: { microsoft: false, bootstrap: false },
        });
      },
      'GET /api/resolve': () => {
        guest = true;

        return answerOf({ error: 'Sign in' }, 401);
      },
    },
  });
  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeTruthy();
  expect(reads).toBeGreaterThanOrEqual(2);
  expect(screen.queryByTestId('page-content')).toBeNull();
  expect(screen.queryByText(/Could not open the space/)).toBeNull();
});

test('SH-06 a 401 removes the prior person’s panel, and a tree that answers late restores none of it', async () => {
  let guest = false;
  let release: (response: Response) => void = () => undefined;
  let phase = 0;
  start({
    handlers: {
      'GET /api/auth/state': () =>
        answerOf({
          user: guest ? null : { id: 'owner', name: 'Casey', email: 'casey@example.com', isAdmin: false, lang: 'en', createdAt: ago(100) },
          memberships: guest ? {} : { eng: 'editor' },
          signIn: { microsoft: false, bootstrap: false },
        }),
      [TREE]: () => {
        phase++;

        return phase === 1
          ? answerOf({ tree: rootOf([HOME(), page('s', 's.md', 'Private plan', ago(2))]) })
          : new Promise<Response>((resolve) => {
              release = resolve;
            });
      },
    },
  });
  await findPanel();
  expect(await screen.findAllByText('Private plan')).not.toHaveLength(0);
  guest = true;
  signalUnauthorized(captureSession());
  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeTruthy();
  expect(screen.queryByRole('region', { name: 'About this space' })).toBeNull();
  expect(screen.queryByTestId('page-content')).toBeNull();
  release(ready({ tree: rootOf([HOME(), page('s2', 's2.md', 'Late private page', ago(1))]) }));
  await quiet();
  expect(screen.queryByText('Late private page')).toBeNull();
  expect(screen.queryByRole('region', { name: 'About this space' })).toBeNull();
});

test('SH-08 an answer that comes after the route moved to another space changes nothing of the new space', async () => {
  let release: (response: Response) => void = () => undefined;
  const other = (id: string) => answerOf({ tree: [{ ...rootOf([])[0], id: 'dir:', children: [{ ...HOME(), id, space: 'other' }] }] });
  start({
    spaces: {
      spaces: [
        { slug: 'eng', name: 'Engineering', pageCount: 1, myRole: 'editor' },
        { slug: 'other', name: 'Other', pageCount: 1, myRole: 'editor' },
      ],
      firstRun: false,
    },
    handlers: {
      'GET /api/resolve': (url) =>
        url.searchParams.get('space') === 'eng'
          ? new Promise<Response>((resolve) => {
              release = resolve;
            })
          : answerOf({ id: 'other-home', path: 'index.md' }),
      'GET /api/spaces/other/tree': () => other('other-home'),
    },
  });
  await quiet();
  expect(screen.queryByTestId('page-content')).toBeNull();
  (await import('../../fk/root/navigation')).requestNavigation(
    (await import('../../fk/root/location')).NavigationRequest.Push({ url: '/s/other', state: null }),
  );
  await waitFor(() => {
    expect(screen.getByTestId('page-content').textContent).toBe('other-home');
  });
  release(ready({ id: 'eng-home', path: 'index.md' }));
  await quiet();
  expect(screen.getByTestId('page-content').textContent).toBe('other-home');
  expect(location.pathname).toBe('/s/other');
});

test('SH-08 leaving the route while the tree is held leaves no panel, page or error when the answer arrives', async () => {
  let release: (response: Response) => void = () => undefined;

  const world = start({
    handlers: {
      [TREE]: () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    },
  });

  await screen.findByTestId('page-content');
  await world.go('/trash?space=eng');
  await waitFor(() => {
    expect(screen.queryByTestId('page-content')).toBeNull();
  });
  release(ready({ tree: rootOf([HOME(), page('a', 'a.md', 'Alpha late', ago(3))]) }));
  await quiet();
  expect(screen.queryByRole('region', { name: 'About this space' })).toBeNull();
  expect(screen.queryByTestId('page-content')).toBeNull();
  expect(location.pathname).toBe('/trash');
});

test.each([
  ['loading', { handlers: { 'GET /api/resolve': () => new Promise<Response>(() => undefined) } }],
  ['a failed lookup', { resolve: { status: 500 } }],
  ['a listing', { resolve: { status: 404 }, tree: rootOf([page('a', 'a.md', 'Alpha', ago(3))]) }],
])('SH-23 the tab title in %s keeps the product name alone', async (_name, world) => {
  start(world);
  await waitFor(() => {
    expect(document.title).not.toBe('');
  });
  await quiet();
  expect(document.title).not.toMatch(/ · |No access|Not found/);
});
