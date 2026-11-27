import { afterAll, describe, expect, it } from 'vitest';
import i18next from 'i18next';
import { UI_LANGUAGES } from '../../../i18n/languages';
import { loadLanguage } from '../../i18n/register';

const BUNDLES = import.meta.glob('../i18n/*.json', { eager: true, import: 'default' }) as Record<string, { sharedLinks: Record<string, unknown> }>;

const bundle = (language: string) => BUNDLES[`../i18n/${language}.json`]?.sharedLinks;

const KEYS = ['title', 'empty', 'loadFailed', 'space', 'createdBy', 'created', 'expires', 'never', 'notWorking'];

const EAGER = ['en'];

const LAZY = UI_LANGUAGES.filter(language => !EAGER.includes(language));

describe('the Shared links bundles', () => {
  it('there is one bundle for every interface language', () => {
    expect(Object.keys(BUNDLES).map(file => file.slice('../i18n/'.length, -'.json'.length)).sort()).toEqual([...UI_LANGUAGES].sort());
  });

  it.each(UI_LANGUAGES)('%s has exactly the nine keys, each with text', language => {
    const texts = bundle(language);
    expect(Object.keys(texts).sort()).toEqual([...KEYS].sort());

    for (const key of KEYS) {
      expect(typeof texts[key], `${language} ${key}`).toBe('string');
      expect((texts[key] as string).trim(), `${language} ${key}`).not.toBe('');
    }
  });

  it('a language other than English has its own words for the title, not the English copy', () => {
    for (const language of UI_LANGUAGES.filter(code => code !== 'en')) expect(bundle(language).title, language).not.toBe(bundle('en').title);
  });
});

describe('the Shared links bundles are registered in the app namespace', () => {
  afterAll(async () => { await i18next.changeLanguage('en'); });

  it.each(EAGER)('%s is there as soon as the app starts', language => {
    for (const key of KEYS) expect(i18next.getResource(language, 'app', `sharedLinks.${key}`), `${language} ${key}`).toBe(bundle(language)[key]);
  });

  it.each(LAZY)('%s arrives when its language loads', async language => {
    await loadLanguage(language);

    for (const key of KEYS) expect(i18next.getResource(language, 'app', `sharedLinks.${key}`), `${language} ${key}`).toBe(bundle(language)[key]);
  });
});
