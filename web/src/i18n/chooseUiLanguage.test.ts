import { describe, expect, it } from 'vitest';
import { UI_LANGUAGES, chooseUiLanguage, toUiLanguage } from './languages';

type Sources = Parameters<typeof chooseUiLanguage>[0];

/** The precedence of ADR 0033: saved choice, instance default, first supported browser language, English. */
describe('chooseUiLanguage', () => {
  const rows: [string, Sources, string][] = [
    ['saved beats instance default and browser', { saved: 'de', instanceDefault: 'fr', browser: ['ru-RU'] }, 'de'],
    ['instance default beats browser when nothing is saved', { saved: null, instanceDefault: 'fr', browser: ['ru-RU'] }, 'fr'],
    ['browser decides when nothing is saved and no default is set', { saved: undefined, instanceDefault: null, browser: ['ru-RU', 'en-US'] }, 'ru'],
    ['English when nothing is saved, set or supported', { browser: ['pl-PL', 'nl'] }, 'en'],
    ['English for an empty browser list', { saved: null, instanceDefault: null, browser: [] }, 'en'],
    ['an unsupported browser language gets English', { browser: ['pl'] }, 'en'],
    ['a saved ru stays ru, whatever the default', { saved: 'ru', instanceDefault: 'fr', browser: [] }, 'ru'],
    ['a saved ru-RU stays ru', { saved: 'ru-RU', instanceDefault: 'de', browser: ['en'] }, 'ru'],
    ['an unsupported saved value is skipped for the instance default', { saved: 'xx', instanceDefault: 'fr', browser: ['ru'] }, 'fr'],
    ['an unsupported saved value and default fall to the browser', { saved: 'pl', instanceDefault: 'xx', browser: ['sv-FI'] }, 'sv'],
    ['an unsupported saved value, default and browser give English', { saved: 'pl', instanceDefault: 'nl', browser: ['cs'] }, 'en'],
    ['an empty saved value counts as absent', { saved: '', instanceDefault: 'it', browser: ['ru'] }, 'it'],
    ['a one-letter value is unsupported, not a crash', { saved: 'e', instanceDefault: 'f', browser: ['de'] }, 'de'],
    ['the first supported browser language wins, skipping unsupported ones', { browser: ['pl', 'cs', 'pt-BR', 'ja'] }, 'pt'],
    ['null and undefined browser entries are skipped', { browser: [undefined, null, 'et-EE'] }, 'et'],
    ['region and case normalise in the instance slot', { instanceDefault: 'ZH-cn', browser: ['en'] }, 'zh'],
    ['region and case normalise in the saved slot', { saved: 'PT-pt', instanceDefault: 'de', browser: [] }, 'pt'],
    ['a person who chose sv keeps it when an administrator sets de', { saved: 'sv', instanceDefault: 'de', browser: ['de'] }, 'sv'],
    ['a prototype key is not a language', { saved: '__proto__', instanceDefault: 'constructor', browser: ['toString'] }, 'en'],
  ];

  it.each(rows)('%s', (_name, sources, expected) => {
    expect(chooseUiLanguage(sources)).toBe(expected);
  });

  it('every one of the eleven languages wins in each slot, in lower case and as a regional upper-case tag', () => {
    expect(UI_LANGUAGES).toHaveLength(11);

    for (const code of UI_LANGUAGES) {
      const other = code === 'ja' ? 'sv' : 'ja';

      for (const spelled of [code, `${code.toUpperCase()}-xx`]) {
        expect(chooseUiLanguage({ saved: spelled, instanceDefault: other, browser: [other] }), `saved ${spelled}`).toBe(code);
        expect(chooseUiLanguage({ saved: null, instanceDefault: spelled, browser: [other] }), `instance ${spelled}`).toBe(code);
        expect(chooseUiLanguage({ saved: null, instanceDefault: null, browser: ['pl', spelled, other] }), `browser ${spelled}`).toBe(code);
      }
    }
  });
});

describe('toUiLanguage', () => {
  it('maps regional and script tags of the new languages to their base language', () => {
    expect(toUiLanguage('ZH-cn')).toBe('zh');
    expect(toUiLanguage('zh-TW')).toBe('zh');
    expect(toUiLanguage('pt-BR')).toBe('pt');
    expect(toUiLanguage('pt-PT')).toBe('pt');
    expect(toUiLanguage('sv-FI')).toBe('sv');
    expect(toUiLanguage('ru_RU')).toBe('ru');
  });
});
