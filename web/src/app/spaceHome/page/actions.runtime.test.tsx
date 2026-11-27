// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installDialogShim } from '../../folder/page/runtime.steps';
import { ago, answerOf, base, folder, HOME, page, rootOf, useWorld, findPanel } from './world.steps';

vi.mock('../../routes/PageContent', () => ({ PageContent: ({ id }: { id: string }) => <div data-testid="page-content">{id}</div> }));

const start = useWorld();

const NODE = 'GET /api/nodes/eng';

const T0 = '2026-08-20T10:00:00.000Z';

const dialogs = () => screen.queryAllByRole('dialog');

const closed = () =>
  waitFor(() => {
    expect(dialogs()).toEqual([]);
  });

const names = (scope: HTMLElement) =>
  ['New page', 'New folder', 'Access', 'Move folder', 'Delete folder', 'Move', 'Delete'].filter(
    (name) => within(scope).queryByRole('button', { name }) !== null,
  );

test('SH-18 with a root page the actions sit at the top of the panel, once, and no Move or Delete is offered for the space', async () => {
  start({});
  const panel = await findPanel();
  await within(panel).findByRole('button', { name: 'New page' });
  expect(names(panel)).toEqual(['New page', 'New folder', 'Access']);
  expect(panel.firstElementChild?.contains(within(panel).getByRole('button', { name: 'New page' }))).toBe(true);
  expect(names(document.querySelector('[data-sotai-main]') as HTMLElement)).toEqual(['New page', 'New folder', 'Access']);
});

test('SH-18 the actions wait for the node answer', async () => {
  let release: (response: Response) => void = () => undefined;
  start({
    handlers: {
      [NODE]: () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    },
  });
  const panel = await findPanel();
  await new Promise((resolve) => setTimeout(resolve, 400));
  expect(names(panel)).toEqual([]);
  release(
    answerOf({
      id: 'eng',
      type: 'space',
      role: 'manager',
      can: { create: true, move: false, delete: false },
      space: { id: 'eng', name: 'Engineering', people: 1, editors: 1 },
    }),
  );
  await within(panel).findByRole('button', { name: 'New page' });
});

test('SH-18 a space with no root page has its actions in the listing and none in the panel, and shows them once', async () => {
  start({ resolve: { status: 404 }, tree: rootOf([folder('docs', 'Docs', [page('x', 'docs/x.md', 'X', ago(3))])]) });
  const panel = await findPanel();
  const main = document.querySelector('[data-sotai-main]') as HTMLElement;
  await waitFor(() => {
    expect(names(main)).toEqual(['New page', 'New folder', 'Access']);
  });
  expect(names(panel)).toEqual([]);
});

test('SH-18 a viewer is offered Access alone', async () => {
  start({ role: 'viewer' });
  const panel = await findPanel();
  await within(panel).findByRole('button', { name: 'Access' });
  expect(names(panel)).toEqual(['Access']);
});

test('SH-18 New folder creates under the space slug with the typed name', async () => {
  installDialogShim();
  const bodies: unknown[] = [];
  start({
    handlers: {
      'POST /api/folders': (_url, init) => {
        bodies.push(JSON.parse(String(init?.body)));

        return answerOf({ id: 'dir:retros' }, 201);
      },
    },
  });
  const panel = await findPanel();
  await userEvent.click(await within(panel).findByRole('button', { name: 'New folder' }));
  const dialog = await screen.findByRole('dialog');
  await userEvent.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Retros');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
  await waitFor(() => {
    expect(bodies).toEqual([{ parent: 'eng', name: 'Retros' }]);
  });
  await closed();
});

test('SH-18 New page opens the shell dialog at the top level of the space, and Access opens the space’s own dialog', async () => {
  installDialogShim();
  start({});
  const panel = await findPanel();
  await userEvent.click(await within(panel).findByRole('button', { name: 'New page' }));
  const create = await screen.findByRole('dialog');
  expect(create.textContent).toContain('eng, top level');
  await userEvent.keyboard('{Escape}');
  await closed();
  await userEvent.click(within(panel).getByRole('button', { name: 'Access' }));
  expect((await screen.findByRole('dialog')).textContent).toContain('Access to Engineering');
});

test('SH-21 "Plan work on a board" opens the one New page dialog with Task board chosen, and does not navigate', async () => {
  installDialogShim();
  start({ tree: rootOf([HOME(T0), base('b1')]), history: [{ rev: 1, createdAt: T0 }], bases: { b1: ['table'] } });
  await findPanel();
  await userEvent.click(await screen.findByRole('button', { name: 'Plan work on a board' }));
  const dialog = await screen.findByRole('dialog');
  expect((within(dialog).getByRole('textbox') as HTMLInputElement).value).toBe('Task board');
  expect(dialog.textContent).toContain('Enter creates the task board.');
  expect(location.pathname).toBe('/s/eng');
  expect(dialogs()).toHaveLength(1);
});

test('SH-21 a viewer has no way to plan a board', async () => {
  start({ role: 'viewer' });
  await findPanel();
  await new Promise((resolve) => setTimeout(resolve, 400));
  expect(screen.queryByRole('button', { name: 'Plan work on a board' })).toBeNull();
});
