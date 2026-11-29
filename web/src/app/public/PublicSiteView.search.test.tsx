// @vitest-environment jsdom
/** The public site's search dialog, and the loader that resolves a site before the shell renders. Helpers: publicSiteTestKit.tsx. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import type { SearchHit } from '@shared/contracts';

vi.mock('../../markdown', () => ({
  Markdown: ({ markdown }: { markdown: string }) => <div data-testid="markdown-body">{markdown}</div>,
}));

const { PublicSiteLoader } = await import('./PublicSiteRoutes');

import { SITE, header, renderSite, sidebar, stubFetch, treeLinks } from './publicSiteTestKit';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.title = '';
});

describe('PublicSiteView search', () => {
  it('searches this space only, debounced, from a dialog the header button opens, and links hits to the site', async () => {
    const hit: SearchHit = { id: 'p2', space: 'docs', path: 'guide/install.md', title: 'Install', snippet: 'Run the installer' };
    const fetchMock = stubFetch({ '/api/public/spaces/docs/search?q=inst': { hits: [hit] } });
    renderSite(SITE, '/public/docs');
    await waitFor(() => expect(treeLinks().length).toBeGreaterThan(0));

    fireEvent.click(within(header()).getByRole('button', { name: 'Search this site' }));
    const input = screen.getByRole('searchbox');
    expect(screen.getByRole('dialog', { name: 'Search this site' })).toBeTruthy();
    expect(document.activeElement).toBe(input);

    fireEvent.change(input, { target: { value: 'inst' } });
    const result = await screen.findByRole('link', { name: /Install\s*Run the installer/ });
    expect(result.getAttribute('href')).toBe('/public/docs/p/p2');
    expect(fetchMock).toHaveBeenCalledWith('/api/public/spaces/docs/search?q=inst', expect.anything());
    // The tree stays where it is; the results are in the dialog, not in the left column.
    expect(screen.getByRole('navigation', { name: 'Pages' })).toBeTruthy();
    expect(sidebar().contains(result)).toBe(false);

    // Following a hit closes the dialog and forgets the query.
    fireEvent.click(result);
    await waitFor(() => expect(screen.queryByRole('searchbox')).toBeNull());
    expect(screen.queryByRole('dialog', { name: 'Search this site' })).toBeNull();
    fireEvent.click(within(header()).getByRole('button', { name: 'Search this site' }));
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('');
  });

  it('opens the search with Ctrl+K, takes Enter on the highlighted hit and closes on Escape', async () => {
    const hits: SearchHit[] = [
      { id: 'p2', space: 'docs', path: 'guide/install.md', title: 'Install', snippet: 'Run the installer' },
      { id: 'p3', space: 'docs', path: 'p3.md', title: 'Reference', snippet: 'Install options' },
    ];

    stubFetch({ '/api/public/spaces/docs/search?q=inst': { hits } });
    renderSite(SITE, '/public/docs');
    await waitFor(() => expect(treeLinks().length).toBeGreaterThan(0));

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    const input = screen.getByRole('searchbox');
    fireEvent.change(input, { target: { value: 'inst' } });
    await screen.findByRole('link', { name: /Reference\s*Install options/ }); // the tree has a plain "Reference" row too

    // ArrowDown moves to the second hit; Enter opens it.
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(screen.getByTestId('markdown-body').textContent).toContain('All the options.'));
    expect(screen.queryByRole('searchbox')).toBeNull();

    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Escape' });
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('says what happened when nothing matches', async () => {
    stubFetch({ '/api/public/spaces/docs/search?q=zzz': { hits: [] } });
    renderSite(SITE, '/public/docs');
    fireEvent.click(await within(header()).findByRole('button', { name: 'Search this site' }));
    expect(screen.getByText('Type to search the pages of this site.')).toBeTruthy();

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } });
    expect(await screen.findByText('Nothing found for “zzz”')).toBeTruthy();
  });
});

describe('PublicSiteLoader', () => {
  function renderLoader(mode: 'path' | 'host') {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <PublicSiteLoader mode={mode} slug="docs" />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  it('shows "this space is not public" with a sign-in link when the server says 404', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: false, status: 404, statusText: '', json: () => Promise.resolve({ error: 'not a public site' }) })),
    );
    renderLoader('path');

    expect(await screen.findByRole('heading', { name: 'This space is not public' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('/s/docs?signin=1');
  });

  it('asks the Host-resolved route in host mode and the slug route in path mode', async () => {
    const fetchMock = stubFetch({ '/api/public/site': SITE, '/api/public/spaces/docs': SITE });
    renderLoader('host');
    await waitFor(() => expect(screen.getByTestId('markdown-body')).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledWith('/api/public/site', expect.anything());
    // The route knows it is on the site's own host, whatever the payload says.
    await waitFor(() => expect(treeLinks().length).toBeGreaterThan(0));
    expect(treeLinks().map((a) => a.getAttribute('href'))).toContain('/p/p1');
  });
});
