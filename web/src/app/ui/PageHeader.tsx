import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import '../i18n/register';

/** The header of a full page outside a space (Trash, Assistant analytics): a back button, the title, the page's actions. */
export function PageHeader({ title, back = '/', children }: { title: string; back?: string; children?: ReactNode }) {
  const { t } = useTranslation('app');

  return (
    <header className="flex items-center gap-2.5">
      <Link to={back} aria-label={t('ui.back')} className="kit-button kit-button--icon inline-grid size-8 flex-none place-items-center bg-[var(--kit-secondary)]">
        <ArrowLeft size={16} />
      </Link>
      <h1 className="flex-1 truncate text-body font-semibold text-foreground">{title}</h1>
      {children}
    </header>
  );
}
