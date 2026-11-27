import { isSafeLinkUrl } from '@shared/tables/values';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { AlertTriangle } from 'lucide-react';
import type { BaseCell } from '@shared/bases/types';
import { cellText } from './model';
import './i18n/register';

/** How a page link inside a base is opened: the app route by default; a share / public surface passes its own. */
export type PageHref = (pageId: string) => string;

export function CellView({ cell, pageHref, plain }: { cell: BaseCell | undefined; pageHref: PageHref; plain?: boolean }): ReactNode {
  const { t } = useTranslation('bases');

  if (cell === null || cell === undefined) return null;

  switch (cell.t) {
    case 'link':
      if (cell.url && isSafeLinkUrl(cell.url)) {
        return (
          <a href={cell.url} target="_blank" rel="noopener noreferrer nofollow" className="text-accent hover:underline dark:text-accent">
            {cell.v}
          </a>
        );
      }

      if (cell.pageId) {
        if (plain) {
          return (
            <a href={pageHref(cell.pageId)} className="text-accent hover:underline dark:text-accent">
              {cell.v}
            </a>
          );
        }

        return (
          <Link to={pageHref(cell.pageId)} className="text-accent hover:underline dark:text-accent">
            {cell.v}
          </Link>
        );
      }

      return <span className="text-muted dark:text-muted" title={t('cell.unresolved')}>{cell.v}</span>;
    case 'list':
      return (
        <span className="flex flex-wrap gap-1">
          {cell.v.map((item, i) => (
            <span key={i} className="rounded bg-surface-muted px-1.5 py-0.5 text-xs dark:bg-surface-muted">
              {item && item.t === 'link' ? <CellView cell={item} pageHref={pageHref} plain={plain} /> : cellText(item)}
            </span>
          ))}
        </span>
      );
    case 'bool':
      return <input type="checkbox" checked={cell.v} readOnly disabled aria-label={cell.v ? t('cell.checked') : t('cell.unchecked')} className="h-3.5 w-3.5 accent-focus" />;
    case 'error':
      return (
        <span className="inline-flex items-center gap-1 text-xs text-danger dark:text-danger" title={cell.v}>
          <AlertTriangle size={12} aria-hidden="true" />
          {t('cell.error')}
        </span>
      );
    case 'unsupported':
      return (
        <span className="rounded bg-warning-muted px-1.5 py-0.5 text-xs text-warning dark:bg-warning-muted dark:text-warning" title={t('cell.unsupportedHint', { fn: cell.v })}>
          {t('cell.unsupported')}
        </span>
      );
    case 'number':
      return <span className="tabular-nums">{cellText(cell)}</span>;
    default:
      return <span>{cellText(cell)}</span>;
  }
}
