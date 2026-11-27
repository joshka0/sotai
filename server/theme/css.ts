import { DEFAULT_FONT, type InstanceTheme, type ThemePalette } from '../../shared/theme.js';
import { activeTheme } from './index.js';

function variables(palette: ThemePalette, mode: 'light' | 'dark'): string {
  return Object.entries(palette).map(([key, value]) => `--theme-${mode}-${key}:${value};`).join('');
}

function aliases(palette: ThemePalette, mode: 'light' | 'dark'): string {
  return Object.keys(palette).map(key => `--theme-${key}:var(--theme-${mode}-${key});`).join('');
}

export function themeCss(theme: InstanceTheme): string {
  const light = aliases(theme.light, 'light'), dark = aliases(theme.dark, 'dark');
  const font = theme.font ? `${JSON.stringify(theme.font.family)},${DEFAULT_FONT}` : DEFAULT_FONT;

  return `${theme.font ? `@font-face{font-family:${JSON.stringify(theme.font.family)};src:url(${JSON.stringify(theme.font.file)});font-display:swap;}` : ''}
:root{${variables(theme.light, 'light')}${variables(theme.dark, 'dark')}${light}--theme-font:${font};}
@media(prefers-color-scheme:dark){:root:not([data-theme='light']){${dark}}}
:root[data-theme='dark']{${dark}}
:root[data-theme='light']{${light}}`;
}

export function printThemeCss(): string {
  const { theme, assets } = activeTheme();
  const font = theme.font && assets.find((asset) => asset.url === theme.font?.file);

  const css = themeCss({ ...theme, dark: theme.light, ...(theme.font && font ? {
    font: { family: theme.font.family, file: `data:${font.type};base64,${font.bytes.toString('base64')}` },
  } : {}) });

  return css;
}
