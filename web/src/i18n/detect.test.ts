import { describe, expect, it } from 'vitest';
import { UI_LANGUAGES, toUiLanguage } from './languages';
import { pickInitialLanguage } from './index';

describe('interface languages', () => {
  it('are eleven, English first', () => {
    expect([...UI_LANGUAGES]).toEqual(['en', 'de', 'es', 'et', 'fr', 'it', 'ja', 'pt', 'ru', 'sv', 'zh']);
  });
});

describe('toUiLanguage', () => {
  it('accepts a language with or without a region, in any case', () => {
    expect(toUiLanguage('de')).toBe('de');
    expect(toUiLanguage('de-AT')).toBe('de');
    expect(toUiLanguage('EN-gb')).toBe('en');
  });

  it('accepts Russian as Russian', () => {
    expect(toUiLanguage('ru')).toBe('ru');
    expect(toUiLanguage('ru-RU')).toBe('ru');
  });

  it('rejects everything else', () => {
    expect(toUiLanguage('pl-PL')).toBeNull();
    expect(toUiLanguage('')).toBeNull();
    expect(toUiLanguage(null)).toBeNull();
    expect(toUiLanguage(undefined)).toBeNull();
  });
});

describe('pickInitialLanguage', () => {
  it('prefers the saved choice, and a saved ru stays ru', () => {
    expect(pickInitialLanguage('en', null, ['de'])).toBe('en');
    expect(pickInitialLanguage('ru', null, ['en'])).toBe('ru');
  });

  it('reads the browser languages in order; a Russian browser gets Russian', () => {
    expect(pickInitialLanguage(null, null, ['ru-RU', 'en-US'])).toBe('ru');
    expect(pickInitialLanguage(null, null, ['pl-PL', 'en-US', 'de'])).toBe('en');
    expect(pickInitialLanguage('xx', null, ['de-DE'])).toBe('de');
  });

  it('falls back to English when nothing matches', () => {
    expect(pickInitialLanguage(null, null, ['pl-PL', 'nl'])).toBe('en');
    expect(pickInitialLanguage(null, null, [])).toBe('en');
  });
});
