// @vitest-environment jsdom
/**
 * The Apply access file dialog on the admin Access page, through the real AccessAdmin page with a fake server
 * that keeps the access matrix and applies an accepted batch the way the server does.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import type { AccessMatrix } from '@shared/accessBatch';
import { ToastProvider } from '../../ui/Toast';
import { AccessAdmin } from './AccessAdmin';

beforeAll(async () => { await i18next.changeLanguage('en'); });

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

let currentUser = { id: 'admin-1', name: 'Admin One', email: 'admin@t.local', isAdmin: true, createdAt: '' };

vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ user: currentUser, memberships: {}, logout: () => {}, loggingOut: false }) }));

type Grant = AccessMatrix['spaces'][number]['grants'][number];

const startMatrix = (): AccessMatrix => ({
  groups: [
    { id: 'everyone', name: 'Everyone' },
    { id: 'g-devops', name: 'AWS-SSO-devops' },
    { id: 'g-sales', name: 'AWS-SSO-sales' },
    { id: 'g-contractors', name: 'Contractors' },
  ],
  spaces: [
    { id: 'devops', name: 'DevOps', kind: 'team', grants: [{ type: 'user', id: 'u-ada', role: 'manager' }, { type: 'group', id: 'g-contractors', role: 'editor' }] },
    { id: 'products', name: 'Products', kind: 'team', grants: [{ type: 'group', id: 'g-devops', role: 'viewer' }, { type: 'group', id: 'g-sales', role: 'commenter' }] },
  ],
});

// Against startMatrix(): add devops/devops=editor, change products/sales commenter->viewer, remove products/devops.
const FILE = 'spaces:\n  devops:\n    editor: [AWS-SSO-devops]\n  products:\n    viewer: [AWS-SSO-sales]\n';

const FILE_CHANGES = [
  { space: 'devops', subject: { type: 'group', id: 'g-devops' }, role: 'editor' },
  { space: 'products', subject: { type: 'group', id: 'g-devops' }, role: 'none' },
  { space: 'products', subject: { type: 'group', id: 'g-sales' }, role: 'viewer' },
];

const json = (body: unknown, status = 200) => ({ ok: status < 300, status, json: () => Promise.resolve(body) }) as Response;

type Reply = 'accept' | 'refuse' | 'network' | 'hold';

function startServer(reply: Reply = 'accept') {
  const server = { matrix: startMatrix(), posts: [] as { changes: { space: string; subject: { type: string; id: string }; role: string }[] }[], reply, release: () => {} };
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);

    if (url === '/api/admin/access/matrix') return json(structuredClone(server.matrix));

    if (url === '/api/users') return json({ users: [{ id: 'u-ada', name: 'Ada Lovelace', email: 'ada@t.local', isAdmin: false, disabled: false, createdAt: '' }] });

    if (url === '/api/admin/access/batch' && init?.method === 'POST') {
      server.posts.push(JSON.parse(String(init.body)));
      const { changes } = server.posts.at(-1)!;

      if (server.reply === 'network') throw new TypeError('Failed to fetch');

      if (server.reply === 'hold') await new Promise<void>(r => { server.release = r; });

      if (server.reply === 'refuse') return json({ ok: false, refusals: [{ index: 1, reason: 'Space is archived' }] });

      for (const s of server.matrix.spaces) for (const c of changes.filter(c => c.space === s.id)) {
        s.grants = s.grants.filter(x => !(x.type === c.subject.type && x.id === c.subject.id));

        if (c.role !== 'none') s.grants.push({ type: c.subject.type as Grant['type'], id: c.subject.id, role: c.role as Grant['role'] });
      }

      return json({ ok: true });
    }

    return json({ error: 'not found' }, 404);
  }));

  return server;
}

function renderPage(entry = '/admin/access') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(<QueryClientProvider client={queryClient}><ToastProvider><MemoryRouter initialEntries={[entry]}><AccessAdmin /></MemoryRouter></ToastProvider></QueryClientProvider>);
}

async function openDialog(entry?: string) {
  renderPage(entry);
  fireEvent.click(await screen.findByRole('button', { name: 'Apply access file' }));

  return screen.findByRole('textbox', { name: 'Access file' }) as Promise<HTMLTextAreaElement>;
}

const type = async (box: HTMLTextAreaElement, text: string) => { await screen.findByRole('textbox', { name: 'Access file' }); fireEvent.change(box, { target: { value: text } }); };

const applyButton = () => screen.getByRole('button', { name: /^Apply \d+ changes?$|^Applying/ });

const isOff = (el: HTMLElement) => (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true';

const previewRows = async () => within(await screen.findByRole('region', { name: 'Changes' })).getAllByRole('row').slice(1).map(r => within(r).getAllByRole('cell').map(c => c.textContent));

const pickFile = (name: string, text: string) => {
  const input = document.querySelector('input[type=file]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File([text], name, { type: 'text/yaml' })] } });
};

describe('Apply access file: preview and one atomic Apply', () => {
  it('F7: Apply sends one request whose changes are exactly the previewed rows, and a double press sends no second', async () => {
    const server = startServer('hold');
    const box = await openDialog();
    await type(box, FILE);
    expect(await previewRows()).toEqual([
      ['DevOps', 'AWS-SSO-devops', '—', 'editor', 'Add'],
      ['Products', 'AWS-SSO-devops', 'viewer', '—', 'Remove'],
      ['Products', 'AWS-SSO-sales', 'commenter', 'viewer', 'Change'],
    ]);
    expect(screen.getByText('1 to add · 1 to change · 1 to remove')).toBeTruthy();
    fireEvent.click(applyButton());
    fireEvent.click(applyButton());
    await waitFor(() => expect(server.posts).toHaveLength(1));
    server.release();
    await screen.findByText(/Access now matches the file/);
    expect(server.posts).toHaveLength(1);
    expect(server.posts[0]).toEqual({ changes: FILE_CHANGES });
  });

  it('F7: the sent changes never include the unnamed group or the user grant that the matrix holds', async () => {
    const server = startServer();
    await type(await openDialog(), FILE);
    fireEvent.click(await screen.findByRole('button', { name: 'Apply 3 changes' }));
    await screen.findByText(/Access now matches the file/);
    expect(server.posts[0].changes.some(c => c.subject.id === 'g-contractors' || c.subject.id === 'u-ada' || c.subject.type !== 'group')).toBe(false);
    expect(server.matrix.spaces[0].grants).toContainEqual({ type: 'user', id: 'u-ada', role: 'manager' });
    expect(server.matrix.spaces[0].grants).toContainEqual({ type: 'group', id: 'g-contractors', role: 'editor' });
  });

  it('F8: a refused batch shows the refusal next to its change, claims no success, and the matrix is unchanged', async () => {
    const server = startServer('refuse');
    await type(await openDialog(), FILE);
    fireEvent.click(await screen.findByRole('button', { name: 'Apply 3 changes' }));
    const alert = await screen.findByText(/Nothing was applied\. Refused/);
    expect(within(alert.closest('[role=alert]') as HTMLElement).getByText('AWS-SSO-devops on Products: Space is archived')).toBeTruthy();
    expect(screen.queryByText(/Access now matches the file/)).toBeNull();
    expect(screen.queryByText(/^Applied /)).toBeNull();
    expect(server.matrix).toEqual(startMatrix());
  });

  it('F8: a lost request claims no success either', async () => {
    const server = startServer('network');
    await type(await openDialog(), FILE);
    fireEvent.click(await screen.findByRole('button', { name: 'Apply 3 changes' }));
    expect((await screen.findByText(/Nothing was applied: /)).getAttribute('role') ?? 'alert').toBe('alert');
    expect(screen.queryByText(/Access now matches the file/)).toBeNull();
    expect(server.matrix).toEqual(startMatrix());
  });

  it('F5: with any error, Apply is off, the error shows, and pressing it sends nothing', async () => {
    const server = startServer();
    await type(await openDialog(), FILE + '  finance:\n    editor: [AWS-SSO-devops]\n');
    expect((await screen.findByRole('alert')).textContent).toContain('spaces.finance');
    const button = applyButton();
    expect(isOff(button)).toBe(true);
    fireEvent.click(button);
    expect(server.posts).toHaveLength(0);
    expect(screen.queryByRole('region', { name: 'Changes' })).toBeNull();
  });

  it('F3: a file that already matches says so and Apply is off', async () => {
    const server = startServer();
    server.matrix.spaces[0].grants.push({ type: 'group', id: 'g-devops', role: 'editor' });
    server.matrix.spaces[1].grants = [{ type: 'group', id: 'g-sales', role: 'viewer' }];
    await type(await openDialog(), FILE);
    expect(await screen.findByText('Access already matches the file.')).toBeTruthy();
    expect(isOff(applyButton())).toBe(true);
    expect(server.posts).toHaveLength(0);
  });
});

describe('Apply access file: picking a file', () => {
  it('F11: a picked file\'s text fills the box and reaches the preview', async () => {
    startServer();
    const box = await openDialog();
    pickFile('access.yaml', FILE);
    await waitFor(() => expect(box.value).toBe(FILE));
    expect((await previewRows()).map(r => r.slice(0, 2).join('/'))).toEqual(['DevOps/AWS-SSO-devops', 'Products/AWS-SSO-devops', 'Products/AWS-SSO-sales']);
  });

  it('F11: picking a second file replaces the first file\'s text and preview', async () => {
    startServer();
    const box = await openDialog();
    pickFile('first.yaml', FILE);
    await waitFor(() => expect(box.value).toBe(FILE));
    const second = 'spaces:\n  products:\n    manager: [AWS-SSO-sales]\n';
    pickFile('second.yml', second);
    await waitFor(() => expect(box.value).toBe(second));
    expect(await previewRows()).toEqual([['Products', 'AWS-SSO-sales', 'commenter', 'manager', 'Change']]);
  });
});

describe('Apply access file: the page after Apply and who gets the button', () => {
  it('F9: after a successful Apply the Spaces tab shows the new roles without a reload', async () => {
    startServer();
    await type(await openDialog(), FILE);
    fireEvent.click(await screen.findByRole('button', { name: 'Apply 3 changes' }));
    await screen.findByText(/Access now matches the file/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' }).at(-1)!);
    fireEvent.click(await screen.findByRole('button', { name: /DevOps/ }));
    await waitFor(() => expect((screen.getByRole('combobox', { name: 'DevOps, AWS-SSO-devops' }) as HTMLSelectElement).value).toBe('editor'));
    fireEvent.click(screen.getByRole('button', { name: /Products/ }));
    expect(screen.queryByRole('combobox', { name: 'Products, AWS-SSO-devops' })).toBeNull();
    expect((screen.getByRole('combobox', { name: 'Products, AWS-SSO-sales' }) as HTMLSelectElement).value).toBe('viewer');
  });

  it('F9: after a successful Apply the Grid tab shows the new roles without a reload', async () => {
    startServer();
    const box = await openDialog('/admin/access?tab=grid');
    // The open dialog hides the page behind it from the accessibility tree, so look at the grid with hidden: true.
    const role = async (name: string) => ((await screen.findByRole('combobox', { name, hidden: true })) as HTMLSelectElement).value;
    expect(await role('Products, AWS-SSO-devops')).toBe('viewer');
    await type(box, FILE);
    fireEvent.click(await screen.findByRole('button', { name: 'Apply 3 changes' }));
    await screen.findByText(/Access now matches the file/);
    await waitFor(async () => expect(await role('Products, AWS-SSO-devops')).toBe('none'));
    expect(await role('DevOps, AWS-SSO-devops')).toBe('editor');
    expect(await role('Products, AWS-SSO-sales')).toBe('viewer');
  });

  it('F10: an instance admin sees the Apply access file button', async () => {
    startServer();
    renderPage();
    expect(await screen.findByRole('button', { name: 'Apply access file' })).toBeTruthy();
  });

  it('F10: a non-admin gets the no-access message and no Apply access file button', () => {
    startServer();
    currentUser = { ...currentUser, id: 'u-2', name: 'Regular', isAdmin: false };

    try {
      renderPage();
      expect(screen.getByText("You don't have access to this page.")).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Apply access file' })).toBeNull();
    } finally { currentUser = { ...currentUser, id: 'admin-1', name: 'Admin One', isAdmin: true }; }
  });
});
