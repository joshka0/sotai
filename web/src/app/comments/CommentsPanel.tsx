import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { COMMENT_BODY_MAX, type CommentThread, type PageComment } from '@shared/contracts';
import { scrollActiveEditorToOffset } from '../../editor';
import type { CommentDraft, ResolvedAnchors } from '../../editor/comment-anchors';
import { ApiError } from '../api';
import { useApiErrorText } from '../errorText';
import { formatDateTime } from '../formatDate';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { NOTIFICATIONS_QUERY_KEY } from '../notifications/useNotifications';
import { commentsApi } from './api';
import { commentsKey } from './commentsKey';
import { renderCommentMarkdown } from './renderCommentMarkdown';
import '../i18n/register';
import { TextArea } from '../ui/TextArea';
import { EmptyState } from '../ui/EmptyState';
import { CloseButton } from '../ui/CloseButton';

interface ComposerProps {
  label: string;
  placeholder?: string;
  submitLabel: string;
  initial?: string;
  autoFocus?: boolean;
  /** Throws to keep the text and show the error; returns when the text was posted. */
  onSubmit(body: string): Promise<void>;
  onCancel?(): void;
  errorKey: string;
}

/**
 * A comment box. The button is off while a post is on its way, so a double
 * click posts once; Ctrl/Cmd+Enter posts from the keyboard; Escape cancels where Cancel is offered.
 */
function Composer({ label, placeholder, submitLabel, initial = '', autoFocus, onSubmit, onCancel, errorKey }: ComposerProps) {
  const { t } = useTranslation('app');
  const errorText = useApiErrorText();
  const fieldId = useId();
  const [body, setBody] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tooLong = body.length > COMMENT_BODY_MAX;
  const canSubmit = body.trim().length > 0 && !tooLong && !pending;

  const submit = async () => {
    if (!canSubmit) return;
    setPending(true);
    setError(null);

    try {
      await onSubmit(body);
      // Text typed while this one was on its way is the next comment: keep it.
      setBody((current) => (current === body ? '' : current));
    } catch (err) {
      setError(errorText(err, errorKey));
    } finally {
      setPending(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void submit();
    } else if (event.key === 'Escape' && onCancel) {
      // The comment panel is no dialog: Escape leaves the box and keeps nothing typed in it.
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label className="sr-only" htmlFor={fieldId}>
        {label}
      </label>
      <TextArea
        id={fieldId}
        value={body}
        rows={3}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={onKeyDown}
      />
      {tooLong && <span className="text-xs text-danger dark:text-danger">{t('comments.tooLong', { max: COMMENT_BODY_MAX })}</span>}
      {error && <span className="text-xs text-danger dark:text-danger">{error}</span>}
      <div className="flex gap-1.5">
        <button
          type="button"
          disabled={!canSubmit}
          onClick={() => void submit()}
          className="rounded-md bg-accent px-2 py-1 text-xs font-medium text-accent-foreground hover:bg-accent disabled:opacity-50"
        >
          {submitLabel}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-border px-2 py-1 text-xs text-muted hover:bg-surface-muted dark:border-border dark:text-muted dark:hover:bg-surface-muted"
          >
            {t('comments.cancel')}
          </button>
        )}
      </div>
    </div>
  );
}

function Author({ comment }: { comment: PageComment }) {
  const { i18n, t } = useTranslation('app');

  return (
    <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted dark:text-muted">
      <span className="font-medium text-foreground dark:text-foreground">{comment.author.name}</span>
      <span>{formatDateTime(comment.createdAt, i18n.language)}</span>
      {comment.editedAt && <span>({t('comments.edited')})</span>}
    </div>
  );
}

interface CommentItemProps {
  pageId: string;
  thread: CommentThread;
  comment: PageComment;
  isFirst: boolean;
}

function CommentItem({ pageId, thread, comment, isFirst }: CommentItemProps) {
  const { t } = useTranslation('app');
  const queryClient = useQueryClient();
  const errorText = useApiErrorText();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: commentsKey(pageId) });

  const remove = useMutation({
    mutationFn: () => commentsApi.remove(pageId, thread.id, comment.id),
    onSuccess: () => {
      setConfirming(false);
      // Notices of the deleted comment (and of a deleted thread) are gone on the server: drop them from the bell too.
      void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });

      return refresh();
    },
    onError: (err) => {
      setConfirming(false);
      setDeleteError(errorText(err, 'comments.deleteFailed'));
    },
  });

  if (comment.deleted) {
    return <p className="text-xs italic text-muted dark:text-muted">{t('comments.deleted')}</p>;
  }

  return (
    <div className="flex flex-col gap-1">
      <Author comment={comment} />
      {editing ? (
        <Composer
          label={t('comments.edit')}
          submitLabel={t('comments.save')}
          initial={comment.body}
          autoFocus
          errorKey="comments.editFailed"
          onCancel={() => setEditing(false)}
          onSubmit={async (body) => {
            await commentsApi.edit(pageId, thread.id, comment.id, { body });
            setEditing(false);
            await refresh();
          }}
        />
      ) : (
        // Sanitized by renderCommentMarkdown: no raw HTML, no images, no scripts.
        <div className="sotai-comment-body break-words text-sm text-foreground dark:text-foreground" dangerouslySetInnerHTML={{ __html: renderCommentMarkdown(comment.body) }} />
      )}
      {!editing && (comment.canEdit || comment.canDelete) && (
        <div className="flex gap-2 text-xs">
          {comment.canEdit && (
            <button type="button" onClick={() => setEditing(true)} className="text-muted hover:text-foreground dark:text-muted dark:hover:text-foreground">
              {t('comments.edit')}
            </button>
          )}
          {comment.canDelete && (
            <button type="button" onClick={() => setConfirming(true)} className="text-muted hover:text-danger dark:text-muted dark:hover:text-danger">
              {t('comments.delete')}
            </button>
          )}
        </div>
      )}
      {deleteError && <span className="text-xs text-danger dark:text-danger">{deleteError}</span>}
      {confirming && (
        <ConfirmDialog
          title={t('comments.delete')}
          destructive
          busy={remove.isPending}
          confirmLabel={t('comments.delete')}
          onConfirm={() => remove.mutate()}
          onCancel={() => setConfirming(false)}
        >
          {t(isFirst ? 'comments.deleteThreadConfirm' : 'comments.deleteConfirm')}
        </ConfirmDialog>
      )}
    </div>
  );
}

/** A text-range draft from a selection, or a page-level draft; `prefill` quotes a selection that has no single place in the text. */
export type PanelDraft = CommentDraft | { anchor: null; quote: null; prefill?: string };

interface ThreadCardProps {
  pageId: string;
  thread: CommentThread;
  /** Where the thread points to now; null when detached; undefined while that is not known or for a page-level thread. */
  range: { from: number; to: number } | null | undefined;
  active: boolean;
  canComment: boolean;
  canResolve: boolean;
  onActivate(id: string): void;
  /** The server refused a reply because the thread was resolved meanwhile. The card moves to the resolved list, so the panel says it. */
  onReplyRefused(): void;
}

function ThreadCard({ pageId, thread, range, active, canComment, canResolve, onActivate, onReplyRefused }: ThreadCardProps) {
  const { t } = useTranslation('app');
  const queryClient = useQueryClient();
  const errorText = useApiErrorText();
  const [resolveError, setResolveError] = useState<string | null>(null);
  const resolved = thread.resolvedAt !== null;
  const refresh = () => queryClient.invalidateQueries({ queryKey: commentsKey(pageId) });
  // A click on the highlight in the text opens the panel at this card.
  const cardRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (active) cardRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [active]);

  const setResolved = useMutation({
    mutationFn: (value: boolean) => commentsApi.setResolved(pageId, thread.id, value),
    onMutate: () => setResolveError(null),
    onSuccess: refresh,
    onError: (err) => setResolveError(errorText(err, 'comments.resolveFailed')),
  });

  const show = () => {
    onActivate(thread.id);

    if (range) scrollActiveEditorToOffset(range.from);
  };

  return (
    <li
      ref={cardRef}
      aria-current={active}
      className={`flex flex-col gap-2 rounded-md border p-2 ${active ? 'border-accent' : 'border-border dark:border-border'}`}
    >
      {thread.quote !== null && (
        <button
          type="button"
          onClick={show}
          title={range ? t('comments.showInText') : undefined}
          className="line-clamp-2 break-words border-l-2 border-warning pl-2 text-left text-xs italic text-muted hover:text-foreground dark:text-muted dark:hover:text-foreground"
        >
          {thread.quote}
        </button>
      )}
      <div className="flex flex-col gap-2">
        {thread.comments.map((comment, index) => (
          <CommentItem key={comment.id} pageId={pageId} thread={thread} comment={comment} isFirst={index === 0} />
        ))}
      </div>
      {resolved && thread.resolvedBy && (
        <span className="text-xs text-muted dark:text-muted">
          {t('comments.resolvedBy', { name: thread.resolvedBy.name })}
          {canResolve ? `. ${t('comments.resolvedNote')}` : ''}
        </span>
      )}
      {canComment && !resolved && (
        <Composer
          label={t('comments.replyLabel')}
          placeholder={t('comments.replyPlaceholder')}
          submitLabel={t('comments.reply')}
          errorKey="comments.replyFailed"
          onSubmit={async (body) => {
            try {
              await commentsApi.reply(pageId, thread.id, { body });
            } catch (err) {
              if (err instanceof ApiError && err.status === 409) {
                // Resolved by someone else since this card was drawn: read the thread again, so Reply goes away.
                onReplyRefused();
                await refresh();
              }

              throw err;
            }

            await refresh();
          }}
        />
      )}
      {canResolve && (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            disabled={setResolved.isPending}
            onClick={() => setResolved.mutate(!resolved)}
            className="self-start rounded-md border border-border px-2 py-1 text-xs text-muted hover:bg-surface-muted disabled:opacity-50 dark:border-border dark:text-muted dark:hover:bg-surface-muted"
          >
            {t(resolved ? 'comments.reopen' : 'comments.resolve')}
          </button>
          {resolveError && <span className="text-xs text-danger dark:text-danger">{resolveError}</span>}
        </div>
      )}
    </li>
  );
}

/** A Markdown block quote of a selection, for the body of a page-level thread. */
function quoteBlock(text: string | undefined): string {
  if (!text) return '';

  return `${text.split('\n').map((line) => `> ${line}`).join('\n')}\n\n`;
}

export interface CommentsPanelProps {
  pageId: string;
  threads: readonly CommentThread[] | undefined;
  loading: boolean;
  error: unknown;
  canComment: boolean;
  canResolve: boolean;
  resolved: ResolvedAnchors | null;
  activeThreadId: string | null;
  draft: PanelDraft | null;
  onActivate(id: string): void;
  onNewPageThread(): void;
  /** `pageId` is the page the draft was written on: the caller drops the call when the user has left it. */
  onDraftDone(createdThreadId: string | null, pageId: string): void;
  onClose(): void;
}

/**
 * The comments side panel (ADR 0017, ADR 0021). Page-level threads come first,
 * then open threads in text order, then the threads whose text is gone
 * (detached) with their quotes, then resolved ones.
 * Docked beside the page from 1100px, a drawer over it below.
 */
export function CommentsPanel({ pageId, threads, loading, error, canComment, canResolve, resolved, activeThreadId, draft, onActivate, onNewPageThread, onDraftDone, onClose }: CommentsPanelProps) {
  const { t } = useTranslation('app');
  const errorText = useApiErrorText();
  const queryClient = useQueryClient();
  const [replyRefused, setReplyRefused] = useState(false);
  useEffect(() => setReplyRefused(false), [pageId]);

  const rangeOf = (id: string) => resolved?.get(id);
  const live = (threads ?? []).filter((thread) => thread.resolvedAt === null);
  const pageLevel = live.filter((thread) => thread.anchor === null);
  const anchored = live.filter((thread) => thread.anchor !== null);
  const detached = anchored.filter((thread) => rangeOf(thread.id) === null);

  const open = anchored
    .filter((thread) => rangeOf(thread.id) !== null)
    .sort((a, b) => (rangeOf(a.id)?.from ?? Infinity) - (rangeOf(b.id)?.from ?? Infinity));

  const done = (threads ?? []).filter((thread) => thread.resolvedAt !== null);

  const card = (thread: CommentThread) => (
    <ThreadCard
      key={thread.id}
      pageId={pageId}
      thread={thread}
      range={thread.anchor === null ? undefined : rangeOf(thread.id)}
      active={thread.id === activeThreadId}
      canComment={canComment}
      canResolve={canResolve}
      onActivate={onActivate}
      onReplyRefused={() => setReplyRefused(true)}
    />
  );

  return (
    <aside
      aria-label={t('comments.label')}
      className="ph-mask fixed inset-y-0 right-0 z-50 flex w-80 max-w-[90vw] shrink-0 flex-col border-l border-border bg-surface shadow-xl min-[1100px]:static min-[1100px]:z-auto min-[1100px]:w-72 min-[1100px]:max-w-none min-[1100px]:shadow-none dark:border-border dark:bg-surface"
    >
      <div className="flex shrink-0 items-center justify-between border-b border-border p-3 dark:border-border">
        <h2 className="text-sm font-medium text-foreground dark:text-foreground">{t('comments.title')}</h2>
        <CloseButton onPress={onClose} aria-label={t('comments.close')} title={t('comments.close')} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
        {canComment && !draft && (
          <button
            type="button"
            onClick={onNewPageThread}
            className="flex items-center gap-1 self-start rounded-md border border-border px-2 py-1 text-xs text-muted hover:bg-surface-muted hover:text-foreground dark:border-border dark:text-muted dark:hover:bg-surface-muted dark:hover:text-foreground"
          >
            <Plus size={14} aria-hidden="true" />
            {t('comments.newPageComment')}
          </button>
        )}
        {draft && (
          <div className="flex flex-col gap-2 rounded-md border border-accent p-2">
            <span className="text-xs text-muted dark:text-muted">{t(draft.anchor ? 'comments.newThread' : 'comments.newPageThread')}</span>
            {draft.anchor && (
              <blockquote className="line-clamp-3 break-words border-l-2 border-warning pl-2 text-xs italic text-muted dark:text-muted">{draft.quote}</blockquote>
            )}
            <Composer
              label={t('comments.bodyLabel')}
              placeholder={t('comments.bodyPlaceholder')}
              submitLabel={t('comments.post')}
              initial={draft.anchor ? '' : quoteBlock(draft.prefill)}
              autoFocus
              errorKey="comments.createFailed"
              onCancel={() => onDraftDone(null, pageId)}
              onSubmit={async (body) => {
                const request = draft.anchor ? { anchor: draft.anchor, quote: draft.quote, body } : { body };
                const { thread } = await commentsApi.createThread(pageId, request);
                await queryClient.invalidateQueries({ queryKey: commentsKey(pageId) });
                onDraftDone(thread.id, pageId);
              }}
            />
          </div>
        )}
        {replyRefused && (
          <p role="alert" className="rounded-md border border-warning p-2 text-xs text-warning dark:text-warning">
            {t('comments.replyOnResolved')}
          </p>
        )}
        {loading && <p className="text-sm text-muted dark:text-muted">{t('comments.loading')}</p>}
        {Boolean(error) && !threads && <p className="text-sm text-danger dark:text-danger">{errorText(error, 'comments.loadFailed')}</p>}
        {threads && threads.length === 0 && !draft && <EmptyState title={t(canComment ? 'comments.emptyCanComment' : 'comments.empty')} />}
        {threads && !canComment && threads.length > 0 && <p className="text-xs text-muted dark:text-muted">{t('comments.readOnlyHint')}</p>}
        {pageLevel.length > 0 && (
          <section className="flex flex-col gap-1.5">
            <h3 className="text-xs font-medium uppercase text-muted dark:text-muted">{t('comments.sectionPage')}</h3>
            <ul className="flex flex-col gap-2">{pageLevel.map(card)}</ul>
          </section>
        )}
        {open.length > 0 && (
          <section className="flex flex-col gap-1.5">
            <h3 className="text-xs font-medium uppercase text-muted dark:text-muted">{t('comments.sectionOpen')}</h3>
            <ul className="flex flex-col gap-2">{open.map(card)}</ul>
          </section>
        )}
        {detached.length > 0 && (
          <section className="flex flex-col gap-1.5">
            <h3 className="text-xs font-medium uppercase text-muted dark:text-muted">{t('comments.sectionDetached')}</h3>
            <p className="text-xs text-muted dark:text-muted">{t('comments.sectionDetachedHint')}</p>
            <ul className="flex flex-col gap-2">{detached.map(card)}</ul>
          </section>
        )}
        {done.length > 0 && (
          <details className="flex flex-col gap-1.5">
            <summary className="cursor-pointer text-xs font-medium uppercase text-muted dark:text-muted">
              {t('comments.sectionResolved')} ({done.length})
            </summary>
            <ul className="mt-1.5 flex flex-col gap-2">{done.map(card)}</ul>
          </details>
        )}
      </div>
    </aside>
  );
}
