import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { themeSchema, type InstanceTheme } from '../../shared/theme.js';
import { validateContrast, contrastRatio } from './contrast.js';
import { readThemeAsset, type ThemeAsset } from './assets.js';

export interface LoadedTheme { theme: InstanceTheme; assets: ThemeAsset[] }

let instance: LoadedTheme | undefined;

export function loadTheme(filename = process.env.THEME_FILE): LoadedTheme {
  const file = filename ?? fileURLToPath(new URL('../../themes/sotai/theme.json', import.meta.url));

  if (!path.isAbsolute(file)) throw new Error('THEME_FILE must be an absolute path');

  try {
    const raw: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
    const parsed = themeSchema.safeParse(raw);

    if (!parsed.success) throw new Error(parsed.error.issues.map((issue) => `${issue.path.join('.') || 'theme'}: ${issue.message}`).join('; '));
    const source = parsed.data;
    validateContrast(source.light, 'light');
    validateContrast(source.dark, 'dark');
    const ratio = contrastRatio(source.og.foreground, source.og.background);

    if (ratio < 4.5) throw new Error(`og.foreground on og.background: contrast ${ratio.toFixed(2)}:1 is below 4.5:1`);
    const directory = path.dirname(file);
    const logo = readThemeAsset(directory, source.logo, 'logo');
    const favicon = readThemeAsset(directory, source.favicon, 'favicon');
    const darkLogo = source.darkLogo ? readThemeAsset(directory, source.darkLogo, 'darkLogo') : logo;
    const font = source.font ? readThemeAsset(directory, source.font.file, 'font') : undefined;

    return {
      theme: { ...source, logo: logo.url, darkLogo: darkLogo.url, favicon: favicon.url,
        ...(source.font && font ? { font: { family: source.font.family, file: font.url } } : {}) },
      assets: [logo, darkLogo, favicon, ...(font ? [font] : [])],
    };
  } catch (error) { throw new Error(`Theme ${file}: ${error instanceof Error ? error.message : 'invalid theme'}`); }
}

export function activeTheme(): LoadedTheme { return instance ??= loadTheme(); }

export function productName(): string { return activeTheme().theme.name; }
