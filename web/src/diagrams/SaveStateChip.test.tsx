// @vitest-environment jsdom
/**
 * The board's save chip prints the time of the last save in the interface language's date locale: 24-hour under
 * English too (operator, 2026-10-30), never the browser's own default (`03:07 PM` on a US browser).
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import i18next from 'i18next';
import { SaveStateChip } from './SaveStateChip';
import { loadLanguage } from '../i18n/load';
import german from './i18n/de.json';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(cleanup);

const chip = (lastSavedAt: Date | null) => <SaveStateChip state="saved" lastSavedAt={lastSavedAt} onRetry={() => {}} bottom={56} innerRef={null} />;

describe('SaveStateChip', () => {
  it('shows the save time on a 24-hour clock under English', () => {
    render(chip(new Date(2026, 9, 16, 15, 7)));

    expect(screen.getByText('Saved 15:07')).toBeTruthy();
  });

  it('pads the hour of a morning save and never shows AM or PM', () => {
    render(chip(new Date(2026, 9, 16, 9, 5)));

    expect(screen.getByText('Saved 09:05')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/AM|PM/);
  });

  it('shows the time in another language (German) after the language switches while mounted', async () => {
    render(chip(new Date(2026, 9, 16, 15, 7)));

    try {
      await act(async () => {
        await loadLanguage('de');
        await i18next.changeLanguage('de');
      });

      expect(screen.getByText(german.board.save.savedAt.replace('{{time}}', '15:07'))).toBeTruthy();
    } finally {
      await act(async () => {
        await i18next.changeLanguage('en');
      });
    }
  });

  it('says only "Saved" when no save time is known', () => {
    render(chip(null));

    expect(screen.getByText('Saved')).toBeTruthy();
  });
});
