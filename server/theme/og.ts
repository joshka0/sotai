import fs from 'node:fs';
import { printThemeCss } from './css.js';
import type { FastifyInstance } from 'fastify';
import { activeTheme } from './index.js';
import { escapeHtmlAttr } from '../shareMeta.js';

export function registerThemeOg(app: FastifyInstance): void {
  let image: Promise<Buffer> | undefined;

  const render = async () => {
    const { theme } = activeTheme();
    const { rasterizeSvg } = await import('../export/pdf.js');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><style>${printThemeCss()}</style><rect width="1200" height="630" fill="${theme.og.background}"/><text x="80" y="320" fill="${theme.og.foreground}" font-family="${escapeHtmlAttr(theme.font?.family ?? 'sans-serif')}" font-size="84">${escapeHtmlAttr(theme.name)}</text></svg>`;
    const png = await rasterizeSvg(svg, 1200);

    if (!png) throw new Error('Could not render the theme Open Graph image');

    return png;
  };

  app.get('/og/default.png', async (_request, reply) => {
    image ??= render().catch(error => {
      app.log.warn({ err: error }, 'Theme preview failed; using the static fallback');

      return fs.readFileSync(new URL('./og-fallback.png', import.meta.url));
    });

    return reply.header('Cache-Control', 'no-cache').type('image/png').send(await image);
  });
}
