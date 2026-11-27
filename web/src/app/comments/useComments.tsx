import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { MessageSquare } from 'lucide-react';
import type { AnchoredThread, ResolvedAnchors } from '../../editor/comment-anchors';
import type { PageEditorComments } from '../../editor/comment-anchors';
import { commentsApi } from './api';
import { commentsKey, OPEN_COMMENT_THREAD_STATE } from './commentsKey';
import { CommentsPanel, type PanelDraft } from './CommentsPanel';
import '../i18n/register';

export interface PageComments {
  /** For `PageEditor`'s `comments` prop; undefined when this page has no comments. */
  editor: PageEditorComments | undefined;
  /** The "Comments (N)" button of the page chrome; null when there is nothing to open. */
  toggle: ReactNode;
  /** The side panel; null while it is closed. */
  panel: ReactNode;
}

/**
 * Everything a document page needs for comment threads (ADR 0017, ADR 0021).
 *
 * The threads are read again when the page opens, when the window gets focus,
 * after the user's own action (the panel invalidates `commentsKey`) and when a
 * comment notification arrives over the `/events` socket
 * (notifications/events.ts). Other people's comments are not pushed
 * live: that is layer 2.
 */
export function usePageComments(pageId: string | undefined, enabled: boolean): PageComments {
  const { t } = useTranslation('app');
  const active = enabled && Boolean(pageId);

  const query = useQuery({
    queryKey: commentsKey(pageId ?? ''),
    queryFn: () => commentsApi.listThreads(pageId!),
    enabled: active,
    // The app default is no refetch on focus: comments of others only arrive this way.
    refetchOnWindowFocus: true,
    refetchOnMount: 'always',
    staleTime: 0,
  });

  // TanStack's focus manager listens to `visibilitychange` only: a window that stays visible beside
  // another one and gets focus again fires `focus`, not that. Both read the comments again.
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!active || !pageId) return;
    const onFocus = () => void queryClient.invalidateQueries({ queryKey: commentsKey(pageId) });
    window.addEventListener('focus', onFocus);

    return () => window.removeEventListener('focus', onFocus);
  }, [active, pageId, queryClient]);

  const currentPage = useRef(pageId);
  currentPage.current = pageId;
  const [open, setOpen] = useState(false);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [draft, setDraft] = useState<PanelDraft | null>(null);
  const [resolved, setResolved] = useState<ResolvedAnchors | null>(null);

  // A page has its own panel state: nothing of the last page may show on this one.
  useEffect(() => {
    setOpen(false);
    setActiveThreadId(null);
    setDraft(null);
    setResolved(null);
  }, [pageId]);

  // A comment notice links here with the thread to show: open the panel at it, once.
  const location = useLocation();
  const navigate = useNavigate();
  const requestedThread = (location.state as Record<string, unknown> | null)?.[OPEN_COMMENT_THREAD_STATE];
  useEffect(() => {
    if (typeof requestedThread !== 'string' || !active) return;
    setActiveThreadId(requestedThread);
    setOpen(true);
    navigate(`${location.pathname}${location.search}${location.hash}`, { replace: true, state: null });
  }, [requestedThread, active, location.pathname, location.search, location.hash, navigate]);

  const data = query.data;

  const anchored = useMemo<AnchoredThread[] | undefined>(
    () =>
      data?.threads.flatMap((thread) => {
        if (thread.anchor === null) return [];
        const [first, ...replies] = thread.comments;
        const preview = first && !first.deleted ? { author: first.author.name, body: first.body, replies: replies.filter((reply) => !reply.deleted).length } : undefined;

        return [{ id: thread.id, anchor: thread.anchor, resolved: thread.resolvedAt !== null, preview }];
      }),
    [data],
  );

  const canComment = data?.canComment ?? false;
  const canResolve = data?.canResolve ?? false;

  const editor = useMemo<PageEditorComments | undefined>(() => {
    if (!active || !anchored) return undefined;

    return {
      threads: anchored,
      activeThreadId,
      canComment,
      onSelectThread: (id) => {
        setActiveThreadId(id);
        setOpen(true);
      },
      onStartThread: (next) => {
        setDraft(next);
        setOpen(true);
      },
      onStartPageThread: (quote) => {
        setDraft({ anchor: null, quote: null, prefill: quote });
        setOpen(true);
      },
      onResolved: setResolved,
    };
  }, [active, anchored, activeThreadId, canComment]);

  if (!active || !pageId) return { editor: undefined, toggle: null, panel: null };

  const openCount = data?.threads.filter((thread) => thread.resolvedAt === null).length ?? 0;
  const label = openCount > 0 ? t('comments.toggle', { n: openCount }) : t('comments.toggleEmpty');

  const toggle = (
    <button
      type="button"
      aria-expanded={open}
      aria-label={label}
      title={label}
      onClick={() => setOpen((value) => !value)}
      className="ph-mask kit-bar-button max-md:min-h-10 max-md:min-w-10 max-md:justify-center"
    >
      <MessageSquare size={14} className="shrink-0" aria-hidden="true" />
      <span className="hidden truncate md:inline">{label}</span>
      {openCount > 0 && (
        <span className="text-xs md:hidden" aria-hidden="true">
          {openCount}
        </span>
      )}
    </button>
  );

  const panel = open ? (
    <CommentsPanel
      pageId={pageId}
      threads={data?.threads}
      loading={query.isLoading}
      error={query.error}
      canComment={canComment}
      canResolve={canResolve}
      resolved={resolved}
      activeThreadId={activeThreadId}
      draft={draft}
      onActivate={setActiveThreadId}
      onNewPageThread={() => setDraft({ anchor: null, quote: null })}
      onDraftDone={(createdThreadId, forPageId) => {
        // A post that finishes after the user moved to another page belongs to the old page.
        if (forPageId !== currentPage.current) return;
        setDraft(null);

        if (createdThreadId) setActiveThreadId(createdThreadId);
      }}
      onClose={() => setOpen(false)}
    />
  ) : null;

  return { editor, toggle, panel };
}
