/**
 * The strings of the space home panel and of the all-spaces switcher exist in every interface language with the
 * plural forms that language needs (failure list P34, P35, W13). The panel renders in another language in
 * spaceHome/page/locale.runtime.test.tsx; this checks the bundles themselves, so a key missing in one language, an
 * empty value, or a missing plural form fails here by name.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { UI_LANGUAGES } from '../../i18n/languages';

const here = import.meta.dirname;

const read = (file: string): Record<string, unknown> => JSON.parse(fs.readFileSync(path.join(here, file), 'utf8')) as Record<string, unknown>;

/** Leaf keys by dotted path; a plural family (`pages_one`, `pages_few` ...) becomes one entry with its forms. */
function leaves(value: unknown, prefix = '', out = new Map<string, string[]>()): Map<string, string[]> {
  if (typeof value === 'string') {
    const match = /^(.*)_(zero|one|two|few|many|other)$/.exec(prefix);
    const key = match ? match[1] : prefix;
    out.set(key, [...(out.get(key) ?? []), match ? match[2] : '']);

    return out;
  }

  for (const [name, child] of Object.entries(value as Record<string, unknown>)) leaves(child, prefix ? `${prefix}.${name}` : name, out);

  return out;
}

function values(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else for (const child of Object.values(value as Record<string, unknown>)) values(child, out);

  return out;
}

const OTHERS = UI_LANGUAGES.filter((code) => code !== 'en');

/** The plural forms i18next asks a language for: the categories of `Intl.PluralRules`, as in i18next itself. */
const pluralForms = (code: string) => [...new Intl.PluralRules(code).resolvedOptions().pluralCategories].sort();

describe('space home bundles', () => {
  const en = read('spaceHome/en.json');
  const bundles = OTHERS.map((code) => [code, read(`spaceHome/${code}.json`)] as const);

  it('define the same keys in English and every other language', () => {
    expect(bundles.length).toBeGreaterThan(0);

    for (const [code, bundle] of bundles) expect([...leaves(bundle).keys()].sort(), code).toEqual([...leaves(en).keys()].sort());
  });

  it('give every count its plural forms: one and other in English; the forms of its plural rules in every other language', () => {
    const plural = (bundle: Record<string, unknown>) => [...leaves(bundle)].filter(([, forms]) => forms[0] !== '');
    expect(plural(en).length).toBeGreaterThan(0);

    for (const [key, forms] of plural(en)) expect(forms.sort(), `en ${key}`).toEqual(['one', 'other']);

    // Russian, like the Ukrainian this test was written for, needs four forms.
    expect(pluralForms('ru')).toEqual(['few', 'many', 'one', 'other']);

    for (const [code, bundle] of bundles) {
      expect(plural(bundle).length, code).toBe(plural(en).length);

      for (const [key, forms] of plural(bundle)) expect(forms.sort(), `${code} ${key}`).toEqual(pluralForms(code));
    }
  });

  it('leave no value empty, and translate rather than copy the English text', () => {
    for (const [code, bundle] of [['en', en] as const, ...bundles]) expect(values(bundle).filter((text) => text.trim() === ''), code).toEqual([]);
    const english = values(en);
    // Checked on Russian: French legitimately shares words such as "Sections" and "pages" with English.
    expect(values(read('spaceHome/ru.json')).filter((text) => english.includes(text))).toEqual([]);
  });
});

describe('switcher scope label', () => {
  it('"Search in all spaces" exists in English and has its own text in every other language', () => {
    const get = (file: string) => ((read(file).search as { saved: { resetScope: string } }).saved.resetScope);
    expect(get('en.json')).toBe('Search in all spaces');

    for (const code of OTHERS) {
      expect(get(`${code}.json`).trim(), code).not.toBe('');
      expect(get(`${code}.json`), code).not.toBe(get('en.json'));
    }
  });
});
