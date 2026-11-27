import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { AlertCircle, ArrowLeft, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { AdminAssistantMessage, AdminAssistantSurveyEntry, AdminAssistantUnansweredItem } from '@shared/contracts';
import { ApiError, api } from '../../api';
import { formatDateTime } from '../../formatDate';
import { AssistantMessageContent } from '../../assistant/AssistantMessageContent';
import { AssistantMessage, UserMessage } from '../../ui/Chat';
import { MissingText, ReasonBadge, SpaceCell } from './AnalyticsParts';
import { annotateDialog } from './logic';
import '../../i18n/register';

function SurveyNote({ entry }: { entry: AdminAssistantSurveyEntry }) {
  const { t, i18n } = useTranslation('app');

  const tone =
    entry.answer === 'solved'
      ? 'border-success bg-success-muted text-success dark:border-success dark:bg-success-muted dark:text-success'
      : entry.answer === 'skipped'
        ? 'border-border bg-surface-muted text-muted dark:border-border dark:bg-surface dark:text-muted'
        : entry.answer === 'partly'
          ? 'border-warning bg-warning-muted text-warning dark:border-warning dark:bg-warning-muted dark:text-warning'
          : 'border-danger bg-danger-muted text-danger dark:border-danger dark:bg-danger-muted dark:text-danger';

  return (
    <div className={`mx-auto w-full max-w-[88%] rounded-lg border px-3 py-1.5 text-xs ${tone}`}>
      <span className="font-medium">{t('assistantAdmin.conversation.survey', { answer: t(`assistantAdmin.surveyAnswers.${entry.answer}`) })}</span>
      <span className="ml-2 opacity-70">{formatDateTime(entry.createdAt, i18n.language)}</span>
      {entry.comment && <p className="mt-0.5 whitespace-pre-wrap break-words">{entry.comment}</p>}
    </div>
  );
}

function UnansweredNote({ item }: { item: AdminAssistantUnansweredItem }) {
  const { t } = useTranslation('app');

  return (
    <div className="mx-auto w-full max-w-[88%] rounded-lg border border-danger bg-danger-muted px-3 py-2 text-xs text-danger dark:border-danger dark:bg-danger-muted dark:text-danger">
      <div className="flex flex-wrap items-center gap-2">
        <AlertCircle size={13} className="shrink-0" aria-hidden="true" />
        <span className="font-medium">{t('assistantAdmin.conversation.unanswered')}</span>
        <ReasonBadge reason={item.reason} />
      </div>
      <p className="mt-1 whitespace-pre-wrap break-words">{item.question}</p>
      {item.missing && (
        <div className="mt-1 break-words opacity-80">
          <span className="font-medium">{t('assistantAdmin.conversation.missing')}:</span>
          <MissingText text={item.missing} className="text-xs!" />
        </div>
      )}
    </div>
  );
}

/** Who opened this dialog in the analytics and when (the audit log; the viewer sees it under the same access rule as the dialog). */
function ViewsLog({ conversationId }: { conversationId: string }) {
  const { t, i18n } = useTranslation('app');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['assistant-admin', 'conversation-views', conversationId],
    queryFn: () => api.getAdminAssistantConversationViews(conversationId),
    // Reading the log is not an opening, but refetching the dialog is: no refetching on focus.
    refetchOnWindowFocus: false,
  });

  return (
    <section aria-labelledby="assistant-views-title" className="mt-6 rounded-lg border border-border p-3 dark:border-border">
      <h2 id="assistant-views-title" className="text-sm font-medium text-foreground dark:text-foreground">
        {t('assistantAdmin.conversation.views.title')}
      </h2>
      <p className="mb-2 text-xs text-muted dark:text-muted">{t('assistantAdmin.conversation.views.hint')}</p>
      {isLoading && <p className="text-xs text-muted">{t('ui.loading')}</p>}
      {isError && <p className="text-xs text-danger dark:text-danger">{t('assistantAdmin.conversation.views.loadFailed')}</p>}
      {data && data.items.length === 0 && <p className="text-xs text-muted dark:text-muted">{t('assistantAdmin.conversation.views.empty')}</p>}
      {data && data.items.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm">
          {data.items.map((entry, index) => (
            <li key={`${entry.at}-${entry.user?.id ?? 'deleted'}-${index}`} className="flex flex-wrap items-baseline gap-x-3">
              <span className="whitespace-nowrap text-xs text-muted dark:text-muted">{formatDateTime(entry.at, i18n.language)}</span>
              {entry.user ? (
                <span className="text-foreground dark:text-foreground">
                  {entry.user.name} <span className="text-muted dark:text-muted">({entry.user.email})</span>
                </span>
              ) : (
                <span className="italic text-muted dark:text-muted">{t('assistantAdmin.conversation.views.deletedUser')}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {data && data.total > data.items.length && (
        <p className="mt-1 text-xs text-muted dark:text-muted">{t('assistantAdmin.conversation.views.earlier', { count: data.total - data.items.length })}</p>
      )}
    </section>
  );
}

function Bubble({ message }: { message: AdminAssistantMessage }) {
  const { t, i18n } = useTranslation('app');
  const isUser = message.role === 'user';

  const meta = (
    <>
      <span>{formatDateTime(message.createdAt, i18n.language)}</span>
      {message.space && <SpaceCell space={message.space} spaceName={message.spaceName} inline />}
      {!isUser && message.feedback === 'up' && (
        <span className="inline-flex items-center gap-1 text-success dark:text-success">
          <ThumbsUp size={12} className="fill-current" aria-hidden="true" />
          {t('assistantAdmin.conversation.ratedUp')}
        </span>
      )}
      {!isUser && message.feedback === 'down' && (
        <span className="inline-flex items-center gap-1 text-danger dark:text-danger">
          <ThumbsDown size={12} className="fill-current" aria-hidden="true" />
          {t('assistantAdmin.conversation.ratedDown')}
        </span>
      )}
    </>
  );

  return isUser ? (
    <UserMessage meta={meta}>{message.content}</UserMessage>
  ) : (
    <AssistantMessage meta={meta}>
      <AssistantMessageContent text={message.content} interactive />
    </AssistantMessage>
  );
}

/** One dialog, read-only: the messages as in the chat, with ratings, survey answers and unanswered reports placed where they happened. */
export function ConversationView({ conversationId }: { conversationId: string }) {
  const { t, i18n } = useTranslation('app');
  const navigate = useNavigate();
  const location = useLocation();

  const { data, isLoading, error } = useQuery({
    queryKey: ['assistant-admin', 'conversation', conversationId],
    queryFn: () => api.getAdminAssistantConversation(conversationId),
    // Every fetch of the dialog is an audited opening: do not repeat it just because the tab got focus back.
    refetchOnWindowFocus: false,
    retry: (count, err) => !(err instanceof ApiError && err.status === 404) && count < 2,
  });

  const notFound = error instanceof ApiError && error.status === 404;

  const annotations = useMemo(
    () => (data ? annotateDialog(data.messages, data.surveys, data.unanswered) : null),
    [data],
  );

  const spaces = useMemo(() => {
    const bySlug = new Map<string, string | null>();

    for (const m of data?.messages ?? []) if (m.space) bySlug.set(m.space, m.spaceName);

    return [...bySlug];
  }, [data]);

  return (
    <>
      <div className="mb-4 flex items-center gap-2">
        {/* Back to wherever the admin came from (the list or the unanswered tab); a deep link has no history to return to. */}
        <Link
          to="/admin/assistant?tab=conversations"
          onClick={(event) => {
            if (location.key !== 'default') {
              event.preventDefault();
              navigate(-1);
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs text-foreground hover:bg-surface-muted dark:border-border dark:text-muted dark:hover:bg-surface-muted"
        >
          <ArrowLeft size={13} /> {t('assistantAdmin.conversation.back')}
        </Link>
      </div>

      {isLoading && <p className="text-sm text-muted">{t('ui.loading')}</p>}
      {notFound && <p className="text-sm text-muted dark:text-muted">{t('assistantAdmin.conversation.notFound')}</p>}
      {error && !notFound && <p className="text-sm text-danger dark:text-danger">{t('assistantAdmin.loadFailed')}</p>}

      {data && annotations && (
        <>
          <dl className="mb-5 grid grid-cols-1 gap-x-6 gap-y-2 rounded-lg border border-border p-3 text-sm sm:grid-cols-2 dark:border-border">
            <div>
              <dt className="text-xs text-muted dark:text-muted">{t('assistantAdmin.columns.user')}</dt>
              <dd className="text-foreground dark:text-foreground">
                {data.user.name} <span className="text-muted dark:text-muted">({data.user.email})</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted dark:text-muted">{t('assistantAdmin.columns.space')}</dt>
              <dd className="flex flex-wrap gap-x-2 text-foreground dark:text-foreground">
                {spaces.length > 0 ? spaces.map(([slug, name]) => <SpaceCell key={slug} space={slug} spaceName={name} />) : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted dark:text-muted">{t('assistantAdmin.conversation.started')}</dt>
              <dd className="text-foreground dark:text-foreground">{formatDateTime(data.createdAt, i18n.language)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted dark:text-muted">{t('assistantAdmin.conversation.updated')}</dt>
              <dd className="text-foreground dark:text-foreground">{formatDateTime(data.updatedAt, i18n.language)}</dd>
            </div>
            {data.title && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted dark:text-muted">{t('assistantAdmin.conversation.title')}</dt>
                <dd className="break-words text-foreground dark:text-foreground">{data.title}</dd>
              </div>
            )}
          </dl>

          {data.hiddenMessages > 0 && (
            <p className="mb-3 text-xs text-muted dark:text-muted">{t('assistantAdmin.conversation.hiddenMessages', { count: data.hiddenMessages })}</p>
          )}

          <div className="flex flex-col gap-2.5">
            {data.messages.map((message) => (
              <div key={message.id} className="flex flex-col gap-2">
                <Bubble message={message} />
                {annotations.unansweredAfter.get(message.id)?.map((item) => <UnansweredNote key={item.id} item={item} />)}
                {annotations.surveysAfter.get(message.id)?.map((entry) => <SurveyNote key={`${entry.afterMessageId}-${entry.createdAt}`} entry={entry} />)}
              </div>
            ))}
            {annotations.trailingUnanswered.map((item) => (
              <UnansweredNote key={item.id} item={item} />
            ))}
            {annotations.trailingSurveys.map((entry) => (
              <SurveyNote key={`${entry.afterMessageId}-${entry.createdAt}`} entry={entry} />
            ))}
          </div>

          <ViewsLog conversationId={conversationId} />
        </>
      )}
    </>
  );
}
