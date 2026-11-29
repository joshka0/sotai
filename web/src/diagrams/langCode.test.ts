import { describe, expect, it } from 'vitest';
import { mapToExcalidrawLangCode } from './langCode';

describe('mapToExcalidrawLangCode', () => {
  it('maps de to Excalidraw\'s de-DE locale', () => {
    expect(mapToExcalidrawLangCode('de')).toBe('de-DE');
  });

  it('maps en to Excalidraw\'s own default "en"', () => {
    expect(mapToExcalidrawLangCode('en')).toBe('en');
  });

  it('maps the other interface languages to their Excalidraw locales', () => {
    expect(mapToExcalidrawLangCode('ru')).toBe('ru-RU');
    expect(mapToExcalidrawLangCode('zh')).toBe('zh-CN');
    expect(mapToExcalidrawLangCode('pt')).toBe('pt-BR');
  });

  it('is case-insensitive and tolerates a region suffix i18next might already carry (e.g. "en-US")', () => {
    expect(mapToExcalidrawLangCode('DE')).toBe('de-DE');
    expect(mapToExcalidrawLangCode('en-US')).toBe('en');
  });

  it('falls back to "en" for an unrecognized or missing language', () => {
    expect(mapToExcalidrawLangCode('pl')).toBe('en');
    expect(mapToExcalidrawLangCode('et')).toBe('en');
    expect(mapToExcalidrawLangCode(undefined)).toBe('en');
    expect(mapToExcalidrawLangCode(null)).toBe('en');
    expect(mapToExcalidrawLangCode('')).toBe('en');
  });
});
