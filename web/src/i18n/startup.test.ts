// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { boot } from './boot.testkit';
import { BUNDLED_LANGUAGES } from './load';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.doUnmock('../editor/i18n');
  localStorage.clear();
});

const withInstance = (instanceLanguage: unknown) => ({
  body: { user: null, memberships: {}, signIn: { microsoft: false, bootstrap: false }, ...(instanceLanguage === undefined ? {} : { instanceLanguage }) },
});

describe('the language at start-up: saved choice, instance default, browser, English', () => {
  // On foldkit the root's single session read carries the instance default, and reconcileLanguage applies it
  // (switch.test.ts); start-up itself reads nothing, so the gate's held-read cases see one auth read.
  it('start-up asks the server nothing, even with nothing saved and an instance default set', async () => {
    const { index, i18next, calls } = await boot({ browser: ['ru-RU'], state: withInstance('de') });
    await index.initI18n();
    expect(calls('/api/auth/state')).toHaveLength(0);
    expect(i18next.language).toBe('ru');
  });

  it('a saved value the app does not support is skipped for the browser language', async () => {
    const { index, i18next, calls } = await boot({ stored: 'pl', browser: ['ru'], state: withInstance('fr') });
    await index.initI18n();
    expect(i18next.language).toBe('ru');
    expect(calls('/api/auth/state')).toHaveLength(0);
  });

  it('a saved ru stays ru, ignores the instance default and the browser, and asks the server nothing', async () => {
    const { index, i18next, calls } = await boot({ stored: 'ru', browser: ['en-US'], state: withInstance('de') });
    await index.initI18n();
    expect(i18next.language).toBe('ru');
    expect(i18next.t('app:_language')).toBe('Русский');
    expect(calls('/api/auth/state')).toHaveLength(0);
    expect(localStorage.getItem('sotai:lang')).toBe('ru');
  });

  it('a saved bundled language (English) is used without a download or a server read', async () => {
    for (const stored of BUNDLED_LANGUAGES) {
      const { index, i18next, calls, hooks } = await boot({ stored, browser: ['ru'], state: withInstance('de') });
      await index.initI18n();
      expect(i18next.language, stored).toBe(stored);
      expect(calls('/api/auth/state'), stored).toHaveLength(0);
      expect(hooks.editorCalls, stored).toEqual([]);
    }
  });

  it('with no instance default the browser language decides, in order, and English when none is supported', async () => {
    let started = await boot({ browser: ['pl', 'ru-RU', 'en'], state: withInstance(undefined) });
    await started.index.initI18n();
    expect(started.i18next.language).toBe('ru');

    started = await boot({ browser: ['pl', 'nl'], state: withInstance(undefined) });
    await started.index.initI18n();
    expect(started.i18next.language).toBe('en');
  });

  it('an instance default the app does not support is ignored', async () => {
    const { index, i18next } = await boot({ browser: ['sv-SE'], state: withInstance('pl') });
    await index.initI18n();
    expect(i18next.language).toBe('sv');
  });

});

describe('a language that does not download at start-up', () => {
  it('the app starts in English, names the language in console.error, keeps the saved choice, and the next start tries again', async () => {
    const first = await boot({ stored: 'ru' });
    first.hooks.editor = () => Promise.reject(new Error('chunk lang-ru answered 404'));
    await first.index.initI18n();
    expect(first.i18next.language).toBe('en');
    expect(localStorage.getItem('sotai:lang')).toBe('ru');
    expect(first.error.mock.calls.some(([message]) => String(message).includes('ru'))).toBe(true);

    // The next start: same storage, the network is back.
    const stored = localStorage.getItem('sotai:lang');
    const second = await boot({ stored });
    await second.index.initI18n();
    expect(second.i18next.language).toBe('ru');
    expect(second.i18next.t('app:_language')).toBe('Русский');
  });
});
