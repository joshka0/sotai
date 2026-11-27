import { uiLanguageSchema, type UiLanguage } from '@shared/uiLanguage';

/**
 * A language's own name for itself, never translated. Hand-kept so the picker needs no bundle: a bundle is
 * downloaded only when its language is chosen (./load.ts). `Record<UiLanguage, …>` makes a code that is in the schema
 * but not here a type error; `languages.files.test.ts` keeps this list and every `_language` key in step with the
 * bundle files.
 */
export const LANGUAGE_NAMES: Readonly<Record<UiLanguage, string>> = {
  en: 'English',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  pt: 'Português',
  it: 'Italiano',
  zh: '中文',
  ja: '日本語',
  ru: 'Русский',
  sv: 'Svenska',
  et: 'Eesti',
};

/** English first (the default), anything else after it in code order. */
const PREFERRED_ORDER = ['en'];

export const UI_LANGUAGES: readonly UiLanguage[] = [...uiLanguageSchema.options].sort((a, b) => {
  const ia = PREFERRED_ORDER.indexOf(a);
  const ib = PREFERRED_ORDER.indexOf(b);

  return (ia === -1 ? PREFERRED_ORDER.length : ia) - (ib === -1 ? PREFERRED_ORDER.length : ib) || a.localeCompare(b);
});

/** A language's own name for itself — never translated. */
export function languageName(lang: string): string {
  return Object.hasOwn(LANGUAGE_NAMES, lang) ? LANGUAGE_NAMES[lang as UiLanguage] : lang;
}

/**
 * Interface languages the app no longer ships, with the language that replaces a person's or an instance's earlier
 * choice of them (owner's decision, 2026-11-15: Ukrainian is removed, and who chose it gets English). Migration
 * 080 moves stored profile and instance values; this covers a value a browser still keeps (`sotai:lang`).
 */
export const RETIRED_UI_LANGUAGES = new Map<string, UiLanguage>([['uk', 'en']]);

/** The replacement for a retired language's tag ('uk', 'uk-UA'), or null for any other tag. */
export function retiredUiLanguage(tag: string | null | undefined): UiLanguage | null {
  const primary = tag?.split(/[-_]/, 1)[0]?.toLowerCase();

  return primary === undefined ? null : (RETIRED_UI_LANGUAGES.get(primary) ?? null);
}

/**
 * A browser language tag ('ru-RU', 'de', 'en_GB') or a stored value -> one of
 * our languages, or null. Only the whole primary subtag counts: 'est' is not 'es'.
 */
export function toUiLanguage(tag: string | null | undefined): UiLanguage | null {
  const primary = tag?.split(/[-_]/, 1)[0]?.toLowerCase();

  return isUiLanguage(primary) ? primary : null;
}

export function isUiLanguage(value: string | null | undefined): value is UiLanguage {
  return !!value && (UI_LANGUAGES as readonly string[]).includes(value);
}

/** Shown when nobody chose a language, no administrator set one, and no browser language is supported. */
export const FALLBACK_UI_LANGUAGE: UiLanguage = 'en';

/**
 * Which language a person sees first: their saved choice, then the instance
 * default an administrator set, then the first supported browser language,
 * then `FALLBACK_UI_LANGUAGE`. Pure: the caller reads storage, the server
 * and the browser. An unsupported value in an earlier slot is skipped, as if
 * it were absent, except a retired language (`RETIRED_UI_LANGUAGES`) saved or set
 * as the instance default: that was a choice, so its replacement is shown. A
 * browser's retired language is only unsupported. See docs/adr/0033-interface-language-precedence.md.
 */
export function chooseUiLanguage(sources: {
  saved?: string | null;
  instanceDefault?: string | null;
  browser: readonly (string | null | undefined)[];
}): UiLanguage {
  for (const chosen of [sources.saved, sources.instanceDefault]) {
    const language = toUiLanguage(chosen) ?? retiredUiLanguage(chosen);

    if (language) return language;
  }
  for (const candidate of sources.browser) {
    const language = toUiLanguage(candidate);

    if (language) return language;
  }

  return FALLBACK_UI_LANGUAGE;
}
