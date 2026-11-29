// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { client, docs, info, notes, notesOld, owner, tree } from './acceptance.steps';
import { installDialogShim, json, serve, startFolder } from './runtime.steps';

const handles: ReturnType<typeof startFolder>[] = [];

beforeAll(() => {
  installDialogShim();
});

beforeEach(async () => {
  await i18next.changeLanguage('en');
});

afterEach(() => {
  for (const handle of handles.splice(0)) handle.dispose();
  vi.unstubAllGlobals();
});

const TREE = 'GET /api/spaces/eng/tree';

const NODE = 'GET /api/nodes/dir%3Anotes';

const hold = () => {
  let release: (response: Response) => void = () => undefined;

  const response = new Promise<Response>((resolve) => {
    release = resolve;
  });

  return { response, release: (r: Response) => release(r) };
};

/** The folder `notes` open for its owner, with a server whose writes the test plans. */
async function open(writes: Record<string, () => Response | Promise<Response>> = {}) {
  const shared = client();
  const server = serve({ [TREE]: () => json({ tree: tree() }), [NODE]: () => json(info('dir:notes', owner)), ...writes });
  const handle = startFolder(shared, { space: 'eng', path: 'notes' });
  handles.push(handle);
  await screen.findByRole('button', { name: 'New folder' });

  return { server, handle, shared };
}

const dialog = () => screen.getByRole('dialog');

async function openDialog(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('button', { name }));
  await screen.findByRole('dialog');
}

const closed = () => expect(screen.queryByRole('dialog')).toBeNull();

test('FV-14 New folder will not submit an empty or blank name, and creates under this folder with the typed name', async () => {
  const { server, handle } = await open({ 'POST /api/folders': () => json({ id: 'dir:notes/retros' }) });
  const user = userEvent.setup();
  await openDialog(user, 'New folder');
  const create = within(dialog()).getByRole<HTMLButtonElement>('button', { name: 'Create' });
  expect(create.disabled).toBe(true);
  await user.type(within(dialog()).getByRole('textbox', { name: 'Name' }), '   ');
  expect(create.disabled).toBe(true);
  await user.keyboard('{Enter}');
  expect(server.count('POST /api/folders')).toBe(0);
  await user.clear(within(dialog()).getByRole('textbox', { name: 'Name' }));
  await user.type(within(dialog()).getByRole('textbox', { name: 'Name' }), 'Retros');
  server.handlers[TREE] = () =>
    json({
      tree: [
        {
          ...notes,
          children: [...notes.children, { ...notes.children[0]!, id: 'dir:notes/retros', path: 'notes/retros', kind: 'folder', title: 'Retros', children: [] }],
        },
        docs,
        notesOld,
      ],
    });
  await vi.waitFor(() => {
    expect(within(dialog()).getByRole<HTMLButtonElement>('button', { name: 'Create' }).disabled).toBe(false);
  });
  await user.click(within(dialog()).getByRole('button', { name: 'Create' }));
  await vi.waitFor(() => {
    expect(server.bodies['POST /api/folders']).toEqual({ parent: 'dir:notes', name: 'Retros' });
  });
  await vi.waitFor(closed);
  expect(await screen.findByRole('button', { name: 'Retros' })).toBeTruthy();
  expect(server.count(TREE)).toBe(2);
  expect(handle.navigations).toEqual([]);
});

test('FV-14 a refused New folder keeps the dialog, the typed name and the error, and a second try can succeed', async () => {
  const { server } = await open({ 'POST /api/folders': () => json({ error: 'A folder with that name already exists' }, 409) });
  const user = userEvent.setup();
  await openDialog(user, 'New folder');
  await user.type(within(dialog()).getByRole('textbox', { name: 'Name' }), 'Archive');
  await user.click(within(dialog()).getByRole('button', { name: 'Create' }));
  expect((await within(dialog()).findByRole('alert')).textContent).toBe('A folder with that name already exists');
  expect(within(dialog()).getByRole<HTMLInputElement>('textbox', { name: 'Name' }).value).toBe('Archive');
  expect(within(dialog()).getByRole<HTMLButtonElement>('button', { name: 'Create' }).disabled).toBe(false);
  expect(server.count(TREE)).toBe(1);
  server.handlers['POST /api/folders'] = () => json({ id: 'dir:notes/archive-2' });
  await user.click(within(dialog()).getByRole('button', { name: 'Create' }));
  await vi.waitFor(closed);
  expect(server.count('POST /api/folders')).toBe(2);
});

test('FV-17 a New folder write that is on its way cannot be sent twice', async () => {
  const held = hold();
  const { server } = await open({ 'POST /api/folders': () => held.response });
  const user = userEvent.setup();
  await openDialog(user, 'New folder');
  await user.type(within(dialog()).getByRole('textbox', { name: 'Name' }), 'Retros');
  await user.click(within(dialog()).getByRole('button', { name: 'Create' }));
  await vi.waitFor(() => {
    expect(server.count('POST /api/folders')).toBe(1);
  });
  await vi.waitFor(() => {
    expect(within(dialog()).getByRole<HTMLButtonElement>('button', { name: 'Create' }).disabled).toBe(true);
  });
  await user.keyboard('{Enter}');
  fireEvent.click(within(dialog()).getByRole('button', { name: 'Create' }));
  expect(server.count('POST /api/folders')).toBe(1);
  held.release(json({ id: 'dir:notes/retros' }));
  await vi.waitFor(closed);
});

test('FV-15 Move offers the space root and every folder or page outside this folder, never this folder or anything under it', async () => {
  await open();
  await openDialog(userEvent.setup(), 'Move folder');

  const options = within(dialog())
    .getAllByRole('option')
    .map((option) => option.textContent);

  expect(options[0]).toBe('Space root');
  expect(options).toEqual(expect.arrayContaining(['docs', 'docs/archive', 'docs/guide', 'empty', 'notes-old']));
  expect(options.filter((path) => path === 'notes' || path?.startsWith('notes/'))).toEqual([]);
});

test('FV-15 Move sends the chosen destination, refreshes every query and goes to the space root', async () => {
  const { server, handle } = await open({ 'POST /api/nodes/dir%3Anotes/move': () => json({ ok: true }) });
  const user = userEvent.setup();
  await openDialog(user, 'Move folder');
  await user.selectOptions(within(dialog()).getByRole('combobox', { name: 'Destination' }), 'docs');
  await user.click(within(dialog()).getByRole('button', { name: 'Move' }));
  await vi.waitFor(() => {
    expect(handle.navigations).toEqual(['/s/eng']);
  });
  expect(server.bodies['POST /api/nodes/dir%3Anotes/move']).toEqual({ destination: 'dir:docs' });
  await vi.waitFor(() => {
    expect(server.count(TREE)).toBe(2);
    expect(server.count(NODE)).toBe(2);
  });
  closed();
});

test('FV-15 Move to the space root sends the space slug as the destination', async () => {
  const { server } = await open({ 'POST /api/nodes/dir%3Anotes/move': () => json({ ok: true }) });
  const user = userEvent.setup();
  await openDialog(user, 'Move folder');
  await user.click(within(dialog()).getByRole('button', { name: 'Move' }));
  await vi.waitFor(() => {
    expect(server.bodies['POST /api/nodes/dir%3Anotes/move']).toEqual({ destination: 'eng' });
  });
});

test('FV-15 a refused Move leaves the dialog open and usable, shows the server error and does not navigate', async () => {
  const { server, handle } = await open({ 'POST /api/nodes/dir%3Anotes/move': () => json({ error: 'You cannot move into that folder' }, 403) });
  const user = userEvent.setup();
  await openDialog(user, 'Move folder');
  await user.selectOptions(within(dialog()).getByRole('combobox', { name: 'Destination' }), 'docs');
  await user.click(within(dialog()).getByRole('button', { name: 'Move' }));
  expect((await within(dialog()).findByRole('alert')).textContent).toBe('You cannot move into that folder');
  expect(within(dialog()).getByRole<HTMLButtonElement>('button', { name: 'Move' }).disabled).toBe(false);
  expect(within(dialog()).getByRole<HTMLSelectElement>('combobox', { name: 'Destination' }).value).toBe('dir:docs');
  expect(handle.navigations).toEqual([]);
  server.handlers['POST /api/nodes/dir%3Anotes/move'] = () => json({ ok: true });
  await user.click(within(dialog()).getByRole('button', { name: 'Move' }));
  await vi.waitFor(() => {
    expect(handle.navigations).toEqual(['/s/eng']);
  });
});

test('FV-16 opening Delete asks first: it warns, targets nothing yet, and Cancel deletes nothing', async () => {
  const { server } = await open({ 'DELETE /api/nodes/dir%3Anotes': () => json({ ok: true }) });
  const user = userEvent.setup();
  await openDialog(user, 'Delete folder');
  expect(within(dialog()).getByRole('heading', { name: 'Delete this folder and all its contents?' })).toBeTruthy();
  expect(within(dialog()).getByText('Every page below this folder will move to the trash. Restoring it creates fresh nodes with current access.')).toBeTruthy();
  expect(server.count('DELETE /api/nodes/dir%3Anotes')).toBe(0);
  await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
  await vi.waitFor(closed);
  expect(server.count('DELETE /api/nodes/dir%3Anotes')).toBe(0);
  expect(screen.getByRole('heading', { level: 1, name: 'Meeting notes' })).toBeTruthy();
});

test('FV-16 and FV-17 confirmed Delete is busy once, removes this folder, refreshes and goes to the space root', async () => {
  const held = hold();
  const { server, handle } = await open({ 'DELETE /api/nodes/dir%3Anotes': () => held.response });
  const user = userEvent.setup();
  await openDialog(user, 'Delete folder');
  await user.click(within(dialog()).getByRole('button', { name: 'Delete folder' }));
  const busy = await within(dialog()).findByRole<HTMLButtonElement>('button', { name: 'Please wait…' });
  expect(busy.disabled).toBe(true);
  fireEvent.click(busy);
  fireEvent.click(busy);
  expect(within(dialog()).getByRole<HTMLButtonElement>('button', { name: 'Cancel' }).disabled).toBe(false);
  held.release(json({ ok: true }));
  await vi.waitFor(() => {
    expect(handle.navigations).toEqual(['/s/eng']);
  });
  expect(server.count('DELETE /api/nodes/dir%3Anotes')).toBe(1);
  await vi.waitFor(() => {
    expect(server.count(TREE)).toBe(2);
  });
  closed();
});

test('FV-16 a refused Delete keeps the folder, shows the error in the dialog, and a retry can delete', async () => {
  const { server, handle } = await open({ 'DELETE /api/nodes/dir%3Anotes': () => json({ error: 'You cannot delete this folder' }, 403) });
  const user = userEvent.setup();
  await openDialog(user, 'Delete folder');
  await user.click(within(dialog()).getByRole('button', { name: 'Delete folder' }));
  expect((await within(dialog()).findByRole('alert')).textContent).toBe('You cannot delete this folder');
  expect(within(dialog()).getByRole<HTMLButtonElement>('button', { name: 'Delete folder' }).disabled).toBe(false);
  expect(handle.navigations).toEqual([]);
  server.handlers['DELETE /api/nodes/dir%3Anotes'] = () => json({ ok: true });
  await user.click(within(dialog()).getByRole('button', { name: 'Delete folder' }));
  await vi.waitFor(() => {
    expect(handle.navigations).toEqual(['/s/eng']);
  });
});

test('FV-17 an error of an earlier try is gone when the dialog is opened again', async () => {
  await open({ 'DELETE /api/nodes/dir%3Anotes': () => json({ error: 'You cannot delete this folder' }, 403) });
  const user = userEvent.setup();
  await openDialog(user, 'Delete folder');
  await user.click(within(dialog()).getByRole('button', { name: 'Delete folder' }));
  await within(dialog()).findByRole('alert');
  await user.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
  await vi.waitFor(closed);
  await openDialog(user, 'Delete folder');
  expect(within(dialog()).queryByRole('alert')).toBeNull();
});

test('FV-15 a nested folder may move up into its parent or sideways, but not into itself or below itself', async () => {
  serve({ [TREE]: () => json({ tree: tree() }), 'GET /api/nodes/dir%3Anotes%2Farchive': () => json(info('dir:notes/archive', owner)) });
  handles.push(startFolder(client(), { space: 'eng', path: 'notes/archive' }));
  await openDialog(userEvent.setup(), await screen.findByRole('button', { name: 'Move folder' }).then(() => 'Move folder'));

  const options = within(dialog())
    .getAllByRole('option')
    .map((option) => option.textContent);

  expect(options).toEqual(expect.arrayContaining(['Space root', 'notes', 'notes/plan', 'docs', 'docs/archive', 'notes-old']));
  expect(options.filter((path) => path === 'notes/archive' || path?.startsWith('notes/archive/'))).toEqual([]);
});
