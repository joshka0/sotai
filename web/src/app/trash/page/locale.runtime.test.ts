// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import i18next from 'i18next';
import { UI_LANGUAGES } from '../../../i18n/languages';
import { jsonResponse } from '../../fk/network.steps';
import { makeTrashListFixture, plan, startTrashPage } from './acceptance.steps';

test.each(UI_LANGUAGES)('TR-11 restore errors use the page %s locale after an inbound locale change', async locale => {
  const initial = UI_LANGUAGES.find(language => language !== locale) ?? locale;
  await i18next.changeLanguage(initial);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(jsonResponse(makeTrashListFixture({ items: [plan], total: 1 })))
    .mockResolvedValueOnce(jsonResponse({ error: 'deliberate refusal' }, 403)));
  const handle = startTrashPage({ locale: initial }); const toasts: string[] = [];
  handle.observeToasts(value => toasts.push(value.text));

  try {
    await screen.findByText('Work plan'); handle.changeLocale(locale);
    const t = i18next.getFixedT(locale, 'app');
    fireEvent.click(await screen.findByRole('button', { name: String(t('trash.restore')) }));
    await vi.waitFor(() => { expect(toasts).toEqual([String(t('errors.status.forbidden'))]); });
  } finally { handle.dispose(); vi.unstubAllGlobals(); await i18next.changeLanguage('en'); }
});
