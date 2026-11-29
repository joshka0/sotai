import { describe, expect, it } from 'vitest';
import { LANGUAGE_NAMES, UI_LANGUAGES } from './languages';
import { BUNDLED_LANGUAGES } from './load';

/** Every folder a zone reads its `<lang>.json` files from (see the register modules). */
const FOLDERS = import.meta.glob('../**/i18n/**/*.json', { import: 'default', query: '?url' });

const APP_BUNDLES = import.meta.glob('../app/i18n/*.json', { eager: true, import: '_language' });

function languagesIn(folder: string): string[] {
  return Object.keys(FOLDERS)
    .filter((file) => file.slice(0, file.lastIndexOf('/')) === folder)
    .map((file) => file.slice(file.lastIndexOf('/') + 1, -'.json'.length))
    .sort();
}

describe('the language list and the bundle files', () => {
  it('the app folder has one bundle per language in the list', () => {
    expect(languagesIn('../app/i18n')).toEqual([...UI_LANGUAGES].sort());
  });

  it('every language has its own name in the list, equal to the `_language` key of its app bundle', () => {
    for (const [file, name] of Object.entries(APP_BUNDLES)) {
      const code = file.slice(file.lastIndexOf('/') + 1, -'.json'.length);
      expect(LANGUAGE_NAMES[code as keyof typeof LANGUAGE_NAMES], code).toBe(name);
    }
  });

  it('every folder that has a bundle for a bundled language is meant to ship it, and no folder has a file for a code outside the list', () => {
    const folders = new Set(Object.keys(FOLDERS).map((file) => file.slice(0, file.lastIndexOf('/'))));

    for (const folder of folders) {
      for (const code of languagesIn(folder)) expect(UI_LANGUAGES, `${folder}/${code}.json`).toContain(code);
    }

    for (const code of BUNDLED_LANGUAGES) expect(languagesIn('../app/i18n'), code).toContain(code);
  });
});
