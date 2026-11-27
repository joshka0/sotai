import { lazy, Suspense, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import '../../i18n/register';
import { type AppRoute } from './routes';
import type { Message as ShellMessage, Model as ShellModel } from '../shell/model';
import type { ShellTargets } from './bridge';

const ReactIslands = lazy(() => import('../shell/ReactIslands').then(m => ({ default: m.ReactIslands })));

const AssistantAnalytics = lazy(() => import('../../admin/assistant/AssistantAnalytics').then(m => ({ default: m.AssistantAnalytics })));

const GeneralAdmin = lazy(() => import('../../admin/general/GeneralAdmin').then(m => ({ default: m.GeneralAdmin })));

const AccessAdmin = lazy(() => import('../../admin/access/AccessAdmin').then(m => ({ default: m.AccessAdmin })));

const PublicNotPublic = lazy(() => import('../../public/PublicNotPublic').then(m => ({ default: m.PublicNotPublic })));

const PublicSiteLoader = lazy(() => import('../../public/PublicSiteRoutes').then(m => ({ default: m.PublicSiteLoader })));

const PageView = lazy(() => import('../../routes/PageView').then(m => ({ default: m.PageView })));

const HomeEmpty = lazy(() => import('./HomeEmpty').then(m => ({ default: m.HomeEmpty })));

const PageContent = lazy(() => import('../../routes/PageContent').then(m => ({ default: m.PageContent })));

const SharedPageView = lazy(() => import('../../share/SharedPageView').then(m => ({ default: m.SharedPageView })));

const GraphPage = lazy(() => import('../../graph/GraphPage').then(m => ({ default: m.GraphPage })));

export function IslandRoute({ route, home, shell, shellTargets, routeCurrent, onShellMessage }: { route: AppRoute; home: string | null; shell: ShellModel; shellTargets: ShellTargets; routeCurrent: boolean; onShellMessage: (message: ShellMessage) => void }) {
  const { t } = useTranslation('app');
  const loading = <div className="p-8 text-sm text-muted">{t('ui.loading')}</div>;
  const pending = (element: ReactNode) => <Suspense fallback={loading}>{element}</Suspense>;

  switch (route._tag) {
    case 'ShareHome': return pending(<SharedPageView token={route.token} />);
    case 'SharePage': return pending(<SharedPageView token={route.token} pageId={route.pageId} />);
    case 'PublicHome': return pending(<PublicSiteLoader mode={route.mode} slug={route.space} />);
    case 'PublicPage': return pending(<PublicSiteLoader mode={route.mode} slug={route.space} pageId={route.id} />);
    case 'PublicNotFound': return pending(<PublicNotPublic reason="not-public" signInHref="/" />);
    case 'EmptyPublicBranch': case 'Redirect': case 'ImportReport': case 'Trash': case 'SharedLinks': case 'NotFound': case 'OAuthConsent': case 'Invite': return null;
    case 'Home': return pending(<HomeEmpty />);
    case 'SpaceHome': case 'Page': case 'NativeBoard': case 'Folder': case 'Graph': case 'SpaceSettings': case 'Tours':
      return <Suspense fallback={shellTargets.content ? createPortal(loading, shellTargets.content) : loading}>
        <ReactIslands space={route.space} shell={shell} targets={shellTargets} routeCurrent={routeCurrent} onShellMessage={onShellMessage}>
          <Suspense fallback={loading}><SpaceRoute route={route} home={home} /></Suspense>
        </ReactIslands>
      </Suspense>;
    case 'AccessAdmin': return pending(<AccessAdmin />);
    case 'AssistantAnalytics': return pending(<AssistantAnalytics />);
    case 'GeneralAdmin': return pending(<GeneralAdmin />);
  }
}

/** The native screen draws `/s/:space`, and finds its root page: the island draws that page, and nothing before it is found. */
export function SpaceRoute({ route, home }: { route: AppRoute; home: string | null }) {
  switch (route._tag) {
    case 'SpaceHome': return home === null ? null : <PageContent id={home} space={route.space} />;
    case 'Page': return <PageView space={route.space} id={route.id} />;
    case 'Graph': return <GraphPage space={route.space} />;
    default: return null;
  }
}
