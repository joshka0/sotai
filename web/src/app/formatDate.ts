import type { UiLanguage } from '@shared/contracts';
import { toUiLanguage } from '../i18n/languages';

/**
 * Every date in the app is formatted for the interface language, never the browser's default:
 * `toLocaleString()` with no locale once showed `8/30/2026, 11:20:59 AM` under `<html lang="uk">` (QA-3 P2 #7).
 * English maps to en-GB, so dates read day first and calendars start the week on Monday (operator, 2026-10-30).
 */
const LOCALES: Record<UiLanguage, string> = {
  en: 'en-GB',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
  pt: 'pt-BR',
  it: 'it-IT',
  zh: 'zh-CN',
  ja: 'ja-JP',
  ru: 'ru-RU',
  sv: 'sv-SE',
  et: 'et-EE',
};

/** The date locale of an interface language ('en', 'de', ..., or a tag such as 'en-US'). */
export function dateLocale(language: string): string {
  const ui = toUiLanguage(language);

  if (ui === null) throw new Error(`The interface language "${language}" has no date locale: add it to LOCALES in web/src/app/formatDate.ts.`);

  return LOCALES[ui];
}

function parse(value: string | number | Date): Date | null {
  const date = value instanceof Date ? value : new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

/** Date + time of day, e.g. `30/08/2026, 11:20:59` for en. Empty string for an unparseable value. */
export function formatDateTime(value: string | number | Date, language: string): string {
  return parse(value)?.toLocaleString(dateLocale(language)) ?? '';
}

/** Date only, e.g. `30.08.2026` for de. Empty string for an unparseable value. */
export function formatDate(value: string | number | Date, language: string): string {
  return parse(value)?.toLocaleDateString(dateLocale(language)) ?? '';
}
