import { Skeleton } from '@heroui/react';
import { useTranslation } from 'react-i18next';
import '../i18n/register';

const ROWS = 8;

/** The table page while its server seed lands: a toolbar strip and a header row over empty rows, never a table that looks empty. */
export function TableLoading() {
  const { t } = useTranslation('app');

  return (
    <div role="status" className="flex flex-col gap-2 p-4">
      <span className="sr-only">{t('routes.table.connecting')}</span>
      <Skeleton animationType="pulse" aria-hidden className="h-[var(--kit-control-height)] w-64" />
      <Skeleton animationType="pulse" aria-hidden className="h-[var(--kit-control-height)] w-full" />
      {Array.from({ length: ROWS }, (_, row) => (
        <Skeleton key={row} animationType="pulse" aria-hidden className="h-[var(--kit-control-height-sm)] w-full" />
      ))}
    </div>
  );
}
