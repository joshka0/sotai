import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { type PublicSiteInfo } from '@shared/contracts';
import { api, ApiError } from '../api';
import { PublicNotPublic } from './PublicNotPublic';
import { PublicSiteView } from './PublicSiteView';
import { publicSiteInfoKey } from './publicSite';
import '../i18n/register';

export interface PublicSiteLoaderProps {
  mode: PublicSiteInfo['mode'];
  slug: string;
  pageId?: string;
}

/**
 * Asks the server whether this is a public site, then shows it. A 404 (private space, unpublished,
 * unknown host) is the "not public" page; anything else is a failed load with a retry.
 */
export function PublicSiteLoader({ mode, slug, pageId }: PublicSiteLoaderProps) {
  const { t } = useTranslation('app');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: publicSiteInfoKey(mode, slug),
    queryFn: () => (mode === 'host' ? api.getPublicSiteByHost() : api.getPublicSite(slug)),
    retry: false,
    staleTime: 60_000,
  });

  // The route knows how it was reached; trust it over the payload so links can never disagree with the URL bar.
  const site = useMemo(() => (data ? { ...data, mode } : undefined), [data, mode]);

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center bg-surface p-4 text-center text-sm text-muted dark:bg-background dark:text-muted">
        {t('ui.loading')}
      </div>
    );
  }

  if (isError || !site) {
    if (error instanceof ApiError && error.status === 404) {
      // On the instance's own host the same space inside the app is one click away; a site's own host has no app to sign in to (the footer link comes from the site info, which we do not have).
      return <PublicNotPublic reason="not-public" signInHref={mode === 'path' ? `/s/${encodeURIComponent(slug)}?signin=1` : undefined} />;
    }

    return <PublicNotPublic reason="load-failed" onRetry={() => void refetch()} />;
  }

  return <PublicSiteView site={site} pageId={pageId} />;
}
