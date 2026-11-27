// @vitest-environment jsdom
/**
 * Only English is in the entry bundle; every other language registers when `loadLanguage` resolves,
 * in every zone and every sub-bundle, so a screen that opens later already has its text.
 */
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ZONE_FOLDERS, probe, probeIn, type Zone } from './zoneProbe.testkit';
import { UI_LANGUAGES } from './languages';

const ZONES = Object.keys(ZONE_FOLDERS) as Zone[];

const LAZY = UI_LANGUAGES.filter((code) => code !== 'en');

/** The sub-bundle folders merged into the `app` namespace, and the editor's paste properties. */
const APP_PARTS = ['brand', 'removal', 'ingest', 'runtime', 'request', 'chat', 'spaceHome', 'taskBoard', 'pageKinds', 'switcher', 'general', 'signIn', 'inviteAccept']
  .map((part) => ({ part, folder: `web/src/app/i18n/${part}`, ns: 'app' }))
  .concat([
    { part: 'comments', folder: 'web/src/app/comments/i18n', ns: 'app' },
    { part: 'tasks', folder: 'web/src/app/tasks/i18n', ns: 'app' },
    { part: 'properties', folder: 'web/src/app/properties/i18n', ns: 'app' },
    { part: 'pasteProps', folder: 'web/src/editor/i18n/pasteProps', ns: 'editor' },
  ]);

/** A fresh module graph with every zone imported, as the app does through its components, and nothing loaded yet. */
async function freshApp() {
  vi.resetModules();
  const i18next = (await import('i18next')).default;

  for (const zone of ['../app/i18n/register', '../editor/i18n', '../diagrams/i18n/register', '../markdown/i18n/register', '../tables/i18n/register', '../bases/i18n/register', '../forms/i18n/register']) {
    await import(/* @vite-ignore */ zone);
  }

  const { loadLanguage } = await import('./load');

  return { i18next, loadLanguage };
}

let app: Awaited<ReturnType<typeof freshApp>>;

beforeEach(async () => { app = await freshApp(); });

afterEach(() => vi.restoreAllMocks());

describe('what the app ships before any language is chosen', () => {
  it('has English in every zone, and none of the other languages in any', async () => {
    const { i18next } = app;
    expect(LAZY.length).toBeGreaterThan(0);

    for (const zone of ZONES) {
      for (const code of ['en']) expect(i18next.hasResourceBundle(code, zone), `${code} ${zone}`).toBe(true);

      for (const code of LAZY) expect(i18next.hasResourceBundle(code, zone), `${code} ${zone}`).toBe(false);
    }
  });

  it('loads English again without a download', async () => {
    const { loadLanguage } = app;
    await expect(loadLanguage('en')).resolves.toBeUndefined();
  });
});

describe.each(LAZY)('after loadLanguage(%s)', (code) => {
  it('every zone has the language, and a lookup in each answers in it', async () => {
    const { i18next, loadLanguage } = app;
    await loadLanguage(code as never);
    await i18next.changeLanguage(code);

    for (const zone of ZONES) {
      expect(i18next.hasResourceBundle(code, zone), zone).toBe(true);
      const { key, text } = probe(zone, code);
      expect(i18next.t(`${zone}:${key}`), `${zone}:${key}`).toBe(text);
    }
  });

  it('every sub-bundle added its keys to the app namespace without erasing the top-level ones', async () => {
    const { i18next, loadLanguage } = app;
    await loadLanguage(code as never);
    await i18next.changeLanguage(code);
    const top = probe('app', code);
    expect(i18next.t(`app:${top.key}`)).toBe(top.text);
    expect(i18next.t('app:_language')).not.toBe('_language');

    for (const { part, folder, ns } of APP_PARTS) {
      const { key, options, expected } = probeIn(path.resolve(folder), code);
      expect(i18next.t(`${ns}:${key}`, options), `${part}: ${key}`).toBe(expected);
    }
  });
});
