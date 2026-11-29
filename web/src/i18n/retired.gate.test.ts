// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { DEFAULT_UI_LANGUAGE, uiLanguageSchema } from '@shared/uiLanguage';
import { boot } from './boot.testkit';
import { chooseUiLanguage, FALLBACK_UI_LANGUAGE, LANGUAGE_NAMES, UI_LANGUAGES } from './languages';
import { BUNDLED_LANGUAGES } from './load';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.doUnmock('../editor/i18n');
  localStorage.clear();
});

it('L1 a retired saved choice becomes English and survives startup reconciliation', async () => {
  for (const saved of ['uk', 'uk-UA', 'UK_ua']) {
    expect(chooseUiLanguage({ saved, instanceDefault: 'de', browser: ['fr'] }), saved).toBe('en');
  }
  const { index, i18next } = await boot({ stored: 'uk', browser: ['fr'] });
  await index.initI18n();
  expect(i18next.language).toBe('en');
  expect(localStorage.getItem(index.LANG_STORAGE_KEY)).toBe('en');
  await index.reconcileLanguage({ profile: undefined, instanceDefault: 'de' });
  expect(i18next.language).toBe('en');
  expect(localStorage.getItem(index.LANG_STORAGE_KEY)).toBe('en');
});

it('L2 a retired instance default becomes English before browser detection', () => {
  for (const instanceDefault of ['uk', 'uk-UA', 'UK_ua']) {
    expect(chooseUiLanguage({ instanceDefault, browser: ['de'] }), instanceDefault).toBe('en');
    expect(chooseUiLanguage({ saved: 'xx', instanceDefault, browser: ['fr'] }), instanceDefault).toBe('en');
  }
  expect(chooseUiLanguage({ saved: 'sv', instanceDefault: 'uk', browser: ['de'] })).toBe('sv');
});

it('L3 retired browser tags are skipped for the next supported tag or English', () => {
  for (const tag of ['uk', 'uk-UA', 'UK_ua']) {
    expect(chooseUiLanguage({ browser: [tag, 'de-DE'] }), tag).toBe('de');
    expect(chooseUiLanguage({ browser: [tag, 'pl-PL'] }), tag).toBe('en');
  }
});

it('L4 the default and final fallback are English', () => {
  expect(DEFAULT_UI_LANGUAGE).toBe('en');
  expect(FALLBACK_UI_LANGUAGE).toBe('en');
  expect(chooseUiLanguage({ browser: [] })).toBe('en');
});

it('L5 supported and bundled languages exclude the retired language', () => {
  expect(uiLanguageSchema.safeParse('uk').success).toBe(false);
  expect(UI_LANGUAGES).not.toContain('uk');
  expect(Object.keys(LANGUAGE_NAMES)).not.toContain('uk');
  expect(BUNDLED_LANGUAGES).toEqual(['en']);
  expect([...UI_LANGUAGES].sort()).toEqual([...uiLanguageSchema.options].sort());
  expect(Object.keys(LANGUAGE_NAMES).sort()).toEqual([...UI_LANGUAGES].sort());
});
