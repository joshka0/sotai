// @vitest-environment jsdom
/**
 * Smoke coverage for the consolidated "Access" page (docs/spec-access.md §6):
 * the instance-admin gate and the three tabs (Spaces by default, People, Grid)
 * with the tab kept in the URL. A space row opens to its members, each with a
 * role select; its Space settings and Download ZIP links point at that space.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import type { AccessMatrixResponse } from '@shared/contracts';
import { ToastProvider } from '../../ui/Toast';
import { AccessAdmin } from './AccessAdmin';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ADMIN_USER = { id: 'admin-1', name: 'Admin One', email: 'admin@t.local', isAdmin: true, createdAt: '' };

const NON_ADMIN_USER = { id: 'u-2', name: 'Regular', email: 'reg@t.local', isAdmin: false, createdAt: '' };

let currentUser = ADMIN_USER;

vi.mock('../../auth/AuthProvider', () => ({
  useAuth: () => ({ user: currentUser, memberships: {}, logout: () => {}, loggingOut: false }),
}));

const MATRIX: AccessMatrixResponse = {
  users: [
    { id: 'admin-1', name: 'Admin One', email: 'admin@t.local', isAdmin: true, disabled: false },
    { id: 'u-3', name: 'Editor Person', email: 'editor@t.local', isAdmin: false, disabled: false },
    { id: 'u-4', name: 'Disabled Person', email: 'disabled@t.local', isAdmin: false, disabled: true },
  ],
  spaces: [
    { slug: 'eng', name: 'Engineering', visibility: 'private' },
    { slug: 'general', name: 'General', visibility: 'instance' },
  ],
  roles: { 'u-3': { eng: 'editor' } },
};

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) } as Response;
}

/** The grants of a space, from the fixture: each user's role there, and everyone can read an instance-visibility space. */
function matrixGrants(slug: string) {
  const people = Object.entries(MATRIX.roles).flatMap(([userId, bySpace]) => bySpace[slug] ? [{ type: 'user', id: userId, role: bySpace[slug] }] : []);
  const instanceWide = MATRIX.spaces.find((s) => s.slug === slug)?.visibility === 'instance' ? [{ type: 'group', id: 'everyone', role: 'viewer' }] : [];

  return [...instanceWide, ...people];
}

function stubApi(adminSpaces: unknown[] = []) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();

    if (url === '/api/space-directory') return jsonResponse({spaces:(adminSpaces.length?adminSpaces:MATRIX.spaces).map((s:any)=>({$: 'SpaceInfo',resource:s.slug,managers:[]}))});

    if (url === '/api/spaces') return jsonResponse({spaces:adminSpaces});

    if (url === '/api/admin/spaces') return jsonResponse(adminSpaces);

    if (url === '/api/admin/access/matrix') return jsonResponse({ groups: [{ id: 'everyone', name: 'Everyone' }], spaces: (adminSpaces.length ? adminSpaces : MATRIX.spaces).map((s: any) => ({ id: s.slug, name: s.name, grants: matrixGrants(s.slug) })) });

    if (url === '/api/users') return jsonResponse({ users: MATRIX.users.map((u) => ({ ...u, createdAt: '' })) });

    return jsonResponse({ error: 'not found' }, 404);
  });

  vi.stubGlobal('fetch', fetchMock);

  return fetchMock;
}

function Where() { return <output data-testid="location">{useLocation().search}</output>; }

function renderPage(entry = '/admin/access') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter initialEntries={[entry]}>
          <AccessAdmin />
          <Where />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const selectedTab = () => screen.getAllByRole('tab').filter((tab) => tab.getAttribute('aria-selected') === 'true').map((tab) => tab.textContent);

describe('AccessAdmin', () => {
  it('blocks a non-admin with the standard "no access" screen', () => {
    currentUser = NON_ADMIN_USER;
    stubApi();
    renderPage();
    expect(screen.getByText("You don't have access to this page.")).toBeTruthy();
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
  });

  it('an instance admin lands on the Spaces tab, which lists each space and not the people', async () => {
    currentUser = ADMIN_USER;
    stubApi();
    renderPage();

    expect(await screen.findByRole('button', { name: /Engineering/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /General.*everyone can read/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Engineering.*1 person · members only/ })).toBeTruthy();
    expect(screen.queryByText('Editor Person')).toBeNull();
    expect(selectedTab()).toEqual(['Spaces2']);
  });

  it('opening a space row shows who has a role there, each with a role select', async () => {
    currentUser = ADMIN_USER;
    stubApi();
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Engineering/ }));
    expect((screen.getByRole('combobox', { name: 'Engineering, Editor Person' }) as HTMLSelectElement).value).toBe('editor');
    expect((screen.getByRole('combobox', { name: 'Engineering, everyone' }) as HTMLSelectElement).value).toBe('none');
    expect(screen.queryByRole('combobox', { name: 'Engineering, Disabled Person' })).toBeNull();
  });

  it('the People tab lists every person, including a deactivated one, and puts the tab in the URL', async () => {
    currentUser = ADMIN_USER;
    stubApi();
    renderPage();

    fireEvent.click(await screen.findByRole('tab', { name: /^People/ }));
    expect(await screen.findByText('Editor Person')).toBeTruthy();
    expect(screen.getByText('Admin One', { selector: 'span' })).toBeTruthy();
    expect(screen.getByText(/disabled@t\.local.*Disabled/)).toBeTruthy();
    expect(selectedTab()).toEqual(['People3']);
    expect(screen.getByTestId('location').textContent).toBe('?tab=people');
    expect(screen.queryByRole('button', { name: /Engineering/ })).toBeNull();
  });

  it('opening ?tab=grid shows the matrix as a grid with one role select per space and person', async () => {
    currentUser = ADMIN_USER;
    stubApi();
    renderPage('/admin/access?tab=grid');

    const grid = await screen.findByRole('grid');
    expect(selectedTab()).toEqual(['Grid']);
    expect(await within(grid).findByRole('combobox', { name: 'Engineering, Editor Person' })).toBeTruthy();
    expect((within(grid).getByRole('combobox', { name: 'Engineering, Editor Person' }) as HTMLSelectElement).value).toBe('editor');
    expect(within(grid).getByRole('combobox', { name: 'General, Everyone' })).toBeTruthy();
  });

  it('an open space row links to that space\'s settings and ZIP export', async () => {
    currentUser = ADMIN_USER;
    stubApi([
      {
        slug: 'docs',
        name: 'Docs',
        pageCount: 12,
        members: [],
        visibility: 'private',
        adminCount: 0,
      },
    ]);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Docs/ }));
    expect((await screen.findByRole('link', { name: 'Space settings' })).getAttribute('href')).toBe('/s/docs/settings');
    expect(screen.getByRole('link', { name: 'Download ZIP' }).getAttribute('href')).toBe('/api/admin/spaces/docs/export.zip');
  });
});
