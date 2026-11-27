// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { startedIn } from './boot.testkit';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.doUnmock('../editor/i18n');
  localStorage.clear();
});

// Red on this branch: the displayed language ends on ja, but the older switch still writes ru to localStorage and the profile.
  it('two quick switches end on the newer one, even when the older download finishes last', async () => {
    const { index, i18next, hooks, fetchMock } = await startedIn('en');
    let finishRussian!: () => void;
    hooks.editor = (lang, real) =>
      lang === 'ru' ? new Promise<void>((resolve) => { finishRussian = () => void real(lang).then(resolve); }) : real(lang);

    const older = index.setUiLanguage('ru');
    await index.setUiLanguage('ja');
    finishRussian();
    await older;

    expect(i18next.language).toBe('ja');
    // What is remembered is what the person chose last, or the next start opens in the older choice.
    expect(localStorage.getItem('sotai:lang')).toBe('ja');
    const saved = fetchMock.mock.calls.filter(([url]) => url === '/api/me/preferences').map(([, init]) => JSON.parse(String((init as RequestInit).body)).lang);
    expect(saved.at(-1)).toBe('ja');
  });

