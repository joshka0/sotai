import { useRouteLanguage, useRouteTitle } from '../fk/root/metadata';
import { BrandLogo } from '../../theme/Brand';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ChevronRight, House, LogIn, Menu as MenuIcon } from 'lucide-react';
import type { PublicSiteInfo } from '@shared/contracts';
import { api, ApiError } from '../api';
import { getTopLevelNodes, treeNodeDisplayTitle } from '../sidebar/treeUtils';
import { PublicAssistantSlot } from './PublicAssistantSlot';
import { PublicDownloadMenu } from './PublicDownloadMenu';
import { PublicPageBody } from './PublicPageBody';
import { PublicSearch } from './PublicSearch';
import { PublicTree } from './PublicTree';
import { pathToNode } from './treePaths';
import { FOLIO_PRODUCT_URL, PUBLIC_SITE_QUERY_KEY, appPageUrl, publicHomeUrl, publicPageUrl } from './publicSite';
import '../i18n/register';
import { CloseButton } from '../ui/CloseButton';

export interface PublicSiteViewProps {
  site: PublicSiteInfo;
  /** The page in the URL; absent at the site's home, which opens `site.homePageId` (or lists the pages when the space has no home page). */
  pageId?: string;
}

/**
 * The public site's shell, laid out like the app's: a left column (the space name, "Space home", the
 * page tree, and a footer pinned to its bottom with "Sign in" and "Powered by Sotai") and a main column
 * whose header carries the breadcrumbs, search, "Ask AI" and download, over the page. Rendered OUTSIDE
 * <AuthProvider> (see App.tsx), so nothing in it may touch a session: it reads the anonymous
 * /api/public/** routes only and builds every link with publicSite.ts. On a phone the left column
 * (footer included) folds behind a menu button, and the header's search and Ask AI shrink to icons.
 */
export function PublicSiteView({ site, pageId }: PublicSiteViewProps) {
  const { t } = useTranslation('app');
  const [menuOpen, setMenuOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const effectiveId = pageId ?? site.homePageId ?? undefined;
  // The home is open at its own URL, and on the home page's `/p/<id>` URL too (the breadcrumbs treat it as the root as well).
  const atHome = !effectiveId || effectiveId === site.homePageId;

  const treeQuery = useQuery({
    queryKey: [PUBLIC_SITE_QUERY_KEY, site.space, 'tree'],
    queryFn: () => api.getPublicTree(site.space),
    staleTime: 60_000,
    retry: false,
  });

  const pageQuery = useQuery({
    queryKey: [PUBLIC_SITE_QUERY_KEY, site.space, 'page', effectiveId],
    queryFn: () => api.getPublicPage(site.space, effectiveId!),
    enabled: Boolean(effectiveId),
    retry: false,
  });

  const nodes = useMemo(() => (treeQuery.data ? getTopLevelNodes({ tree: treeQuery.data.tree }) : []), [treeQuery.data]);
  const page = pageQuery.data?.page;
  // The site's own title (.folio/site.json) wins over the space's name.
  const spaceName = site.title ?? pageQuery.data?.spaceName ?? site.name;
  const siteName = site.title ?? site.name;

  useRouteTitle(page ? `${page.title} · ${spaceName}` : spaceName);

  // The site's stylesheet (.folio/site.css, sanitized by the server): linked while the site is on screen. A server-rendered
  // <link> to the same URL is reused, not duplicated, and stays when the site unmounts.
  useEffect(() => {
    const href = site.cssUrl;

    if (!href) return;
    const present = Array.from(document.head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).some((link) => link.getAttribute('href') === href);

    if (present) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);

    return () => link.remove();
  }, [site.cssUrl]);

  useRouteLanguage(site.lang);

  // The page area is its own scroll container, so moving to another page must not keep the previous page's scroll offset.
  useEffect(() => {
    mainRef.current?.scrollTo?.(0, 0);
  }, [effectiveId]);

  // Closing the drawer on Escape is the one keyboard affordance a modal-ish panel needs.
  useEffect(() => {
    if (!menuOpen) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };

    document.addEventListener('keydown', onKey);

    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  // Ancestors of the page on screen, for the breadcrumbs. The home page is the site's root: no trail below the space name.
  const crumbs = useMemo(() => {
    if (!page || page.id === site.homePageId) return [];
    const chain = pathToNode(nodes, page.id);

    if (!chain) return [{ key: page.id, title: page.title, to: undefined as string | undefined, current: true }];

    return chain.map((node, index) => ({
      key: node.id,
      title: treeNodeDisplayTitle(node, index === 0 ? nodes : chain[index - 1].children),
      to: node.kind === 'folder' || node.id === page.id ? undefined : publicPageUrl(site, node.id),
      current: node.id === page.id,
    }));
  }, [page, nodes, site]);

  const pageNotFound = pageQuery.isError && pageQuery.error instanceof ApiError && pageQuery.error.status === 404;

  return (
    <div className="sotai-site flex h-full min-h-0 bg-surface text-foreground dark:bg-background dark:text-foreground">
      {menuOpen && <div className="fixed inset-0 z-30 bg-scrim md:hidden" onClick={() => setMenuOpen(false)} aria-hidden="true" />}

      <aside
        aria-label={siteName}
        data-sotai-site-part="sidebar"
        className={`${
          menuOpen ? 'fixed inset-y-0 left-0 z-40 flex shadow-xl' : 'hidden'
        } w-72 max-w-[85vw] shrink-0 flex-col border-r border-border bg-surface-muted md:static md:z-auto md:flex md:max-w-none md:shadow-none dark:border-border dark:bg-surface`}
      >
        {/* Same row as the app sidebar's top (h-14, hairline below), so the two columns line up with the header. */}
        <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4 dark:border-border">
          <Link
            to={publicHomeUrl(site)}
            onClick={() => setMenuOpen(false)}
            className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold tracking-tight text-foreground dark:text-foreground"
          >
            {site.logoUrl && <img src={site.logoUrl} alt="" className="h-6 w-auto max-w-[8rem] shrink-0 object-contain" />}
            <span className="min-w-0 truncate">{siteName}</span>
          </Link>
          <CloseButton aria-label={t('publicSite.closeMenu')} onPress={() => setMenuOpen(false)} className="md:hidden" />
        </div>

        {/* The app sidebar's "Space home" row: highlighted while the home is open (the home page, or the page list of a space without one). */}
        <Link
          to={publicHomeUrl(site)}
          onClick={() => setMenuOpen(false)}
          aria-current={atHome ? 'page' : undefined}
          className={`mx-2 mt-2 flex shrink-0 items-center gap-2 rounded-md px-2 py-2 text-left text-sm md:py-1.5 ${
            atHome
              ? 'bg-surface-muted font-medium text-foreground dark:bg-surface-muted dark:text-foreground'
              : 'text-foreground hover:bg-surface-muted dark:text-muted dark:hover:bg-surface-muted'
          }`}
        >
          <House size={14} className="opacity-60" aria-hidden="true" />
          {t('publicSite.nav.home')}
        </Link>

        <div className="mt-2 min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {treeQuery.isLoading && <p className="px-1.5 py-2 text-xs text-muted">{t('ui.loading')}</p>}
          {treeQuery.isError && <p className="px-1.5 py-2 text-xs text-danger dark:text-danger">{t('publicSite.treeFailed')}</p>}
          {treeQuery.data && (
            <PublicTree
              site={site}
              nodes={nodes}
              currentId={effectiveId}
              onNavigate={() => setMenuOpen(false)}
              ariaLabel={t('publicSite.tree.label')}
            />
          )}
        </div>

        {/* Pinned to the bottom like the app sidebar's user menu: the way into the app, and the product credit. */}
        <div data-sotai-site-part="footer" className="shrink-0 border-t border-border p-2 dark:border-border">
          <a
            href={appPageUrl(site, effectiveId)}
            className="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-foreground hover:bg-surface-muted md:py-1.5 dark:text-muted dark:hover:bg-surface-muted"
          >
            <LogIn size={14} className="opacity-60" aria-hidden="true" />
            {t('publicSite.signIn')}
          </a>
          {/* The product site, for promotion: a plain link (no nofollow) that opens in a new tab. */}
          <a
            href={FOLIO_PRODUCT_URL}
            target="_blank"
            rel="noopener"
            className="block px-2 py-1 text-xs text-muted hover:text-foreground dark:text-muted dark:hover:text-muted"
          >
            <span>{t('publicSite.poweredBy')}</span>
            <BrandLogo />
          </a>
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Heights and padding as the app's header (header/Header.tsx). No backdrop-blur and no z-index on purpose: the Ask AI sheet and the search dialog are `fixed` inside it, and a backdrop-filter would make the header their containing block. */}
        <header
          data-sotai-site-part="header"
          className="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-surface px-3 dark:border-border dark:bg-background"
        >
          <button
            type="button"
            aria-label={t('publicSite.openMenu')}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
            className="inline-flex shrink-0 items-center justify-center rounded-md p-1.5 text-muted hover:bg-surface-muted max-md:min-h-10 max-md:min-w-10 md:hidden dark:hover:bg-surface-muted"
          >
            <MenuIcon size={18} aria-hidden="true" />
          </button>
          <nav aria-label={t('publicSite.breadcrumbs')} className="min-w-0 flex-1">
            <ol className="flex min-w-0 items-center gap-1 text-sm text-muted dark:text-muted">
              <li className="min-w-0 shrink-0 truncate">
                <Link to={publicHomeUrl(site)} className="hover:text-foreground dark:hover:text-foreground">
                  {siteName}
                </Link>
              </li>
              {crumbs.map((crumb) => (
                <Fragment key={crumb.key}>
                  <li aria-hidden="true" className="shrink-0">
                    <ChevronRight size={13} />
                  </li>
                  <li className="min-w-0 truncate">
                    {crumb.to ? (
                      <Link to={crumb.to} className="hover:text-foreground dark:hover:text-foreground">
                        {crumb.title}
                      </Link>
                    ) : (
                      <span aria-current={crumb.current ? 'page' : undefined} className={crumb.current ? 'font-medium text-foreground dark:text-foreground' : undefined}>
                        {crumb.title}
                      </span>
                    )}
                  </li>
                </Fragment>
              ))}
            </ol>
          </nav>
          <PublicSearch site={site} />
          {site.allowAssistant && <PublicAssistantSlot site={site} pageId={effectiveId} />}
          {site.allowDownload && page && page.kind !== 'folder' && (
            <div className="shrink-0">
              <PublicDownloadMenu space={site.space} pageId={page.id} pagePath={page.path} title={page.title} />
            </div>
          )}
        </header>

        <main ref={mainRef} data-sotai-site-part="main" className="min-h-0 flex-1 overflow-auto">
          {pageQuery.isLoading && <div className="p-8 text-sm text-muted">{t('ui.loading')}</div>}
          {pageNotFound && (
            <div className="p-8 text-sm text-muted dark:text-muted">
              <p>{t('publicSite.pageNotFound')}</p>
              <Link to={publicHomeUrl(site)} className="mt-2 inline-block text-accent underline underline-offset-2 dark:text-accent">
                {t('publicSite.backHome')}
              </Link>
            </div>
          )}
          {pageQuery.isError && !pageNotFound && (
            <div className="p-8 text-sm text-danger dark:text-danger">{t('publicSite.loadFailed')}</div>
          )}
          {page && (
            <div data-sotai-site-part="page" className="h-full">
              <PublicPageBody site={site} page={page} />
            </div>
          )}
          {!effectiveId && (
            <div className="mx-auto max-w-2xl px-6 py-10">
              <h1 className="mb-4 text-2xl font-semibold tracking-tight">{siteName}</h1>
              {treeQuery.isLoading && <p className="text-sm text-muted">{t('ui.loading')}</p>}
              {treeQuery.data && nodes.length === 0 && <p className="text-sm text-muted dark:text-muted">{t('publicSite.empty')}</p>}
              {treeQuery.data && nodes.length > 0 && (
                <PublicTree site={site} nodes={nodes} defaultOpen="all" ariaLabel={t('publicSite.index.label')} />
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
