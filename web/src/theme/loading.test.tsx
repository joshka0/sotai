// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18next from 'i18next';
import { useTranslation } from 'react-i18next';
import neutral from '../../../themes/sotai/theme.json';
import { initTheme, productName } from './index';
import { Brand } from './Brand';
import { initI18n } from '../i18n';
import { useDocumentTitle } from '../app/hooks';
import { TestTitleProvider } from '../app/fk/root/testRoute';

beforeEach(() => { localStorage.clear(); });

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function Identity() {
  const { t } = useTranslation(); useDocumentTitle('Page');

  return <><Brand /><p>{t('themeTestLogin')}</p></>;
}

describe('theme loading without a startup dependency', () => {
  it.each([null, '{', '{}'])('keeps the bundled theme on a failed first request with cache %s', async cached => {
    if (cached) localStorage.setItem('sotai:instance-theme', cached);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await expect(initTheme()).resolves.toBeUndefined();
    expect(productName()).toBe('Sotai');
  });
  it('shows a cached theme immediately while revalidating it', async () => {
    localStorage.setItem('sotai:instance-theme', JSON.stringify({ ...neutral, name: 'Cached Wiki' }));
    let finish: (response: Response) => void = () => {};

    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(resolve => { finish = resolve; })));
    const loading = initTheme();
    expect(productName()).toBe('Cached Wiki');
    finish(new Response(JSON.stringify(neutral))); await loading;
  });
  it('updates the mounted brand, translations and page title when the instance theme arrives', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(neutral))));
    await initTheme(); await initI18n();
    i18next.addResourceBundle('en', 'app', { themeTestLogin: 'Log in to {{productName}}' }, true, true);
    render(<TestTitleProvider><Identity /></TestTitleProvider>); expect(screen.getByText('Log in to Sotai')).toBeTruthy();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ ...neutral, name: 'Atlas Wiki' }))));
    await act(() => initTheme());
    expect(screen.getByText('Atlas Wiki')).toBeTruthy();
    expect(screen.getByText('Log in to Atlas Wiki')).toBeTruthy();
    expect(document.title).toBe('Page · Atlas Wiki');
  });
});
