import { useId } from 'react';
import { Pagination as HeroPagination } from '@heroui/react';
import { useTranslation } from 'react-i18next';
import '../i18n/register';

export interface PaginationProps {
  /** Index of the first item on the current page. */
  offset: number;
  /** Items across all pages. Nothing renders when there are none. */
  total: number;
  pageSize: number;
  onOffset: (offset: number) => void;
  className?: string;
}

/** Previous/next pager under a server-paged list, with the range it shows ("1–100 of 250"). The range names the navigation landmark. */
export function Pagination({ offset, total, pageSize, onOffset, className }: PaginationProps) {
  const { t } = useTranslation('app');
  const summaryId = useId();

  if (total === 0) return null;

  return (
    <HeroPagination aria-label={undefined} aria-labelledby={summaryId} size="sm" className={`kit-pagination ${className ?? ''}`}>
      <HeroPagination.Summary id={summaryId}>
        {t('ui.pagination.range', { from: offset + 1, to: Math.min(offset + pageSize, total), total })}
      </HeroPagination.Summary>
      <HeroPagination.Content>
        <HeroPagination.Item>
          <HeroPagination.Previous isDisabled={offset === 0} onPress={() => onOffset(Math.max(0, offset - pageSize))}>
            <HeroPagination.PreviousIcon />
            {t('ui.pagination.prev')}
          </HeroPagination.Previous>
        </HeroPagination.Item>
        <HeroPagination.Item>
          <HeroPagination.Next isDisabled={offset + pageSize >= total} onPress={() => onOffset(offset + pageSize)}>
            {t('ui.pagination.next')}
            <HeroPagination.NextIcon />
          </HeroPagination.Next>
        </HeroPagination.Item>
      </HeroPagination.Content>
    </HeroPagination>
  );
}
