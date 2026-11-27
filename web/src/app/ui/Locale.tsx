import type { ReactNode } from 'react';
import { I18nProvider } from 'react-aria';
import { useTranslation } from 'react-i18next';
import { dateLocale } from '../formatDate';

/**
 * Tells HeroUI's date fields, calendars and number fields which locale to use, from the interface language
 * (not the browser's), so a date reads the same wherever the app is opened.
 */
export function Locale({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();

  return <I18nProvider locale={dateLocale(i18n.language)}>{children}</I18nProvider>;
}
