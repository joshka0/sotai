// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ZONE_FOLDERS, probe, type Zone } from './zoneProbe.testkit';
import { boot, startedIn } from './boot.testkit';
import { UI_LANGUAGES } from './languages';
import { BUNDLED_LANGUAGES } from './load';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.doUnmock('../editor/i18n');
  localStorage.clear();
});

describe('switching the interface language', () => {
  it('shows the new language everywhere once the switch resolves, saves it on the device and on the profile', async () => {
    const { index, i18next, calls, fetchMock } = await startedIn('en');
    await index.setUiLanguage('de');

    expect(i18next.language).toBe('de');
    expect(localStorage.getItem('sotai:lang')).toBe('de');
    const patch = fetchMock.mock.calls.find(([url]) => url === '/api/me/preferences');
    expect(JSON.parse(String((patch?.[1] as RequestInit).body))).toEqual({ lang: 'de' });
    expect(calls('/api/me/preferences')).toHaveLength(1);

    // A zone whose screens open later (board, table, form, editor) already has German on its first render.
    for (const zone of Object.keys(ZONE_FOLDERS) as Zone[]) {
      const { key, text } = probe(zone, 'de');
      expect(i18next.t(`${zone}:${key}`), `${zone}:${key}`).toBe(text);
    }
  });

  describe('the complete language catalogue', () => {
    let fixture: Awaited<ReturnType<typeof startedIn>>;
    beforeEach(async () => {
      fixture = await startedIn('en');
      await import('../app/i18n/register');
    });
    it('every language the build has can be switched to and answers in its own text', async () => {
      const { index, i18next } = fixture;

      for (const code of [...UI_LANGUAGES.filter((language) => language !== 'en'), 'en']) {
        await index.setUiLanguage(code as never);
        expect(i18next.language, code).toBe(code);

        if (code === 'en') continue;
        const { key, text } = probe('app', code);
        expect(i18next.t(`app:${key}`), code).toBe(text);
      }
    });
  });

  it('a download that fails leaves the language, the saved choice and the profile alone, and rejects', async () => {
    const { index, i18next, hooks, calls } = await startedIn('de');
    hooks.editor = () => Promise.reject(new Error('chunk lang-ja answered 404'));
    await expect(index.setUiLanguage('ja')).rejects.toThrow();
    expect(i18next.language).toBe('de');
    expect(localStorage.getItem('sotai:lang')).toBe('de');
    expect(calls('/api/me/preferences')).toHaveLength(0);
    // No zone leaked half a language: the bundle of the failed language is not partly registered as "loaded".
    expect(i18next.hasResourceBundle('ja', 'app') && i18next.hasResourceBundle('ja', 'editor')).toBe(false);
  });

  it('a failed download is not remembered: the next switch downloads again and succeeds', async () => {
    const { index, i18next, hooks } = await startedIn('de');
    hooks.editor = () => Promise.reject(new Error('connection dropped'));
    await expect(index.setUiLanguage('ja')).rejects.toThrow();
    hooks.editor = (lang, real) => real(lang);
    await index.setUiLanguage('ja');
    expect(i18next.language).toBe('ja');
    expect(localStorage.getItem('sotai:lang')).toBe('ja');
    const { key, text } = probe('editor', 'ja');
    expect(i18next.t(`editor:${key}`)).toBe(text);
  });

  it('one download per language, however many switches ask for it at once or later', async () => {
    const { index, hooks } = await startedIn('de');
    await Promise.all([index.setUiLanguage('ru'), index.setUiLanguage('ru')]);
    await index.setUiLanguage('de');
    await index.setUiLanguage('ru');
    expect(hooks.editorCalls.filter((lang) => lang === 'ru')).toHaveLength(1);
  });

  it('English, the one bundled language, needs no download', async () => {
    expect(BUNDLED_LANGUAGES).toEqual(['en']);
    const { index, i18next, hooks } = await startedIn('de');
    const downloads = [...hooks.editorCalls];
    await index.setUiLanguage('en');
    expect(i18next.language).toBe('en');
    expect(hooks.editorCalls).toEqual(downloads);
  });

  it('a language switched to, then away from, still shows its text when switched to again (no stale bundle)', async () => {
    const { index, i18next } = await startedIn('en');
    await index.setUiLanguage('sv');
    await index.setUiLanguage('et');
    await index.setUiLanguage('sv');
    const { key, text } = probe('tables', 'sv');
    expect(i18next.t(`tables:${key}`)).toBe(text);
  });
});

describe('the profile and the instance default after sign-in (reconcileLanguage)', () => {
  const none = { profile: undefined, instanceDefault: undefined };

  it('a profile language that differs from the device is applied, then written to the device', async () => {
    const { index, i18next } = await startedIn('en');
    await index.reconcileLanguage({ ...none, profile: 'ja' });
    expect(i18next.language).toBe('ja');
    expect(localStorage.getItem('sotai:lang')).toBe('ja');
  });

  it('a profile language equal to the device does nothing', async () => {
    const { index, i18next, hooks } = await startedIn('ru');
    const changed = vi.fn();
    i18next.on('languageChanged', changed);
    const downloads = hooks.editorCalls.length;
    await index.reconcileLanguage({ ...none, profile: 'ru', instanceDefault: 'de' });
    expect(changed).not.toHaveBeenCalled();
    expect(hooks.editorCalls.length).toBe(downloads);
    expect(i18next.language).toBe('ru');
  });

  it('a person who chose sv keeps it when the administrator sets de, on this device and on a new one', async () => {
    const sameDevice = await startedIn('sv');
    await sameDevice.index.reconcileLanguage({ profile: undefined, instanceDefault: 'de' });
    expect(sameDevice.i18next.language).toBe('sv');

    const newDevice = await boot({ browser: ['en'] });
    await newDevice.index.initI18n();
    await newDevice.index.reconcileLanguage({ profile: 'sv', instanceDefault: 'de' });
    expect(newDevice.i18next.language).toBe('sv');
    expect(localStorage.getItem('sotai:lang')).toBe('sv');
  });

  it('no profile and something stored: nothing changes, even when the default differs', async () => {
    const { index, i18next } = await startedIn('ru');
    await index.reconcileLanguage({ profile: undefined, instanceDefault: 'de' });
    expect(i18next.language).toBe('ru');
    expect(localStorage.getItem('sotai:lang')).toBe('ru');
  });

  it('no profile and nothing stored: the instance default is shown but never saved as the person\'s choice', async () => {
    const { index, i18next, calls } = await boot({ browser: ['en'] });
    await index.initI18n();
    await index.reconcileLanguage({ profile: undefined, instanceDefault: 'de' });
    expect(i18next.language).toBe('de');
    expect(i18next.t('app:_language')).toBe('Deutsch');
    expect(localStorage.getItem('sotai:lang')).toBeNull();
    expect(calls('/api/me/preferences')).toHaveLength(0);
  });

  it('when the administrator changes the default, a person with no choice follows it on the next state read, still saving nothing', async () => {
    const { index, i18next } = await boot({ browser: ['en'] });
    await index.initI18n();
    await index.reconcileLanguage({ profile: undefined, instanceDefault: 'de' });
    await index.reconcileLanguage({ profile: undefined, instanceDefault: 'fr' });
    expect(i18next.language).toBe('fr');
    expect(localStorage.getItem('sotai:lang')).toBeNull();
  });

  it('a default equal to the current language does not switch', async () => {
    const { index, i18next } = await boot({ browser: ['sv'], state: { body: { user: null, memberships: {}, signIn: { microsoft: false, bootstrap: false } } } });
    await index.initI18n();
    const changed = vi.fn();
    i18next.on('languageChanged', changed);
    await index.reconcileLanguage({ profile: undefined, instanceDefault: 'sv' });
    expect(changed).not.toHaveBeenCalled();
  });

  it('an unsupported profile value is skipped for the instance default; an unsupported default changes nothing', async () => {
    const { index, i18next } = await boot({ browser: ['en'] });
    await index.initI18n();
    await index.reconcileLanguage({ profile: 'xx' as never, instanceDefault: 'it' });
    expect(i18next.language).toBe('it');
    await index.reconcileLanguage({ profile: undefined, instanceDefault: 'pl' as never });
    expect(i18next.language).toBe('it');
  });

  it('a download that fails rejects, leaving the language and the device unchanged', async () => {
    const { index, i18next, hooks } = await startedIn('de');
    hooks.editor = () => Promise.reject(new Error('offline'));
    await expect(index.reconcileLanguage({ profile: 'ja', instanceDefault: undefined })).rejects.toThrow();
    expect(i18next.language).toBe('de');
    expect(localStorage.getItem('sotai:lang')).toBe('de');

    const fresh = await boot({ browser: ['en'] });
    await fresh.index.initI18n();
    fresh.hooks.editor = () => Promise.reject(new Error('offline'));
    await expect(fresh.index.reconcileLanguage({ profile: undefined, instanceDefault: 'ja' })).rejects.toThrow();
    expect(fresh.i18next.language).toBe('en');
  });
});
