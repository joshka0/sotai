import fs from 'node:fs';
import path from 'node:path';

/** The namespace of each zone and the folder its `<code>.json` files live in. */
export const ZONE_FOLDERS = {
  app: 'web/src/app/i18n',
  editor: 'web/src/editor/i18n',
  diagrams: 'web/src/diagrams/i18n',
  markdown: 'web/src/markdown/i18n',
  tables: 'web/src/tables/i18n',
  bases: 'web/src/bases/i18n',
  forms: 'web/src/forms/i18n',
} as const;

export type Zone = keyof typeof ZONE_FOLDERS;

export function readBundle(zone: Zone, code: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.resolve(ZONE_FOLDERS[zone], `${code}.json`), 'utf8'));
}

function leaves(value: unknown, prefix = ''): [string, string][] {
  if (typeof value === 'string') return [[prefix, value]];

  if (!value || typeof value !== 'object') return [];

  return Object.entries(value).flatMap(([key, child]) => leaves(child, prefix ? `${prefix}.${key}` : key));
}

/**
 * A key of a zone whose text in `code` is plain (no placeholder, no plural suffix, no nesting reference) and differs
 * from English, with the text the bundle file holds for it. A lookup that returns this text proves the language
 * reached i18next; English or the bare key proves it did not. The text comes from the file, not from the loader.
 */
export function probe(zone: Zone, code: string): { key: string; text: string } {
  return probeIn(path.resolve(ZONE_FOLDERS[zone]), code);
}

/** `probe` for any bundle folder: the first translated key (plain ones first), with the options and text a lookup must give. */
export function probeIn(folder: string, code: string): { key: string; text: string; options: Record<string, string>; expected: string } {
  const english = new Map(leaves(JSON.parse(fs.readFileSync(path.join(folder, 'en.json'), 'utf8'))));

  const candidates = leaves(JSON.parse(fs.readFileSync(path.join(folder, `${code}.json`), 'utf8'))).filter(
    ([key, text]) => english.has(key) && text !== english.get(key) && !/\$t\(/.test(text) && !/_(zero|one|two|few|many|other)$/.test(key),
  );

  const found = candidates.find(([, text]) => !/\{\{/.test(text)) ?? candidates[0];

  if (!found) throw new Error(`no translated key in ${folder}/${code}.json`);
  const [key, text] = found;
  const options = Object.fromEntries([...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => [m[1], `<${m[1]}-value>`]));
  const expected = text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_all, name: string) => options[name]);

  return { key, text, options, expected };
}

/** Every folder that holds an `en.json` of a bundle: the web zones, their sub-bundles and the server texts. */
export function bundleFolders(): string[] {
  const found: string[] = [];

  const visit = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);

      if (entry.isDirectory()) visit(full);
      else if (entry.name === 'en.json' && dir.split(path.sep).includes('i18n')) found.push(dir);
    }
  };

  visit(path.resolve('web/src'));
  visit(path.resolve('server/i18n'));

  return found.sort();
}

export type Leaf = { path: string; text: string };

/** Every string of a bundle with its dotted path (`a.b`, list items as `a[0]`). */
export function leavesOf(value: unknown, prefix = ''): Leaf[] {
  if (typeof value === 'string') return [{ path: prefix, text: value }];

  if (Array.isArray(value)) return value.flatMap((child, i) => leavesOf(child, `${prefix}[${i}]`));

  if (value && typeof value === 'object') return Object.entries(value).flatMap(([key, child]) => leavesOf(child, prefix ? `${prefix}.${key}` : key));

  return [];
}

export const readJson = (folder: string, code: string): unknown => JSON.parse(fs.readFileSync(path.join(folder, `${code}.json`), 'utf8'));
