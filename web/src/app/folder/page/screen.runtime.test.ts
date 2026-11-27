// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { client, docs, emptyDir, info, node, notes, notesOld, owner, tree } from './acceptance.steps';
import { json, serve, startFolder } from './runtime.steps';

const handles: ReturnType<typeof startFolder>[] = [];

const mount = (path: string, options: { space?: string; member?: boolean; client?: ReturnType<typeof client> } = {}) => {
  const handle = startFolder(options.client ?? client(), {
    space: options.space ?? 'eng',
    path,
    ...(options.member === undefined ? {} : { member: options.member }),
  });

  handles.push(handle);

  return handle;
};

beforeEach(async () => {
  await i18next.changeLanguage('en');
});

afterEach(() => {
  for (const handle of handles.splice(0)) handle.dispose();
  vi.unstubAllGlobals();
});

const TREE = 'GET /api/spaces/eng/tree';

const NODE = (id: string) => `GET /api/nodes/${encodeURIComponent(id)}`;

const labels = () => screen.getAllByRole('listitem').map((item) => item.textContent);

test('FV-01 a folder shows loading until its single tree request answers, then the listing with no second request', async () => {
  let release: (response: Response) => void = () => undefined;

  const server = serve({
    [TREE]: () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      }),
  });

  mount('notes');
  await vi.waitFor(() => {
    expect(server.count(TREE)).toBe(1);
  });
  expect(screen.getByText('Loading…')).toBeTruthy();
  expect(screen.queryByRole('heading')).toBeNull();
  expect(screen.queryAllByRole('listitem')).toEqual([]);
  release(json({ tree: tree() }));
  expect(await screen.findByRole('heading', { level: 1, name: 'Meeting notes' })).toBeTruthy();
  expect(screen.queryByText('Loading…')).toBeNull();
  expect(server.count(TREE)).toBe(1);
});

test('FV-04 a space the server does not know is the space 404, with no request for access', async () => {
  serve({ [TREE]: () => json({ error: 'No such space' }, 404) });
  mount('notes', { space: 'eng' });
  expect(await screen.findByText('404')).toBeTruthy();
  expect(screen.getByText('Space "eng" not found.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Request access' })).toBeNull();
});

test.each([
  ['a folder that is not in the tree', 'missing/folder'],
  ['a path that is a page, not a folder', 'notes/plan.md'],
])('FV-04 %s is the folder 404, not a listing', async (_name, path) => {
  serve({ [TREE]: () => json({ tree: tree() }) });
  mount(path);
  expect(await screen.findByText('404')).toBeTruthy();
  expect(screen.getByText(/^No such folder/)).toBeTruthy();
  expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
});

test('FV-04 a server error offers the existing retry, and the retry reads the tree again', async () => {
  const server = serve({ [TREE]: () => json({ error: 'database down' }, 500) });
  mount('notes');
  expect(await screen.findByText(/Could not load the folder\./)).toBeTruthy();
  expect(screen.queryByText('404')).toBeNull();
  server.handlers[TREE] = () => json({ tree: tree() });
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByRole('heading', { level: 1, name: 'Meeting notes' })).toBeTruthy();
  expect(server.count(TREE)).toBe(2);
});

test('FV-04 a network failure is the retry screen, not a 404 or an empty folder', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
  mount('notes');
  expect(await screen.findByRole('button', { name: 'Retry' })).toBeTruthy();
  expect(screen.queryByTestId('empty-state')).toBeNull();
});

test.each<[string, unknown]>([
  ['an empty object', {}],
  ['a bare array', []],
  ['null', null],
  ['a tree that is not a list', { tree: 'notes' }],
  ['a node with no id', { tree: [{ ...notes, id: undefined }] }],
  ['a node with a numeric title', { tree: [{ ...notes, title: 7 }] }],
])('FV-05 %s is a load failure, never an empty or valid folder', async (_name, body) => {
  serve({ [TREE]: () => json(body) });
  mount('notes');
  expect(await screen.findByText(/Could not load the folder\./)).toBeTruthy();
  expect(screen.queryByTestId('empty-state')).toBeNull();
  expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
});

test('FV-05 an empty tree is a valid answer that holds no such folder', async () => {
  serve({ [TREE]: () => json({ tree: [] }) });
  mount('notes');
  expect(await screen.findByText(/^No such folder/)).toBeTruthy();
});

test.each<[string, unknown, string]>([
  ['the whole space nested under one root folder', { tree: [node({ id: 'dir:', path: '', kind: 'folder', title: 'Eng', children: tree() })] }, 'notes'],
  [
    'the root index as a separate home field plus extra fields',
    { tree: tree(), home: node({ id: 'p-home', path: 'index.md', title: 'Home' }), generatedAt: 'now' },
    'notes',
  ],
  ['extra fields on nodes', { tree: tree().map((item) => ({ ...item, futureField: { a: 1 } })) }, 'docs'],
])('FV-05 both documented tree shapes stay valid: %s', async (_name, body, path) => {
  serve({ [TREE]: () => json(body) });
  mount(path);
  expect(await screen.findByRole('heading', { level: 1, name: path === 'notes' ? 'Meeting notes' : 'Documentation' })).toBeTruthy();
});

test('FV-06 a nested folder is found by its full path, not by the first folder with the same title or name', async () => {
  serve({ [TREE]: () => json({ tree: tree() }) });
  mount('docs/archive');
  expect(await screen.findByRole('heading', { level: 1, name: 'Archive' })).toBeTruthy();
  expect(labels()).toEqual(['Legacy guide']);
});

test('FV-08 children keep the order the tree gives them: a folder is not moved to the top or the end', async () => {
  const ordered = node({
    id: 'dir:ordered',
    path: 'ordered',
    kind: 'folder',
    title: 'Ordered',
    children: [
      node({ id: 'zulu', path: 'ordered/zulu.md', title: 'Zulu', order: 10 }),
      node({ id: 'dir:ordered/mid', path: 'ordered/mid', kind: 'folder', title: 'Middle folder', order: 20 }),
      node({ id: 'alpha', path: 'ordered/alpha.md', title: 'Alpha', order: 30 }),
    ],
  });

  serve({ [TREE]: () => json({ tree: [ordered, emptyDir] }) });
  mount('ordered');
  await screen.findByRole('heading', { level: 1, name: 'Ordered' });
  expect(labels()).toEqual(['Zulu', 'Middle folder', 'Alpha']);
});

test('FV-08 an empty folder shows its empty state and no list', async () => {
  serve({ [TREE]: () => json({ tree: tree() }) });
  mount('empty');
  expect(await screen.findByTestId('empty-state')).toBeTruthy();
  expect(screen.getByText('Pages and folders in this space appear here.')).toBeTruthy();
  expect(screen.queryByRole('list')).toBeNull();
});

test('FV-08 siblings with the same title show their file names, and the title attribute tells them apart', async () => {
  const twins = node({
    id: 'dir:twins',
    path: 'twins',
    kind: 'folder',
    title: 'Twins',
    children: [
      node({ id: 'q1', path: 'twins/plan-q1.md', title: 'Plan', order: 10 }),
      node({ id: 'q2', path: 'twins/plan-q2.md', title: 'plan', order: 20 }),
      node({ id: 'solo', path: 'twins/notes.md', title: 'Notes', order: 30 }),
    ],
  });

  serve({ [TREE]: () => json({ tree: [twins] }) });
  mount('twins');
  await screen.findByRole('heading', { level: 1, name: 'Twins' });
  expect(labels()).toEqual(['plan-q1', 'plan-q2', 'Notes']);
  expect(screen.getByText('plan-q1').getAttribute('title')).toBe('Plan · twins/plan-q1.md');
  expect(screen.getByText('plan-q2').getAttribute('title')).toBe('plan · twins/plan-q2.md');
  expect(screen.getByText('Notes').getAttribute('title')).toBe('Notes');
});

test('FV-07 a row opens a page by its id and a folder by its full path, by pointer and by keyboard', async () => {
  serve({ [TREE]: () => json({ tree: tree() }) });
  const handle = mount('notes');
  await screen.findByRole('heading', { level: 1, name: 'Meeting notes' });
  fireEvent.click(screen.getByRole('button', { name: 'Budget' }));
  fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
  await vi.waitFor(() => {
    expect(handle.navigations).toEqual(['/s/eng/p/p-table', '/s/eng/d/notes/archive']);
  });
  const user = userEvent.setup();
  screen.getByRole('button', { name: 'Quarterly plan' }).focus();
  await user.keyboard('{Enter}');
  screen.getByRole('button', { name: 'Roadmap' }).focus();
  await user.keyboard(' ');
  await vi.waitFor(() => {
    expect(handle.navigations.slice(2)).toEqual(['/s/eng/p/p-plan', '/s/eng/p/p-board']);
  });
});

test('FV-10 a nested entry named _templates is listed; only the root templates folder is hidden from the root listing', async () => {
  const nested = node({
    id: 'dir:tools',
    path: 'tools',
    kind: 'folder',
    title: 'Tools',
    children: [node({ id: 'dir:tools/_templates', path: 'tools/_templates', kind: 'folder', title: '_templates' })],
  });

  const root = node({
    id: 'dir:',
    path: '',
    kind: 'folder',
    title: 'Eng',
    children: [nested, node({ id: 'dir:_templates', path: '_templates', kind: 'folder', title: '_templates' }), docs],
  });

  serve({ [TREE]: () => json({ tree: [root] }) });
  mount('tools');
  await screen.findByRole('heading', { level: 1, name: 'Tools' });
  expect(labels()).toEqual(['_templates']);
});

test('FV-12 no action shows while the node answer is pending, then exactly the actions the answer allows', async () => {
  let release: (response: Response) => void = () => undefined;

  const server = serve({
    [TREE]: () => json({ tree: tree() }),
    [NODE('dir:notes')]: () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      }),
  });

  mount('notes');
  await screen.findByRole('heading', { level: 1, name: 'Meeting notes' });
  await vi.waitFor(() => {
    expect(server.count(NODE('dir:notes'))).toBe(1);
  });

  for (const name of ['New page', 'New folder', 'Access', 'Move folder', 'Delete folder']) expect(screen.queryByRole('button', { name })).toBeNull();
  release(json(info('dir:notes', { create: true, move: false, delete: true })));
  expect(await screen.findByRole('button', { name: 'Access' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'New page' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'New folder' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Delete folder' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Move folder' })).toBeNull();
});

test.each<[string, () => Response]>([
  ['a refused node read', () => json({ error: 'forbidden' }, 403)],
  ['a node read that fails', () => json({ error: 'boom' }, 500)],
  ['a node answer of the wrong shape', () => json({ can: 'yes' })],
])('FV-12 %s grants no action, offers no retry loop, and keeps the listing', async (_name, answer) => {
  const server = serve({ [TREE]: () => json({ tree: tree() }), [NODE('dir:notes')]: answer });
  mount('notes');
  await screen.findByRole('heading', { level: 1, name: 'Meeting notes' });
  await vi.waitFor(() => {
    expect(server.count(NODE('dir:notes'))).toBe(1);
  });
  await new Promise((resolve) => setTimeout(resolve, 50));

  for (const name of ['New page', 'New folder', 'Access', 'Move folder', 'Delete folder']) expect(screen.queryByRole('button', { name })).toBeNull();
  expect(server.count(NODE('dir:notes'))).toBe(1);
  expect(screen.getByRole('button', { name: 'Budget' })).toBeTruthy();
});

test('FV-12 a viewer sees Access alone, and a folder answer without move or delete grants none', async () => {
  serve({ [TREE]: () => json({ tree: tree() }), [NODE('dir:notes')]: () => json(info('dir:notes', {})) });
  mount('notes');
  expect(await screen.findByRole('button', { name: 'Access' })).toBeTruthy();
  expect(screen.queryAllByRole('button', { name: /^(New|Move|Delete)/ })).toEqual([]);
});

test('FV-13 an owner of a folder sees every action', async () => {
  serve({ [TREE]: () => json({ tree: tree() }), [NODE('dir:notes')]: () => json(info('dir:notes', owner)) });
  mount('notes');

  for (const name of ['New page', 'New folder', 'Access', 'Move folder', 'Delete folder']) expect(await screen.findByRole('button', { name })).toBeTruthy();
});

test('FV-03 a 403 shows the no access screen with a request button for a non-member, and no rows', async () => {
  const server = serve({
    [TREE]: () => json({ error: 'forbidden' }, 403),
    'GET /api/spaces': () => json({ spaces: [{ slug: 'eng', name: 'Eng', pageCount: 3 }], firstRun: false }),
  });

  mount('notes', { member: false });
  expect(await screen.findByRole('heading', { level: 1, name: 'No access' })).toBeTruthy();
  expect(await screen.findByRole('button', { name: 'Request access' })).toBeTruthy();
  expect(screen.queryByText('404')).toBeNull();
  expect(screen.queryAllByRole('listitem')).toEqual([]);
  expect(server.count(TREE)).toBe(1);
});

test('FV-03 a 403 for a member offers no space-level request', async () => {
  serve({ [TREE]: () => json({ error: 'forbidden' }, 403) });
  mount('notes', { member: true });
  expect(await screen.findByRole('heading', { level: 1, name: 'No access' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Request access' })).toBeNull();
});

test('FV-03 a tree that turns to 403 after rows were shown removes the rows at once', async () => {
  const shared = client();

  const server = serve({
    [TREE]: () => json({ tree: tree() }),
    [NODE('dir:notes')]: () => json(info('dir:notes', owner)),
    'GET /api/spaces': () => json({ spaces: [], firstRun: false }),
  });

  mount('notes', { client: shared });
  await screen.findByRole('button', { name: 'Budget' });
  server.handlers[TREE] = () => json({ error: 'forbidden' }, 403);
  await shared.invalidateQueries({ queryKey: ['tree', 'eng'] });
  expect(await screen.findByRole('heading', { level: 1, name: 'No access' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Budget' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'New folder' })).toBeNull();
});

test('FV-12 the listing of another folder is never drawn under this folder when the tree has no such folder any more', async () => {
  const shared = client();
  const server = serve({ [TREE]: () => json({ tree: tree() }), [NODE('dir:notes')]: () => json(info('dir:notes', owner)) });
  mount('notes', { client: shared });
  await screen.findByRole('button', { name: 'Budget' });
  server.handlers[TREE] = () => json({ tree: [docs, notesOld] });
  await shared.invalidateQueries({ queryKey: ['tree', 'eng'] });
  expect(await screen.findByText(/^No such folder/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Budget' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Delete folder' })).toBeNull();
});
