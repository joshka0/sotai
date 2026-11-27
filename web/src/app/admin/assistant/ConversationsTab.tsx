import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ThumbsDown, ThumbsUp } from 'lucide-react';
import type { AdminAssistantConversationRow } from '@shared/contracts';
import { api } from '../../api';
import { formatDateTime } from '../../formatDate';
import { DataTable } from '../../ui/DataTable';
import type { DataTableColumn } from '../../ui/DataTable';
import { FilterBar, SpaceCell, UserCell } from './AnalyticsParts';
import { PAGE_SIZE, conversationHref, type AnalyticsFilters } from './logic';
import '../../i18n/register';
import { EmptyState } from '../../ui/EmptyState';
import { Pagination } from '../../ui/Pagination';

function SurveySummary({ surveys }: { surveys: AdminAssistantConversationRow['surveys'] }) {
  const { t } = useTranslation('app');

  const chips = [
    { key: 'solved', count: surveys.solved, tone: 'bg-success-muted text-success dark:bg-success-muted dark:text-success' },
    { key: 'partly', count: surveys.partly, tone: 'bg-warning-muted text-warning dark:bg-warning-muted dark:text-warning' },
    { key: 'notSolved', count: surveys.notSolved, tone: 'bg-danger-muted text-danger dark:bg-danger-muted dark:text-danger' },
  ].filter((chip) => chip.count > 0);

  if (chips.length === 0) return <span className="text-muted dark:text-muted">—</span>;

  return (
    <div className="flex flex-wrap gap-1">
      {chips.map((chip) => (
        <span key={chip.key} className={`whitespace-nowrap rounded px-1.5 py-0.5 text-xs ${chip.tone}`}>
          {t(`assistantAdmin.surveyShort.${chip.key}`)} {chip.count}
        </span>
      ))}
    </div>
  );
}

export interface ConversationsTabProps {
  filters: AnalyticsFilters;
  onChange: (patch: Partial<AnalyticsFilters>) => void;
  onOffset: (offset: number) => void;
}

/** The "Conversations" list: one row per dialog with the signals gathered on it. */
export function ConversationsTab({ filters, onChange, onOffset }: ConversationsTabProps) {
  const { t, i18n } = useTranslation('app');
  const navigate = useNavigate();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['assistant-admin', 'conversations', filters],
    queryFn: () =>
      api.listAdminAssistantConversations({
        space: filters.space || undefined,
        userId: filters.userId || undefined,
        from: filters.from || undefined,
        to: filters.to || undefined,
        limit: PAGE_SIZE,
        offset: filters.offset,
      }),
    placeholderData: keepPreviousData,
  });

  const items = data?.items ?? [];

  const columns: DataTableColumn<AdminAssistantConversationRow>[] = [
    {
      id: 'date',
      header: t('assistantAdmin.columns.date'),
      width: 150,
      cell: (row) => <span className="whitespace-nowrap text-muted dark:text-muted">{formatDateTime(row.updatedAt, i18n.language)}</span>,
    },
    { id: 'user', header: t('assistantAdmin.columns.user'), width: 190, cell: (row) => <UserCell user={row.user} /> },
    { id: 'space', header: t('assistantAdmin.columns.space'), width: 150, cell: (row) => <SpaceCell space={row.space} spaceName={row.spaceName} /> },
    {
      id: 'firstQuestion',
      header: t('assistantAdmin.columns.firstQuestion'),
      isRowHeader: true,
      minWidth: 280,
      cell: (row) => (
        <Link
          to={conversationHref(row.conversationId)}
          // The link opens the dialog itself: keep the row's own open (it runs on pointer-up) from running as well.
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onMouseUp={(e) => e.stopPropagation()}
          title={row.firstQuestion}
          className="line-clamp-2 break-words font-normal text-foreground hover:underline dark:text-foreground"
        >
          {row.firstQuestion}
        </Link>
      ),
    },
    {
      id: 'questions',
      header: t('assistantAdmin.columns.questions'),
      align: 'end',
      width: 110,
      cell: (row) => <span className="tabular-nums text-muted dark:text-muted">{row.questions}</span>,
    },
    {
      id: 'ratings',
      header: t('assistantAdmin.columns.ratings'),
      width: 130,
      cell: (row) => (
        <span className="inline-flex items-center gap-3 whitespace-nowrap tabular-nums text-muted dark:text-muted">
          <span className="inline-flex items-center gap-1" title={t('assistantAdmin.likes')}>
            <ThumbsUp size={12} aria-hidden="true" />
            <span aria-label={t('assistantAdmin.likes')}>{row.likes}</span>
          </span>
          <span className="inline-flex items-center gap-1" title={t('assistantAdmin.dislikes')}>
            <ThumbsDown size={12} aria-hidden="true" />
            <span aria-label={t('assistantAdmin.dislikes')}>{row.dislikes}</span>
          </span>
        </span>
      ),
    },
    { id: 'survey', header: t('assistantAdmin.columns.survey'), width: 150, cell: (row) => <SurveySummary surveys={row.surveys} /> },
    {
      id: 'unanswered',
      header: t('assistantAdmin.columns.unanswered'),
      width: 120,
      cell: (row) =>
        row.unanswered > 0 ? (
          <span className="inline-block rounded bg-danger-muted px-1.5 py-0.5 text-xs font-medium text-danger tabular-nums dark:bg-danger-muted dark:text-danger">
            {row.unanswered}
          </span>
        ) : (
          <span className="text-muted dark:text-muted">—</span>
        ),
    },
  ];

  return (
    <>
      <FilterBar filters={filters} onChange={onChange} options={data} />

      {isLoading && <p className="text-sm text-muted">{t('ui.loading')}</p>}
      {isError && <p className="text-sm text-danger dark:text-danger">{t('assistantAdmin.loadFailed')}</p>}
      {!isLoading && !isError && items.length === 0 && <EmptyState title={t('assistantAdmin.empty')} />}

      {items.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-edge bg-panel shadow-panel">
          <DataTable
            aria-label={t('assistantAdmin.tabs.conversations')}
            data={items}
            columns={columns}
            getRowId={(row) => row.conversationId}
            // The whole row opens the dialog, as the first question's link does.
            onRowAction={(id) => navigate(conversationHref(String(id)))}
            verticalAlign="top"
            contentClassName="min-w-[960px]"
            scrollContainerClassName="max-w-full overflow-x-auto"
          />
        </div>
      )}

      <Pagination offset={filters.offset} total={data?.total ?? 0} pageSize={PAGE_SIZE} onOffset={onOffset} className="mt-3" />
    </>
  );
}
