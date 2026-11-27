import { productName, subscribeTheme } from '../theme';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { UiLanguage } from '@shared/contracts';
import { api } from '../app/api';
import { captureSession, isCurrentSession, type SessionStamp } from '../app/fk/session/unauthorized';
import { FALLBACK_UI_LANGUAGE, UI_LANGUAGES, chooseUiLanguage, isUiLanguage, retiredUiLanguage } from './languages';
import { loadLanguage } from './load';

/**
 * Central i18n bootstrap (Round 10, owned by SHELL). Must run and resolve
 * BEFORE the app renders — see main.tsx, which awaits initI18n() before its
 * first createRoot().render() call.
 *
 * Deliberately never passes `resources` into init(): each zone
 * (editor/diagrams/markdown/app/emoji) registers its own bundle via
 * i18next.addResourceBundle at import time (idempotent), and doing so here
 * would wipe out whichever zone happened to register first if it ran before
 * this module. editor/diagrams already defend against the reverse ordering
 * too (their own standalone-init guard fires if THEY load before this file
 * has run), so either import order works correctly.
 */
export const LANG_STORAGE_KEY = 'sotai:lang';

/** The languages this build has bundles for — see ./languages.ts. */
const SUPPORTED_LANGS: readonly UiLanguage[] = UI_LANGUAGES;

const isSupported = isUiLanguage;

/**
 * The person's saved choice -> the instance default -> the first supported browser language -> English
 * (`chooseUiLanguage`). The profile preference isn't known yet at this point — it needs an authenticated fetch,
 * which only happens once AuthProvider mounts and resolves GET /api/auth/state. See reconcileLanguage below for how
 * that gets folded in afterwards.
 */
export function pickInitialLanguage(
  stored: string | null,
  instanceDefault: string | null,
  browserLanguages: readonly (string | null | undefined)[],
): UiLanguage {
  return chooseUiLanguage({ saved: stored, instanceDefault, browser: browserLanguages });
}

/**
 * The saved choice on this browser. A retired language (`RETIRED_UI_LANGUAGES`) is replaced in storage by its
 * replacement on first read, as migration 080 did for profiles: from then on it is a saved choice of that language,
 * so the instance default does not override it.
 */
function readStoredLanguage(): string | null {
  try {
    const stored = localStorage.getItem(LANG_STORAGE_KEY);
    const replacement = retiredUiLanguage(stored);

    if (replacement === null) return stored;
    localStorage.setItem(LANG_STORAGE_KEY, replacement);

    return replacement;
  } catch {
    return null; // storage unavailable (private mode, etc.) — behaves as "no saved choice"
  }
}

async function resolveInitialLanguage(): Promise<UiLanguage> {
  const stored = readStoredLanguage();
  // The root's one session read carries the instance default, and reconcileLanguage applies it: no read of its own here.
  const candidates = typeof navigator !== 'undefined' ? (navigator.languages ?? [navigator.language]) : [];

  return pickInitialLanguage(stored, null, candidates);
}

let initPromise: Promise<unknown> | null = null;

let languageChoiceRevision = 0;

let localChoice: { language: UiLanguage; session: SessionStamp | null } | null = null;

/** Take this before a profile read starts; `reconcileLanguage` drops the read if a language was chosen since. */
export function captureLanguageChoiceRevision(): number {
  return languageChoiceRevision;
}

async function startI18n(): Promise<void> {
  const lng = await resolveInitialLanguage();
  await i18next.use(initReactI18next).init({
    lng,
    fallbackLng: FALLBACK_UI_LANGUAGE,
    supportedLngs: SUPPORTED_LANGS as unknown as string[],
    ns: ['app', 'editor', 'diagrams', 'markdown', 'emoji', 'tables'],
    defaultNS: 'app',
    interpolation: { escapeValue: false, defaultVariables: { productName: productName() } }, // React already escapes; avoid double-escaping.
  });

  try {
    await switchLanguage(lng);
  } catch (error) {
    // The bundle did not download (offline, a lost chunk). The app starts in English and the saved choice stays, so the next start tries again.
    console.error(`The ${lng} interface language did not load; starting in ${FALLBACK_UI_LANGUAGE}.`, error);
    await i18next.changeLanguage(FALLBACK_UI_LANGUAGE);
  }

  const refreshBrand = () => {
    i18next.options.interpolation = { ...i18next.options.interpolation, defaultVariables: { productName: productName() } };
    void i18next.changeLanguage(i18next.language);
  };

  refreshBrand();
  subscribeTheme(refreshBrand);
}

/** Idempotent — safe to call more than once (App.tsx's dev-server remounts, tests). */
export function initI18n(): Promise<unknown> {
  initPromise ??= startI18n();

  return initPromise;
}

/** The language of the latest switch request: a slow download of an earlier one must not win over it. */
let requestedLanguage: UiLanguage | null = null;

/**
 * Downloads `lang`'s bundles, then switches i18next to it, so no screen ever renders the new language half-loaded.
 * Rejects when the download fails; the language stays as it was. Resolves false, having changed nothing, when a
 * newer switch superseded this one: the caller must then save nothing.
 */
async function switchLanguage(lang: UiLanguage): Promise<boolean> {
  requestedLanguage = lang;
  await loadLanguage(lang);

  if (requestedLanguage !== lang) return false;
  await i18next.changeLanguage(lang);

  return true;
}

/**
 * Explicit choice from the language switcher (user menu): writes
 * localStorage, switches i18next immediately (so the whole app re-renders
 * live, no reload), then best-effort persists to the user's profile so it
 * follows them to a new device. A failed PATCH doesn't undo the switch the
 * user already sees and asked for — it just won't be remembered server-side
 * until a later successful call.
 */
export async function setUiLanguage(lang: UiLanguage): Promise<void> {
  const session = captureSession();
  const choice = { language: lang, session };
  languageChoiceRevision++;
  localChoice = choice;
  // Before anything is saved: a language that did not download, or that a newer switch replaced, is not remembered.
  let switched: boolean;

  try {
    switched = await switchLanguage(lang);
  } catch (error) {
    if (localChoice === choice) localChoice = null;
    throw error;
  }

  if (!switched) return;

  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // private mode etc. — the in-memory switch above still works this session
  }

  if (!isCurrentSession(session)) return;

  try {
    await api.updateMyPreferences({ lang });

    if (localChoice === choice && isCurrentSession(session)) {
      // Reads started before this write completed may still have the old profile.
      languageChoiceRevision++;
      localChoice = null;
    }
  } catch {
    // offline/network hiccup — language already switched locally
  }
}

/**
 * Called by the root program whenever GET /api/auth/state resolves. A read that began before the latest local choice
 * (`readRevision`, from `captureLanguageChoiceRevision`) is dropped, and so is any read while that choice is still
 * being saved or its save failed and the profile disagrees. Omitted, `readRevision` is the revision now.
 * - A saved profile language brings a device that never set localStorage (or has a stale value) in line with the
 *   account; a device that already matches is a no-op.
 * - A person with no saved choice anywhere (no profile language, nothing in localStorage) follows the instance
 *   default. It is not stored as their choice, so a later change by the administrator reaches them.
 * Rejects when the language bundle does not download.
 */
export async function reconcileLanguage(
  sources: { profile: UiLanguage | undefined; instanceDefault: UiLanguage | undefined },
  readRevision: number = languageChoiceRevision,
): Promise<void> {
  if (readRevision !== languageChoiceRevision) return;

  if (localChoice) {
    if (!isCurrentSession(localChoice.session)) localChoice = null;
    else if (localChoice.language !== sources.profile) return;
  }

  const stored = readStoredLanguage();

  if (isSupported(sources.profile)) {
    if (stored === sources.profile) return;

    if (!(await switchLanguage(sources.profile))) return;

    try {
      localStorage.setItem(LANG_STORAGE_KEY, sources.profile);
    } catch {
      // ignore — see readStoredLanguage
    }

    return;
  }

  if (isSupported(stored) || !isSupported(sources.instanceDefault)) return;

  if (i18next.language !== sources.instanceDefault) await switchLanguage(sources.instanceDefault);
}

export { SUPPORTED_LANGS as SUPPORTED_UI_LANGUAGES };
