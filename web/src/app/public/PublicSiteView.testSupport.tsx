import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useParams } from 'react-router';
import type { PublicSiteInfo } from '@shared/contracts';
import { TestTitleProvider } from '../fk/root/testRoute';
import { PublicSiteView } from './PublicSiteView';

export function renderSite(site: PublicSiteInfo, initialPath: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const basePath = site.mode === 'host' ? '' : '/public/docs';

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <TestTitleProvider>
          <Routes>
            <Route path={basePath || '/'} element={<PublicSiteView site={site} />} />
            <Route path={`${basePath}/p/:id`} element={<RoutedView site={site} />} />
          </Routes>
        </TestTitleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function RoutedView({ site }: { site: PublicSiteInfo }) {
  const { id } = useParams();

  return <PublicSiteView site={site} pageId={id} />;
}
