/**
 * The ten machine-translated languages against English, for every bundle folder: web/src zones, their sub-bundles and
 * server/i18n. A translation that drops a placeholder, a plural form or a URL breaks a screen without any type error.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANGUAGE_NAMES } from './languages';
import { bundleFolders, leavesOf, readJson, type Leaf } from './zoneProbe.testkit';

const NEW_LANGUAGES = ['es', 'fr', 'de', 'pt', 'it', 'zh', 'ja', 'ru', 'sv', 'et'] as const;

const PLURAL = /_(zero|one|two|few|many|other)$/;

const FOLDERS = bundleFolders();

const leaves = leavesOf;

const read = readJson;

interface Parsed {
  plain: Map<string, string>;
  families: Map<string, Map<string, string>>;
}

/** Splits leaves into plain strings and plural families (`base` -> category -> text). A family exists where the file has `base_other`. */
function parse(value: unknown): Parsed {
  const all = leaves(value);
  const bases = new Set(all.filter((l) => l.path.endsWith('_other')).map((l) => l.path.slice(0, -'_other'.length)));
  const plain = new Map<string, string>();
  const families = new Map<string, Map<string, string>>();

  for (const { path: p, text } of all) {
    const match = PLURAL.exec(p);
    const base = match ? p.slice(0, match.index) : null;

    if (match && base !== null && bases.has(base)) {
      if (!families.has(base)) families.set(base, new Map());
      families.get(base)!.set(match[1], text);
    } else plain.set(p, text);
  }

  return { plain, families };
}

const multiset = (text: string, pattern: RegExp, group = 0) => [...text.matchAll(pattern)].map((m) => m[group].trim()).sort();

const placeholders = (text: string) => multiset(text, /\{\{\s*([^}]+?)\s*\}\}/g, 1);

/** HTML tags are code and must stay; an `<angle word>` such as `<your token>` is a hint to read, so only its presence is checked. */
const tags = (text: string) => multiset(text, /<\/?(?:a|b|i|u|em|strong|br|code|kbd|span|p|ul|ol|li|div|\d+)(?:\s[^<>]*)?\/?>/g);

const angleGroups = (text: string) => [...text.matchAll(/<[^<>]+>/g)].length;

const nested = (text: string) => multiset(text, /\$t\([^)]*\)/g);

const urls = (text: string) => multiset(text, /https?:\/\/[^\s)"'<>]+/g);

const linkTargets = (text: string) => multiset(text, /\]\(([^)\s]+)/g, 1);

/** Everything that must survive translation unchanged. */
function protectedParts(text: string) {
  return { placeholders: placeholders(text), tags: tags(text), angleGroups: angleGroups(text), nested: nested(text), urls: urls(text), linkTargets: linkTargets(text) };
}

describe('there is a bundle folder per zone and sub-bundle', () => {
  it('finds every zone, its sub-bundles and the server texts', () => {
    expect(FOLDERS.length).toBeGreaterThanOrEqual(25);
  });
});

describe.each(NEW_LANGUAGES)('%s against English', (code) => {
  const categories = new Intl.PluralRules(code).resolvedOptions().pluralCategories;

  it('has a valid bundle file in every folder, with exactly the keys of English apart from plural forms', () => {
    const problems: string[] = [];

    for (const folder of FOLDERS) {
      const file = path.join(folder, `${code}.json`);

      if (!fs.existsSync(file)) {
        problems.push(`${file} is missing`);
        continue;
      }

      const english = parse(read(folder, 'en'));
      const translated = parse(read(folder, code));
      const missing = [...english.plain.keys()].filter((k) => !translated.plain.has(k));
      const extra = [...translated.plain.keys()].filter((k) => !english.plain.has(k));
      const missingFamilies = [...english.families.keys()].filter((k) => !translated.families.has(k));
      const extraFamilies = [...translated.families.keys()].filter((k) => !english.families.has(k));

      for (const key of [...missing, ...missingFamilies]) problems.push(`${file}: missing ${key}`);

      for (const key of [...extra, ...extraFamilies]) problems.push(`${file}: extra ${key}`);
    }

    expect(problems).toEqual([]);
  });

  it('has no empty or blank string', () => {
    const blank: string[] = [];

    for (const folder of FOLDERS) for (const leaf of leaves(read(folder, code))) if (leaf.text.trim() === '') blank.push(`${folder}/${code}.json ${leaf.path}`);
    expect(blank).toEqual([]);
  });

  it('keeps every placeholder, HTML tag, <angle group>, $t() reference, URL and link target of the English string', () => {
    const problems: string[] = [];

    for (const folder of FOLDERS) {
      const english = parse(read(folder, 'en'));
      const translated = parse(read(folder, code));

      for (const [key, text] of english.plain) {
        const other = translated.plain.get(key);

        if (other === undefined) continue;
        const want = protectedParts(text);
        const got = protectedParts(other);

        for (const part of Object.keys(want) as (keyof typeof want)[]) {
          if (JSON.stringify(want[part]) !== JSON.stringify(got[part])) problems.push(`${folder}/${code}.json ${key}: ${part} ${JSON.stringify(got[part])}, English ${JSON.stringify(want[part])}`);
        }
      }
    }

    expect(problems).toEqual([]);
  });

  it('keeps every list the length of the English list', () => {
    const problems: string[] = [];

    const lengths = (value: unknown, prefix = ''): [string, number][] =>
      Array.isArray(value)
        ? [[prefix, value.length], ...value.flatMap((child, i) => lengths(child, `${prefix}[${i}]`))]
        : value && typeof value === 'object'
          ? Object.entries(value).flatMap(([k, child]) => lengths(child, prefix ? `${prefix}.${k}` : k))
          : [];

    for (const folder of FOLDERS) {
      const want = new Map(lengths(read(folder, 'en')));
      const got = new Map(lengths(read(folder, code)));

      for (const [key, length] of want) if (got.get(key) !== length) problems.push(`${folder}/${code}.json ${key}: ${got.get(key)} items, English ${length}`);
    }

    expect(problems).toEqual([]);
  });

  it('is not English with a new file name: few strings equal English, and no screen-sized bundle is a copy', () => {
    const real = (text: string) => /[A-Za-z]{4}/.test(text) && !/^https?:/.test(text);
    let same = 0;
    let total = 0;
    const copies: string[] = [];

    for (const folder of FOLDERS) {
      const english = leaves(read(folder, 'en')).filter((l) => real(l.text));
      const translated = new Map(leaves(read(folder, code)).map((l) => [l.path, l.text]));
      const identical = english.filter((l) => translated.get(l.path) === l.text).length;
      same += identical;
      total += english.length;

      if (english.length >= 10 && identical / english.length > 0.5) copies.push(`${folder}/${code}.json: ${identical} of ${english.length} equal English`);
    }

    expect(copies).toEqual([]);
    expect(same / total).toBeLessThan(0.15);
  });

  it('names itself in the app bundle, and only there', () => {
    const own = (read('web/src/app/i18n', code) as { _language?: string })._language;
    expect(own).toBe(LANGUAGE_NAMES[code]);
    const elsewhere: string[] = [];

    for (const folder of FOLDERS) {
      if (folder === path.resolve('web/src/app/i18n')) continue;

      if (leaves(read(folder, code)).some((l) => l.path === '_language' || l.path.endsWith('._language'))) elsewhere.push(folder);
    }

    expect(elsewhere).toEqual([]);
  });
});

describe('the language names', () => {
  it('are each language\'s own name', () => {
    expect(NEW_LANGUAGES.map((code) => LANGUAGE_NAMES[code])).toEqual(['Español', 'Français', 'Deutsch', 'Português', 'Italiano', '中文', '日本語', 'Русский', 'Svenska', 'Eesti']);
  });
});
