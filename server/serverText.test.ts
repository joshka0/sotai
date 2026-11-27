import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { uiLanguageSchema } from '../shared/uiLanguage.js';
import { resolveTextLanguage, serverText, serverTextLanguages } from './serverText.js';

describe('serverText', () => {
  it('ships English and every other interface language', () => {
    expect(serverTextLanguages()).toEqual(expect.arrayContaining(['en', ...uiLanguageSchema.options]));
  });

  it('prefers the saved language when there is a bundle for it', () => {
    expect(resolveTextLanguage('de', 'en-US,en;q=0.9')).toBe('de');
  });

  it('falls back to the browser languages, in order', () => {
    expect(resolveTextLanguage(undefined, 'pl-PL,de;q=0.8,en;q=0.5')).toBe('de');
    expect(resolveTextLanguage('xx', 'en-GB')).toBe('en');
  });

  it('treats a Russian browser as Russian', () => {
    expect(resolveTextLanguage(undefined, 'ru-RU,ru;q=0.9,en;q=0.5')).toBe('ru');
    expect(resolveTextLanguage('ru', 'en-GB')).toBe('ru');
  });

  it('falls back to English when nothing matches', () => {
    expect(resolveTextLanguage(undefined, 'pl-PL,nl;q=0.8')).toBe('en');
    expect(resolveTextLanguage(null, null)).toBe('en');
  });

  it('writes the text in the requested language, English otherwise', () => {
    expect(serverText('table.defaultView', 'en')).toBe('All records');
    expect(serverText('table.defaultView', 'de')).not.toBe('All records');
    expect(serverText('table.defaultView', 'xx')).toBe('All records');
    expect(serverText('table.defaultView')).toBe('All records');
  });
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe('serverText: OAuth consent page', () => {
  it('has every oauth key in every bundle that ships', () => {
    const keysOf = (lang: string) =>
      Object.keys(JSON.parse(readFileSync(path.join(__dirname, 'i18n', `${lang}.json`), 'utf8'))).filter((k) => k.startsWith('oauth.'));

    const english = keysOf('en').sort();
    expect(english.length).toBeGreaterThan(0);

    for (const lang of serverTextLanguages()) expect(keysOf(lang).sort()).toEqual(english);
  });
});
