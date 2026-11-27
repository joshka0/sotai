import { activeTheme } from './index.js';
import { escapeHtmlAttr } from '../shareMeta.js';

export function applyThemeHead(html: string): string {
  const { theme } = activeTheme();

  return html
    .replace(/<link\b[^>]*rel="icon"[^>]*>/gi, '')
    .replace(/<link\b[^>]*href="\/theme\.css"[^>]*>/gi, '')
    .replace(/<meta\b[^>]*name="theme-color"[^>]*>/gi, '')
    .replace('</head>', () => `<meta name="application-name" content="${escapeHtmlAttr(theme.name)}" />\n<link rel="icon" href="${theme.favicon}" />\n<meta name="theme-color" content="${theme.light.background}" />\n<link rel="stylesheet" href="/theme.css" />\n</head>`);
}
