// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { screen } from '@testing-library/react';
import i18next from 'i18next';
import { UI_LANGUAGES } from '../../../i18n/languages';
import { jsonResponse } from '../../fk/network.steps';
import { startImportReport } from './acceptance.steps';

test.each(UI_LANGUAGES)('request errors use the report %s locale even when the global locale differs', async locale => {
  await i18next.changeLanguage(UI_LANGUAGES.find(language => language !== locale) ?? locale);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: 'deliberate refusal' }, 403)));
  const runtime = startImportReport('job-a', locale);

  try {
    expect((await screen.findByRole('alert')).textContent).toBe(String(i18next.getFixedT(locale, 'app')('errors.status.forbidden')));
    expect(screen.queryByTestId('import-pages')).toBeNull();
  } finally {
    runtime.dispose(); vi.unstubAllGlobals(); await i18next.changeLanguage('en');
  }
});
