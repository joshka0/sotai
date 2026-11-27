import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import type { AdminAssistantUnansweredItem } from '@shared/contracts';
import { useTranslation } from 'react-i18next';
import { api } from '../../api';
import { formatDateTime } from '../../formatDate';
import { DataTable } from '../../ui/DataTable';
import type { DataTableColumn } from '../../ui/DataTable';
import { FilterBar, MissingText, ReasonBadge, SpaceCell, UserCell } from './AnalyticsParts';
import { PAGE_SIZE, conversationHref, unansweredQuestionTexts, type AnalyticsFilters } from './logic';
import '../../i18n/register';
import { Pagination } from '../../ui/Pagination';

export interface UnansweredTabProps {
  filters: AnalyticsFilters;
  onChange: (patch: Partial<AnalyticsFilters>) => void;
  onOffset: (offset: number) => void;
}

/** The person's own words first (clamped, full text on hover); the assistant's restatement, if different, as a second muted line. */
function QuestionCell({ item }: { item: AdminAssistantUnansweredItem }) {
  const { t } = useTranslation('app');
  const { primary, restated } = unansweredQuestionTexts(item);

  return (
    <>
      <div className="line-clamp-4 whitespace-pre-wrap" title={primary}>
        {primary}
      </div>
      {restated && (
        <div className="mt-1 line-clamp-3 text-xs text-muted dark:text-muted" title={restated}>
          <span className="font-medium">{t('assistantAdmin.restatedByAssistant')}:</span> {restated}
        </div>
      )}
    </>
  );
}

/** "Questions without an answer": what the assistant itself reported it could not answer or was unsure about. */
export function UnansweredTab({ filters, onChange, onOffset }: UnansweredTabProps) {
  const { t, i18n } = useTranslation('app');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['assistant-admin', 'unanswered', filters],
    queryFn: () =>
      api.listAdminAssistantUnanswered({
        space: filters.space || undefined,
        userId: filters.userId || undefined,
        reason: filters.reason || undefined,
        from: filters.from || undefined,
        to: filters.to || undefined,
        limit: PAGE_SIZE,
        offset: filters.offset,
      }),
    placeholderData: keepPreviousData,
  });

  const items = data?.items ?? [];

  const columns: DataTableColumn<AdminAssistantUnansweredItem>[] = [
    {
      id: 'date',
      header: t('assistantAdmin.columns.date'),
      width: 150,
      cell: (item) => <span className="whitespace-nowrap text-muted dark:text-muted">{formatDateTime(item.createdAt, i18n.language)}</span>,
    },
    { id: 'user', header: t('assistantAdmin.columns.user'), width: 190, cell: (item) => <UserCell user={item.user} /> },
    { id: 'space', header: t('assistantAdmin.columns.space'), width: 150, cell: (item) => <SpaceCell space={item.space} spaceName={item.spaceName} /> },
    {
      id: 'question',
      header: t('assistantAdmin.columns.question'),
      isRowHeader: true,
      minWidth: 260,
      cell: (item) => (
        <div className="break-words font-normal text-foreground dark:text-foreground">
          <QuestionCell item={item} />
        </div>
      ),
    },
    { id: 'reason', header: t('assistantAdmin.columns.reason'), width: 140, cell: (item) => <ReasonBadge reason={item.reason} /> },
    {
      id: 'missing',
      header: t('assistantAdmin.columns.missing'),
      minWidth: 220,
      cell: (item) => (
        <div className="break-words text-muted dark:text-muted">
          {item.missing ? <MissingText text={item.missing} /> : <span className="text-muted dark:text-muted">—</span>}
        </div>
      ),
    },
    {
      id: 'open',
      // The column has no visible title; the link names itself, the header names the column.
      header: <span className="sr-only">{t('assistantAdmin.openConversation')}</span>,
      align: 'end',
      width: 150,
      cell: (item) => (
        <Link to={conversationHref(item.conversationId)} className="whitespace-nowrap text-xs text-accent underline underline-offset-2 dark:text-accent">
          {t('assistantAdmin.openConversation')}
        </Link>
      ),
    },
  ];

  return (
    <>
      <FilterBar filters={filters} onChange={onChange} options={data} withReason />

      {isLoading && <p className="text-sm text-muted">{t('ui.loading')}</p>}
      {isError && <p className="text-sm text-danger dark:text-danger">{t('assistantAdmin.loadFailed')}</p>}
      {!isLoading && !isError && items.length === 0 && <p className="text-sm text-muted dark:text-muted">{t('assistantAdmin.emptyUnanswered')}</p>}

      {items.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-edge bg-panel shadow-panel">
          <DataTable
            aria-label={t('assistantAdmin.tabs.unanswered')}
            data={items}
            columns={columns}
            getRowId={(item) => item.id}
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
