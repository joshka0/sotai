import { Brand } from '../../theme/Brand';
import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Eye } from 'lucide-react';
import type { SharedPagePayload, SubtreeNode } from '@shared/contracts';
import { api, ApiError } from '../api';
import { useDocumentTitle } from '../hooks';
import { Markdown } from '../../markdown';
import { BoardEditor } from '../../diagrams';
import { StaticBoardView } from '../routes/StaticBoardView';
import { TablePageView } from '../routes/TablePageView';
import { FormPageView } from '../routes/FormPageView';
import '../i18n/register';

/**
 * R23 tail: the `?page=<childId>` variant of GET /api/share/:token. Plain
 * fetch on purpose (same pattern as export/pageExport.ts) — app/api.ts is
 * frozen for this round, and its `getSharedPage` keeps serving the root
 * fetch unchanged; only the query-param variant is built here. Mirrors
 * api.ts's request(): every non-2xx becomes an ApiError carrying the
 * server's own `{ error }` message (there is no 401-relogin concern on a
 * public route).
 */
async function fetchSharedChildPage(token: string, pageId: string): Promise<SharedPagePayload> {
  const res = await fetch(`/api/share/${encodeURIComponent(token)}?page=${encodeURIComponent(pageId)}`);

  if (!res.ok) {
    let message = res.statusText || `HTTP ${res.status}`;

    try {
      const body = (await res.json()) as { error?: string };

      if (body?.error) message = body.error;
    } catch {
      // not JSON — keep the status fallback
    }

    throw new ApiError(res.status, message);
  }

  return (await res.json()) as SharedPagePayload;
}

/**
 * Public `/share/:token` and `/share/:token/p/:pageId` (round 8; child
 * navigation is the R23 tail) — deliberately rendered OUTSIDE <AuthProvider>
 * (see the root route split): no session, no sidebar, no stars/history,
 * nothing that assumes a logged-in user exists. Fetches GET /api/share/:token
 * itself; SettingsProvider/ToastProvider/QueryClient still wrap it (theme +
 * width + toasts are per-browser, not per-account, and this page has no
 * mutations that would need a toast today, but <Markdown>'s broken-link hint
 * uses the same plain-DOM affordance either way).
 *
 * Links show the permitted subtree. Every shared page is read-only.
 */
export function SharedPageView({ token, pageId }: { token: string; pageId?: string }) {
  const { t } = useTranslation('app');
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['shared-page', token, pageId ?? 'root'],
    queryFn: () => (pageId ? fetchSharedChildPage(token!, pageId) : api.getSharedPage(token!)),
    enabled: !!token,
    retry: false,
  });

  useDocumentTitle(data?.page.title);

  // The nav's root row needs the ROOT page's title, which a child payload
  // doesn't carry — read it from the root query's cache when the guest came
  // through the root (the usual path); a direct deep link falls back to a
  // generic label rather than fetching just for a caption.
  const rootData = queryClient.getQueryData<SharedPagePayload>(['shared-page', token, 'root']);
  const rootTitle = data && data.page.id === data.rootPageId ? data.page.title : rootData?.page.title;

  const nav = data?.children && data.rootPageId ? (
    <ShareNavTree
      token={token!}
      rootPageId={data.rootPageId}
      rootTitle={rootTitle ?? t('share.public.navRoot')}
      nodes={data.children}
      currentId={data.page.id}
    />
  ) : null;

  return (
    <div className="flex h-full min-h-screen flex-col bg-surface dark:bg-background">
      <header className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-3 dark:border-border">
        <Brand className="shrink-0 text-sm font-semibold tracking-tight text-foreground" />
        {data && (
          <>
            <span className="shrink-0 text-muted dark:text-muted" aria-hidden="true">
              /
            </span>
            <span className="min-w-0 truncate text-sm text-muted dark:text-muted">
              {data.page.icon ? `${data.page.icon} ` : ''}
              {data.page.title}
            </span>
          </>
        )}
        {data && (
          <span className="ml-auto flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-surface-muted px-2.5 py-1 text-xs text-muted dark:bg-surface dark:text-muted">
            <Eye size={11} aria-hidden="true" />
            {t('share.public.pill', { mode: t('share.public.viewMode') })}
          </span>
        )}
      </header>

      <div className="flex min-h-0 flex-1">
        {nav && (
          <aside className="hidden w-60 shrink-0 overflow-y-auto border-r border-border sm:block dark:border-border">
            {nav}
          </aside>
        )}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {nav && (
            /* Phones: the same tree folded into a native <details> above the
               content — an always-open 15rem aside would eat a 375px screen. */
            <details className="border-b border-border sm:hidden dark:border-border">
              <summary className="cursor-pointer px-4 py-2 text-xs font-medium text-muted dark:text-muted">
                {t('share.public.navLabel')}
              </summary>
              {nav}
            </details>
          )}
          <div className="min-h-0 flex-1 overflow-auto">
            {isLoading && <div className="p-8 text-sm text-muted">{t('ui.loading')}</div>}
            {isError && (
              <div className="p-8 text-sm text-muted dark:text-muted">
                {error instanceof ApiError && error.status === 404 ? t('share.public.invalid') : t('share.public.loadFailed')}
              </div>
            )}
            {data && <SharedPageBody payload={data} token={token!} />}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * The compact subtree navigation (NOT the full space sidebar — per spec, a
 * share exposes exactly the token's own subtree). Fully expanded, indented
 * by depth, current page highlighted; every row is a plain client-side
 * <Link> under /share/:token, so navigating stays inside the share and
 * never needs (or leaks) an app session.
 */
function ShareNavTree({ token, rootPageId, rootTitle, nodes, currentId }: {
  token: string;
  rootPageId: string;
  rootTitle: string;
  nodes: SubtreeNode[];
  currentId: string;
}) {
  const { t } = useTranslation('app');

  function row(id: string, title: string, icon: string | undefined, depth: number) {
    const active = id === currentId;

    return (
      <Link
        to={id === rootPageId ? `/share/${token}` : `/share/${token}/p/${id}`}
        aria-current={active ? 'page' : undefined}
        className={`block truncate rounded-md px-2 py-1 text-sm ${
          active
            ? 'bg-surface-muted font-medium text-foreground dark:bg-surface-muted dark:text-foreground'
            : 'text-foreground hover:bg-surface-muted dark:text-muted dark:hover:bg-surface-muted'
        }`}
        style={{ paddingLeft: `${0.5 + depth * 0.75}rem` }}
      >
        {icon ? `${icon} ` : ''}
        {title}
      </Link>
    );
  }

  function renderNodes(list: SubtreeNode[], depth: number): ReactNode {
    return list.map((node) => (
      <li key={node.id}>
        {row(node.id, node.title, node.icon, depth)}
        {node.children.length > 0 && <ul>{renderNodes(node.children, depth + 1)}</ul>}
      </li>
    ));
  }

  return (
    <nav aria-label={t('share.public.navLabel')} className="p-2">
      <ul>
        <li>{row(rootPageId, rootTitle, undefined, 0)}</li>
        {renderNodes(nodes, 1)}
      </ul>
    </nav>
  );
}

function SharedPageBody({ payload, token }: { payload: SharedPagePayload; token: string }) {
  const { t } = useTranslation('app');
  const { mode, page } = payload;
  // R23 tail: a page other than the token's own. The server already forces
  // mode:'view' on these; this flag additionally picks the STATIC board
  // surface below, because BoardEditor's share plumbing (fetch and save via
  // /api/share/:token with no page param) only ever talks about the ROOT board.
  const isChild = payload.rootPageId !== undefined && page.id !== payload.rootPageId;

  if (page.kind === 'table') {
    // Round 26 (DATA TABLES), spec §12/§17.11. The role is the TOKEN's mode
    return (
      <div className="h-full w-full">
        <TablePageView pageId={page.id} role="viewer" collabParams={{ share: token }} />
      </div>
    );
  }

  if (page.kind === 'form') {
    return (
      <div className="mx-auto w-full max-w-xl">
        <FormPageView pageId={page.id} markdown={page.markdown ?? ''} choices={page.formChoices} canEdit={false} submitDisabled />
      </div>
    );
  }

  if (page.kind === 'pdf' || page.kind === 'office') {
    // Sharing a pdf/office page's FILE isn't implemented yet (server/routes.ts's
    // GET /api/pages/:id/file only accepts a session, not a share token) —
    // this just keeps a share link to one from rendering a broken/blank
    // editor instead of falling through to the doc branch below.
    return (
      <div className="p-8 text-sm text-muted dark:text-muted">{page.title}</div>
    );
  }

  if (page.kind === 'base') {
    // A base lists pages and their properties under the reader's own access — there is no reader behind a share link.
    return <div className="p-8 text-sm text-muted dark:text-muted">{page.title}</div>;
  }



  if (page.kind === 'board') {
    if (isChild) {
      // Static by design (not a BoardEditor in view mode): the board share
      // plumbing saves via PUT /api/share/:token/board, which writes the
      // token's OWN page — mounting it for a child could save over the root.
      return <StaticBoardView svg={page.svg} title={page.title} />;
    }

    // DIAGRAMS added shareToken/shareMode to BoardEditor (round 8 follow-up)
    // specifically so this can be real editing, not a static fallback —
    // BoardEditor/BoardCanvas resolve read-only vs write access from these
    // two props instead of a session, the same way PageEditor resolves it
    // from collabParams below.
    return (
      <div className="h-full w-full">
        <BoardEditor pageId={page.id} shareToken={token} shareMode={mode} />
      </div>
    );
  }


  return (
    // No pageId: Markdown's own contract is that this is what hides the
    // backlinks section for a session-free reader.
    // shareToken (round 8 follow-up): keeps repo-relative images/files
    // working (SERVER's /files now accepts ?share=<token>) and stops the
    // relative-page-link click handler from ever calling the session-only
    // /api/resolve — see markdown/index.tsx and relativeLinks.ts.
    <Markdown markdown={page.markdown ?? ''} space={page.space} pagePath={page.path} shareToken={token} shareLinksPageId={page.id} />
  );
}
