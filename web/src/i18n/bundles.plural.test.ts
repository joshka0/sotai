/**
 * Plural families of the ten languages. Each family has exactly the categories of `Intl.PluralRules` for the
 * language, and each form keeps the count where the form can be chosen for a number other than 1.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { bundleFolders, leavesOf, readJson } from './zoneProbe.testkit';

const NEW_LANGUAGES = ['es', 'fr', 'de', 'pt', 'it', 'zh', 'ja', 'ru', 'sv', 'et'] as const;

/** In these languages the `one` form is used only for exactly 1, so it may leave out `{{count}}`; in ru, fr and pt it also covers 21, 0 and 1.5. */
const ONE_MEANS_ONE = new Set(['de', 'sv', 'et', 'es', 'it']);

const PLURAL = /_(zero|one|two|few|many|other)$/;

const FOLDERS = bundleFolders();

function families(value: unknown): Map<string, Map<string, string>> {
  const all = leavesOf(value);
  const bases = new Set(all.filter((l) => l.path.endsWith('_other')).map((l) => l.path.slice(0, -'_other'.length)));
  const found = new Map<string, Map<string, string>>();

  for (const { path: p, text } of all) {
    const match = PLURAL.exec(p);

    if (!match || !bases.has(p.slice(0, match.index))) continue;
    const base = p.slice(0, match.index);

    if (!found.has(base)) found.set(base, new Map());
    found.get(base)!.set(match[1], text);
  }

  return found;
}

const placeholders = (text: string) => [...text.matchAll(/\{\{\s*([^}]+?)\s*\}\}/g)].map((m) => m[1].trim()).sort();

describe.each(NEW_LANGUAGES)('%s plural forms', (code) => {
  const categories = [...new Intl.PluralRules(code).resolvedOptions().pluralCategories].sort();

  it('has exactly the plural categories of the language in every family', () => {
    const problems: string[] = [];

    for (const folder of FOLDERS) {
      if (!fs.existsSync(path.join(folder, `${code}.json`))) continue;

      for (const [base, forms] of families(readJson(folder, code))) {
        const have = [...forms.keys()].sort();

        if (JSON.stringify(have) !== JSON.stringify(categories)) problems.push(`${folder}/${code}.json ${base}: ${have.join(',')}, needs ${categories.join(',')}`);
      }
    }

    expect(problems).toEqual([]);
  });

  it('keeps the count in every form that can be chosen for a number other than 1, and adds no placeholder English lacks', () => {
    const problems: string[] = [];

    for (const folder of FOLDERS) {
      const english = families(readJson(folder, 'en'));

      for (const [base, forms] of families(readJson(folder, code))) {
        const englishOther = english.get(base)?.get('other');

        if (englishOther === undefined) continue;
        const allowed = new Set([...english.get(base)!.values()].flatMap(placeholders));

        for (const [category, text] of forms) {
          const got = placeholders(text);

          for (const name of got) if (!allowed.has(name)) problems.push(`${folder}/${code}.json ${base}_${category}: unknown placeholder ${name}`);

          if (category === 'one' && ONE_MEANS_ONE.has(code)) continue;

          if (JSON.stringify(got) !== JSON.stringify(placeholders(englishOther))) problems.push(`${folder}/${code}.json ${base}_${category}: placeholders ${JSON.stringify(got)}, English other ${JSON.stringify(placeholders(englishOther))}`);
        }
      }
    }

    expect(problems).toEqual([]);
  });

  it('English itself has the two forms, so the family test above has something to compare', () => {
    const english = FOLDERS.flatMap((folder) => [...families(readJson(folder, 'en')).values()]);
    expect(english.length).toBeGreaterThan(5);

    for (const forms of english) expect([...forms.keys()].sort()).toEqual(['one', 'other']);
  });
});
