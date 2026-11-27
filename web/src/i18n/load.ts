import type { UiLanguage } from '@shared/uiLanguage';

/**
 * English is bundled with the app: the first paint and the tests need no await.
 * Every zone's register module globs exactly this file eagerly (`./en.json`);
 * `languages.files.test.ts` fails when the two lists differ.
 */
export const BUNDLED_LANGUAGES: readonly UiLanguage[] = ['en'];

interface ZoneModule {
  /** Registers the zone's bundle for one language in i18next. */
  loadLanguage(lang: string): Promise<void>;
}

/**
 * Every zone that owns a namespace. A zone is imported here, not by its
 * register module's own users, so that a language is complete before it is
 * switched on: a zone whose screens open later (the board, the editor) has
 * its strings already in place, with no English flash.
 */
const ZONES: readonly (() => Promise<ZoneModule>)[] = [
  () => import('../app/i18n/register'),
  () => import('../editor/i18n'),
  () => import('../diagrams/i18n/register'),
  () => import('../markdown/i18n/register'),
  () => import('../tables/i18n/register'),
  () => import('../bases/i18n/register'),
  () => import('../forms/i18n/register'),
];

const loading = new Map<UiLanguage, Promise<void>>();

/**
 * Downloads and registers every zone's bundle for `lang`. Resolves at once
 * for a bundled language, and once per language otherwise. A failed load
 * (a dropped connection) rejects and is not remembered, so the next call
 * tries again. Await it before `i18next.changeLanguage`.
 */
export function loadLanguage(lang: UiLanguage): Promise<void> {
  if (BUNDLED_LANGUAGES.includes(lang)) return Promise.resolve();
  const known = loading.get(lang);

  if (known) return known;
  const started = Promise.all(ZONES.map(async (zone) => (await zone()).loadLanguage(lang))).then(() => undefined);
  loading.set(lang, started);
  started.catch(() => loading.delete(lang));

  return started;
}
