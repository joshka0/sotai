// @vitest-environment jsdom
import { TestRouteProvider } from '../fk/root/testRoute';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import type { PageDoc, SpaceRole } from '@shared/contracts';
import { ToastProvider } from '../ui/Toast';
import { PageContent } from './PageContent';
import { SharedPageView } from '../share/SharedPageView';
import { PublicPageBody } from '../public/PublicPageBody';
import { tableRole } from './TablePageView';

/**
 * The table route is a thin React host: the page lookup, the role and the props the native table page gets.
 * What the native page does with them is covered by the scene and story tests in app/table/page and by the real-stack gate.
 *
 * Mocked: the native host (it embeds a Foldkit runtime and a collaboration socket, which jsdom cannot give), the prose editor and the board
 * (their absence shows that a table page does not fall through to them), and the auth provider (useSpaceRole throws outside a real one).
 */

type HostProps = { pageId: string; canEdit: boolean; space?: string; collabParams?: Record<string, string> };

let hostProps: HostProps | null = null;

let spaceRole: SpaceRole | undefined = 'editor';

let hint: { id: string; target: string } | null = null;

vi.mock('./NativeTableHost', () => ({
  default: (props: HostProps) => {
    hostProps = props;

    return <div data-testid="native-table-host" />;
  },
}));

vi.mock('../onboarding/Hint', () => ({
  Hint: (props: { id: string; target: string }) => {
    hint = props;

    return null;
  },
}));

vi.mock('../properties/PropertiesPanel', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../properties/PropertiesPanel')>()),
  PagePropertiesPopover: () => <div data-testid="properties-popover" />,
}));

vi.mock('../../editor', () => ({ PageEditor: () => <div data-testid="prose-editor" /> }));

vi.mock('../../diagrams', () => ({ BoardEditor: () => <div data-testid="board-editor" /> }));

vi.mock('../auth/AuthProvider', () => ({ useSpaceRole: () => spaceRole, useAuthOptional: () => null }));

const TABLE_META = { id: 'p1', space: 'sp', path: 'plan.table.md', title: 'Weekly plan', kind: 'table' as const };

/** Routes a request by URL, so a test can pin which endpoint answered what. */
function stubFetch(routes: { match: RegExp; status?: number; body?: unknown }[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: string) => {
      const route = routes.find((candidate) => candidate.match.test(String(input)));
      const status = route?.status ?? (route ? 200 : 404);

      return Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(route?.body ?? { error: 'not stubbed' }) });
    }),
  );
}

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

function renderPage(url = '/s/sp/p/p1') {
  return render(
    <QueryClientProvider client={client()}>
      <ToastProvider>
        <MemoryRouter initialEntries={[url]}>
          <TestRouteProvider>
            <Routes>
              <Route path="/s/:space/p/:id" element={<PageContent id="p1" space="sp" />} />
            </Routes>
          </TestRouteProvider>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  await i18next.changeLanguage('en');
  hostProps = null;
  hint = null;
  spaceRole = 'editor';
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('tableRole', () => {
  it.each([
    ['admin', 'admin'],
    ['editor', 'editor'],
    ['viewer', 'viewer'],
    [undefined, 'viewer'],
  ] as const)('TP-167 the space role %s gives the table role %s', (role, expected) => {
    expect(tableRole(role)).toBe(expected);
  });
});

describe('the ordinary page route, for a page of kind table', () => {
  it('TP-164/165 mounts the native table with the page, the space and edit rights, with the properties button above it and no outline', async () => {
    stubFetch([{ match: /\/api\/pages\/p1$/, body: { ...TABLE_META } }]);
    renderPage();
    await waitFor(() => expect(screen.getByTestId('native-table-host')).toBeTruthy());
    expect(hostProps).toMatchObject({ pageId: 'p1', canEdit: true, space: 'sp' });
    const [properties, host] = [screen.getByTestId('properties-popover'), screen.getByTestId('native-table-host')];
    expect(properties.compareDocumentPosition(host) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByTestId('prose-editor')).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Outline' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show outline' })).toBeNull();
  });

  it('TP-171 the onboarding hint for tables points at the table area the host renders', async () => {
    stubFetch([{ match: /\/api\/pages\/p1$/, body: { ...TABLE_META } }]);
    renderPage();
    await waitFor(() => expect(hint).toEqual({ id: 'table', target: '[data-onboarding-table]' }));
  });

  it.each([['viewer'], [undefined]] as const)('TP-167 a person with the role %s gets a table that cannot be edited', async (role) => {
    spaceRole = role;
    stubFetch([{ match: /\/api\/pages\/p1$/, body: { ...TABLE_META } }]);
    renderPage();
    await waitFor(() => expect(hostProps).not.toBeNull());
    expect(hostProps?.canEdit).toBe(false);
  });

  it('CONTROL: a doc page on the same route gets the prose editor and the outline, so the negatives above do not pass for any reason', async () => {
    stubFetch([{ match: /\/api\/pages\/p1$/, body: { ...TABLE_META, kind: 'doc', path: 'plan.md', markdown: '# H\n' } }]);
    renderPage();
    await waitFor(() => expect(screen.getByTestId('prose-editor')).toBeTruthy());
    expect(screen.queryByTestId('native-table-host')).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Outline' })).toBeTruthy();
  });

  it('TP-169 recovers the page from GET /api/tables/:id when the page lookup answers 400', async () => {
    stubFetch([
      { match: /\/api\/pages\/p1$/, status: 400, body: { error: 'page is not a board' } },
      { match: /\/api\/tables\/p1$/, body: { meta: TABLE_META, columns: [], views: [], rows: [] } },
    ]);
    renderPage();
    await waitFor(() => expect(screen.getByTestId('native-table-host')).toBeTruthy());
    expect(hostProps).toMatchObject({ pageId: 'p1', space: 'sp' });
  });

  it('TP-169 shows the error of the page lookup when the table lookup fails as well', async () => {
    stubFetch([
      { match: /\/api\/pages\/p1$/, status: 400, body: { error: 'page is not a board' } },
      { match: /\/api\/tables\/p1$/, status: 400, body: { error: 'page is not a data table' } },
    ]);
    renderPage();
    await waitFor(() => expect(screen.getByText(/page is not a board/)).toBeTruthy());
    expect(screen.queryByTestId('native-table-host')).toBeNull();
  });
});

describe('the share route and a public page', () => {
  it('TP-179/180 a share link opens the table as a viewer, joins with the token, and gives the host no space to ask for people in', async () => {
    stubFetch([{ match: /\/api\/share\/tok$/, body: { mode: 'edit', page: TABLE_META, spaceName: 'Space' } }]);
    render(
      <QueryClientProvider client={client()}>
        <MemoryRouter initialEntries={['/share/tok']}>
          <TestRouteProvider>
            <Routes>
              <Route path="/share/:token" element={<SharedPageView token="tok" />} />
            </Routes>
          </TestRouteProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('native-table-host')).toBeTruthy());
    expect(hostProps?.canEdit).toBe(false);
    expect(hostProps?.collabParams).toEqual({ share: 'tok' });
    expect(hostProps?.space).toBeUndefined();
  });

  it('TP-182 a table on a public site page opens as a viewer', async () => {
    const site = {
      space: 'sp',
      name: 'Space',
      allowDownload: false,
      allowAssistant: false,
      mode: 'path' as const,
      homePageId: null,
      instanceUrl: 'https://wiki.example.com',
    };

    render(
      <QueryClientProvider client={client()}>
        <MemoryRouter>
          <PublicPageBody site={site as never} page={{ ...TABLE_META } as unknown as PageDoc} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('native-table-host')).toBeTruthy());
    expect(hostProps).toMatchObject({ pageId: 'p1', canEdit: false });
    expect(hostProps?.collabParams).toBeUndefined();
  });
});
