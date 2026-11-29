import { vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useParams } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PublicPagePayload, PublicSiteInfo, TreeNode } from '@shared/contracts';
import { PublicSiteView } from './PublicSiteView';

export const SITE: PublicSiteInfo = {
  space: 'docs',
  name: 'Docs',
  allowDownload: false,
  allowAssistant: false,
  mode: 'path',
  homePageId: 'p1',
  instanceUrl: 'https://sotai.example.com',
  title: null,
  tagline: null,
  lang: null,
  logoUrl: null,
  faviconUrl: null,
  cssUrl: null,
  canonicalBase: 'https://sotai.example.com/public/docs',
  indexing: true,
};

export function node(id: string, title: string, children: TreeNode[] = [], path = `${id}.md`): TreeNode {
  return { id, space: 'docs', path, kind: 'doc', title, order: 0, status: 'published', updatedAt: '2026-10-13T00:00:00Z', children };
}

export const TREE: TreeNode[] = [node('p1', 'Guide', [node('p2', 'Install', [], 'guide/install.md')], 'guide.md'), node('p3', 'Reference')];

export function pagePayload(id: string, title: string, markdown: string): PublicPagePayload {
  return {
    spaceName: 'Docs Space',
    page: { id, space: 'docs', path: `${id}.md`, kind: 'doc', title, order: 0, status: 'published', updatedAt: '2026-10-13T00:00:00Z', markdown },
  };
}

export const PAGES: Record<string, PublicPagePayload> = {
  p1: pagePayload('p1', 'Guide', '# Guide\n\nWelcome to the guide.'),
  p2: pagePayload('p2', 'Install', '# Install\n\nRun the installer.'),
  p3: pagePayload('p3', 'Reference', '# Reference\n\nAll the options.'),
};

/** Routes fetch by exact URL; anything not listed is a 404, like the real server for a page it will not show. */
export function stubFetch(extra: Record<string, unknown> = {}) {
  const fetchMock = vi.fn((input: unknown) => {
    const url = String(input);
    let body: unknown;

    if (url === '/api/public/spaces/docs/tree') body = { tree: TREE };
    else if (url in extra) body = extra[url];
    else {
      const match = /^\/api\/public\/spaces\/docs\/pages\/([^/?]+)$/.exec(url);
      body = match ? PAGES[match[1]] : undefined;
    }

    if (body === undefined) {
      return Promise.resolve({ ok: false, status: 404, statusText: '', json: () => Promise.resolve({ error: 'not found' }) });
    }

    return Promise.resolve({ ok: true, status: 200, statusText: '', headers: new Headers(), json: () => Promise.resolve(body) });
  });

  vi.stubGlobal('fetch', fetchMock);

  return fetchMock;
}

export function renderSite(site: PublicSiteInfo, initialPath: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const basePath = site.mode === 'host' ? '' : '/public/docs';

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path={basePath || '/'} element={<PublicSiteView site={site} />} />
          <Route path={`${basePath}/p/:id`} element={<RoutedView site={site} />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** The page route: the id comes from the URL, as in PublicSiteRoutes. */
function RoutedView({ site }: { site: PublicSiteInfo }) {
  const { id } = useParams();

  return <PublicSiteView site={site} pageId={id} />;
}

/** The left column. */
export function sidebar() {
  return screen.getByRole('complementary', { name: 'Docs' });
}

/** The pinned area at the bottom of the left column: the aside's last child. */
export function sidebarFooter() {
  return sidebar().lastElementChild as HTMLElement;
}

/** The top bar over the page. */
export function header() {
  return screen.getByRole('banner');
}

export function treeLinks() {
  const nav = screen.getByRole('navigation', { name: 'Pages' });

  return Array.from(nav.querySelectorAll('a'));
}
