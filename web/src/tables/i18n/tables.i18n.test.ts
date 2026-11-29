import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { UI_LANGUAGES } from '../../i18n/languages';
import en from './en.json';

const flatten = (value: unknown, prefix = ''): Record<string, string> => value !== null && typeof value === 'object'
  ? Object.assign({}, ...Object.entries(value).map(([key, inner]) => flatten(inner, prefix === '' ? key : `${prefix}.${key}`)))
  : { [prefix]: String(value) };

const placeholders = (text: string) => [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map(match => match[1]).sort();

const english = flatten(en);

const bundle = (code: string) => flatten(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, `${code}.json`), 'utf8')));

describe.each(UI_LANGUAGES.filter((code) => code !== 'en'))('the tables text bundles: en and %s', (code) => {
  const translated = bundle(code);

  it('TP-196 en and the language hold the same keys', () => {
    const missing = Object.keys(english).filter(key => !(key in translated));
    const extra = Object.keys(translated).filter(key => !(key in english));
    expect({ missing, extra }).toEqual({ missing: [], extra: [] });
  });

  it('TP-198 every key fills the same names and numbers in both languages, and no translated text is empty', () => {
    const mismatched = Object.keys(english).filter(key => key in translated && placeholders(english[key]).join() !== placeholders(translated[key]).join());
    expect(mismatched).toEqual([]);
    expect(Object.entries(translated).filter(([, text]) => text.trim() === '')).toEqual([]);
  });

  it('TP-195 the bundle is translated: most texts differ from English', () => {
    const same = Object.keys(english).filter(key => english[key] === translated[key] && /[A-Za-z]{4,}/.test(english[key]));
    expect(same.length / Object.keys(english).length).toBeLessThan(0.1);
  });
});

describe('the removal of react-datasheet-grid', () => {
  const root = path.resolve(import.meta.dirname, '../../../..');
  it('TP-205 the library is in neither package.json nor the lockfile', () => {
    for (const file of ['package.json', 'package-lock.json']) {
      const text = fs.existsSync(path.join(root, file)) ? fs.readFileSync(path.join(root, file), 'utf8') : '';
      expect(text, file).not.toContain('react-datasheet-grid');
    }
  });
});
