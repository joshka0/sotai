import type { UiLanguage } from '@shared/contracts';

/**
 * Sotai's interface language -> the `langCode` Excalidraw expects for its own
 * interface (toolbar, menus, dialogs, tooltips).
 *
 * Excalidraw's bundled locales use region codes ('de-DE', 'zh-CN'); only its
 * English one is bare. Portuguese is Brazilian, as in the date locale. Estonian
 * has no Excalidraw locale, so a board editor under it shows English.
 */
export const EXCALIDRAW_LANG_CODES: Readonly<Partial<Record<UiLanguage, string>>> = {
  en: 'en',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
  pt: 'pt-BR',
  it: 'it-IT',
  zh: 'zh-CN',
  ja: 'ja-JP',
  ru: 'ru-RU',
  sv: 'sv-SE',
};

export function mapToExcalidrawLangCode(i18nextLanguage: string | null | undefined): string {
  const base = (i18nextLanguage ?? '').slice(0, 2).toLowerCase();

  // i18next.language is one of our languages (web/src/i18n/index.ts sets supportedLngs); anything else gets Excalidraw's default.
  return (Object.hasOwn(EXCALIDRAW_LANG_CODES, base) ? EXCALIDRAW_LANG_CODES[base as UiLanguage] : undefined) ?? 'en';
}
