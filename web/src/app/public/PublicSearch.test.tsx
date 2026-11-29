// @vitest-environment jsdom
/**
 * The public site's search dialog (a kit SearchField): what Escape, the clear button, the arrow keys and typing do
 * to the query and the highlighted hit. Routing, the tree and the page body have their own suite
 * (PublicSiteView.test.tsx).
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import type { SearchHit } from '@shared/contracts';
import { PublicSearch } from './PublicSearch';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const HITS: SearchHit[] = [
  { id: 'p2', space: 'docs', path: 'guide/install.md', title: 'Install', snippet: 'Run the installer' },
  { id: 'p3', space: 'docs', path: 'p3.md', title: 'Reference', snippet: 'Install options' },
];

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}

async function openWithHits() {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: unknown) => {
      const found = String(input) === '/api/public/spaces/docs/search?q=inst';

      return Promise.resolve({
        ok: found,
        status: found ? 200 : 404,
        statusText: '',
        headers: new Headers(),
        json: () => Promise.resolve(found ? { hits: HITS } : { error: 'not found' }),
      });
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/public/docs']}>
        <PublicSearch site={{ space: 'docs', mode: 'path' }} />
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Search this site' }));
  const input = screen.getByRole('searchbox') as HTMLInputElement;
  fireEvent.change(input, { target: { value: 'inst' } });
  await screen.findByRole('link', { name: /Reference\s*Install options/ });

  return input;
}

const hitLink = (name: RegExp) => screen.getByRole('link', { name });

describe('PublicSearch field keys', () => {
  it('Escape empties the typed query first and closes the dialog only on the next Escape', async () => {
    const input = await openWithHits();

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.value).toBe('');
    expect(screen.getByRole('dialog', { name: 'Search this site' })).toBeTruthy();
    expect(screen.getByText('Type to search the pages of this site.')).toBeTruthy();

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Search this site' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Search this site' }));
  });

  it('the clear button, named in the site\'s words, empties the query and keeps the dialog open with the caret in the field', async () => {
    const input = await openWithHits();

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));

    expect(input.value).toBe('');
    expect(screen.getByRole('dialog', { name: 'Search this site' })).toBeTruthy();
    expect(document.activeElement).toBe(input);
  });

  it('typing again highlights the first hit, after the arrow keys had moved to the second', async () => {
    const input = await openWithHits();
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(hitLink(/Reference\s*Install options/).getAttribute('data-active')).toBe('true');

    fireEvent.change(input, { target: { value: 'ins' } });
    fireEvent.change(input, { target: { value: 'inst' } });

    await waitFor(() => expect(hitLink(/Install\s*Run the installer/).getAttribute('data-active')).toBe('true'));
    expect(hitLink(/Reference\s*Install options/).getAttribute('data-active')).toBe('false');
  });

  it('Enter opens the highlighted hit, but not when it only confirms an input-method composition', async () => {
    const input = await openWithHits();

    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(screen.getByRole('dialog', { name: 'Search this site' })).toBeTruthy();
    expect(screen.getByTestId('where').textContent).toBe('/public/docs');

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByTestId('where').textContent).toBe('/public/docs/p/p2');
  });
});
